/**
 * The member's own card, drawn as a picture they can keep.
 *
 * A customer who joins at a table has nothing to show for it afterwards: the
 * venue knows them, and they know nothing. So they get a card — the size and
 * shape of the ones in their wallet, at print resolution — which they save to
 * their photos and open at the till next time.
 *
 * It is the VENUE'S card, not ours: the venue's logo, the venue's name, the
 * venue's colours where it has them. Nothing on it is a secret. The square in
 * the corner carries the member's phone number and nothing else, because that
 * is what the till already matches people on — a card that leaked a login
 * would be a card nobody should carry, and a screenshot of this one costs its
 * owner nothing.
 *
 * Drawn to a canvas rather than built from HTML for the same reason the table
 * cards are (see utils/scanCardImage.ts): a picture saves, shares and prints
 * the same everywhere, and what they see is what they get.
 */
import QRCode from 'qrcode';
import { CARD_FONT, cardFontReady } from './cardFont';

/** CR80 — the bank-card rectangle, at 300dpi. */
const DPI = 300;
const W = Math.round(3.375 * DPI);  // 1013
const H = Math.round(2.125 * DPI);  // 638

const ORANGE = '#FF9B3D';
const INK = '#FFFFFF';
const MUTED = '#A6ADBB';

/**
 * What the square says.
 *
 * Prefixed and versioned so a till can tell a membership card from a bottle of
 * beer the instant it reads it, and so a later card can change what follows
 * without the old ones becoming nonsense.
 */
export const MEMBER_SCAN_PREFIX = 'SPM1:';

/** The payload on the card, or null when there is no number to put on it. */
export const memberScanPayload = (phone?: string | null): string | null => {
    const digits = String(phone ?? '').replace(/\D/g, '');
    return digits.length >= 7 ? `${MEMBER_SCAN_PREFIX}${digits}` : null;
};

/**
 * A short number a human can read out over a counter.
 *
 * Taken off the customer's own id, so it is stable for life and needs nothing
 * stored. It identifies nobody on its own — it is for saying "that's me", not
 * for proving it.
 */
export const memberNumber = (customerId: string): string => {
    const tail = String(customerId).replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase();
    return (tail.padStart(8, '0').match(/.{1,4}/g) || [tail]).join(' ');
};

export interface MemberCardOptions {
    venueName: string;
    /** The shop's logo, already a loadable URL. Optional. */
    logoUrl?: string | null;
    memberName: string;
    memberNo: string;
    phone?: string | null;
    /** ISO date they joined. Printed as a month and a year, never a timestamp. */
    memberSince?: string | null;
    /** Their balance, when the venue shows points at all. */
    points?: number | null;
    /** The venue's line, if it has one. */
    tagline?: string | null;
}

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
    new Promise(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    if (typeof (ctx as any).roundRect === 'function') {
        ctx.beginPath();
        (ctx as any).roundRect(x, y, w, h, r);
        return;
    }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

const font = (weight: string, px: number) =>
    `${weight} ${px}px ${CARD_FONT}`;

/** Draw one line, shrinking it until it fits. Names run long; cards do not. */
const fit = (
    ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
    maxWidth: number, size: number, weight: string, colour: string,
) => {
    let px = size;
    ctx.font = font(weight, px);
    while (ctx.measureText(text).width > maxWidth && px > 11) {
        px -= 2;
        ctx.font = font(weight, px);
    }
    ctx.fillStyle = colour;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x, y);
};

/** Small caps with the letters spaced out by hand: canvas has no tracking. */
const tracked = (
    ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
    size: number, colour: string, gap: number,
) => {
    ctx.font = font('800', size);
    ctx.fillStyle = colour;
    ctx.textAlign = 'left';
    let at = x;
    for (const ch of text) {
        ctx.fillText(ch, at, y);
        at += ctx.measureText(ch).width + gap;
    }
    return at - x - gap;
};

/** "March 2026" — a month and a year, which is all a card ever needs. */
const joinedOn = (iso?: string | null): string | null => {
    if (!iso) return null;
    const when = new Date(iso);
    if (Number.isNaN(when.getTime())) return null;
    return when.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};

/**
 * Draw the card and hand back a PNG data URL.
 *
 * Never throws: a logo the browser will not let us read back, or a QR that
 * will not encode, gives a plainer card rather than no card.
 */
export const renderMemberCard = async (opts: MemberCardOptions): Promise<string> => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw the card.');
    await cardFontReady(`Member ${opts.venueName}${opts.tagline ?? ''}${opts.memberName}`);

    const pad = 54;

    // The board, in the same dark the menu uses: this came from that screen
    // and should look as though it did.
    const base = ctx.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#1f232b');
    base.addColorStop(0.55, '#141821');
    base.addColorStop(1, '#0c0e12');
    ctx.fillStyle = base;
    roundRect(ctx, 0, 0, W, H, 46);
    ctx.fill();

    // A warm wash behind the top corner, so the card has a light source
    // instead of being a flat grey rectangle.
    const glow = ctx.createRadialGradient(W * 0.86, 0, 0, W * 0.86, 0, W * 0.75);
    glow.addColorStop(0, 'rgba(255, 155, 61, 0.30)');
    glow.addColorStop(1, 'rgba(255, 155, 61, 0)');
    ctx.fillStyle = glow;
    roundRect(ctx, 0, 0, W, H, 46);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 3;
    roundRect(ctx, 1.5, 1.5, W - 3, H - 3, 45);
    ctx.stroke();
    ctx.restore();

    // --- the venue, top left ------------------------------------------------
    let nameX = pad;
    const logo = opts.logoUrl ? await loadImage(opts.logoUrl) : null;
    if (logo) {
        /*
         * The logo WHOLE, never cropped.
         *
         * A fixed height and a free width up to a cap: a square logo draws a
         * square plate, a wordmark draws a wide one, and neither loses an end.
         * The plate is white because most logos are dark ink drawn for white
         * paper and this card is nearly black.
         */
        const boxH = 84;
        const maxW = 300;
        const inset = 10;
        const scale = Math.min((boxH - inset * 2) / logo.height, (maxW - inset * 2) / logo.width);
        const dw = logo.width * scale;
        const dh = logo.height * scale;
        const boxW = Math.max(boxH, Math.round(dw) + inset * 2);

        ctx.save();
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, pad, pad, boxW, boxH, 20);
        ctx.fill();
        ctx.drawImage(logo, pad + (boxW - dw) / 2, pad + (boxH - dh) / 2, dw, dh);
        ctx.restore();
        nameX = pad + boxW + 22;
    }

    fit(ctx, opts.venueName, nameX, pad + 42, W - nameX - pad - 190, 40, '800', INK);
    if (opts.tagline) {
        fit(ctx, opts.tagline, nameX, pad + 76, W - nameX - pad - 190, 24, '500', MUTED);
    }

    // A hairline under the venue's own row: it says the head of the card is
    // theirs and the body below it is the member's, and it makes the quiet
    // middle read as a card's quiet middle rather than as a gap.
    ctx.save();
    const rule = ctx.createLinearGradient(pad, 0, W - pad, 0);
    rule.addColorStop(0, 'rgba(255,255,255,0.16)');
    rule.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rule;
    ctx.fillRect(pad, pad + 118, W - pad * 2, 2);
    ctx.restore();

    // The word, top right, so it reads as a membership card at arm's length.
    ctx.save();
    const label = 'MEMBER';
    ctx.font = font('800', 22);
    const labelWidth = [...label].reduce((n, ch) => n + ctx.measureText(ch).width + 7, 0) - 7;
    ctx.fillStyle = 'rgba(255, 155, 61, 0.16)';
    roundRect(ctx, W - pad - labelWidth - 36, pad + 6, labelWidth + 36, 46, 23);
    ctx.fill();
    tracked(ctx, label, W - pad - labelWidth - 18, pad + 37, 22, ORANGE, 7);
    ctx.restore();

    // --- the member ----------------------------------------------------------
    const qrSide = 190;
    const qrX = W - pad - qrSide;
    const textRight = qrX - 40;

    tracked(ctx, 'MEMBER NAME', pad, H - 210, 18, MUTED, 4);
    fit(ctx, opts.memberName, pad, H - 162, textRight - pad, 52, '800', INK);

    // The number they read out, in figures spaced like a card's.
    tracked(ctx, 'MEMBER NO.', pad, H - 112, 18, MUTED, 4);
    ctx.font = font('700', 32);
    ctx.fillStyle = ORANGE;
    ctx.textAlign = 'left';
    ctx.fillText(opts.memberNo, pad, H - 72);

    // The quiet line: their number, when they joined, what they have saved up.
    const facts = [
        opts.phone || null,
        joinedOn(opts.memberSince) ? `Member since ${joinedOn(opts.memberSince)}` : null,
        typeof opts.points === 'number' ? `${opts.points} points` : null,
    ].filter(Boolean) as string[];
    if (facts.length > 0) {
        fit(ctx, facts.join('  ·  '), pad, H - 36, textRight - pad, 24, '600', MUTED);
    }

    // --- the square ----------------------------------------------------------
    //
    // On white, always. A QR drawn straight onto a dark card is a QR that half
    // the phones in the room will not read.
    const payload = memberScanPayload(opts.phone);
    if (payload) {
        try {
            const qr = await QRCode.toDataURL(payload, {
                margin: 1,
                width: qrSide - 24,
                color: { dark: '#0c0e12', light: '#FFFFFF' },
                errorCorrectionLevel: 'M',
            });
            const img = await loadImage(qr);
            if (img) {
                ctx.fillStyle = '#ffffff';
                roundRect(ctx, qrX, H - pad - qrSide, qrSide, qrSide, 22);
                ctx.fill();
                ctx.drawImage(img, qrX + 12, H - pad - qrSide + 12, qrSide - 24, qrSide - 24);
            }
        } catch { /* a card with no square is still a card with their name on */ }
    }

    try {
        return canvas.toDataURL('image/png');
    } catch {
        // Tainted by a logo the browser will not let us read back. The same
        // card without it beats no card at all.
        if (opts.logoUrl) return renderMemberCard({ ...opts, logoUrl: null });
        throw new Error('Could not make the card on this phone.');
    }
};
