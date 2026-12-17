/**
 * The printed scan card — drawn once, as a picture.
 *
 * A table tent used to be assembled in the print window out of HTML: a heading,
 * the QR, a paragraph. That is fine for paper and useless for everything else an
 * owner actually does with it — send it to a print shop, put it in a WhatsApp
 * message, hand it to a designer. So the card is drawn to a canvas instead and
 * comes out as a PNG: the same picture prints, downloads and shares, and what
 * the owner sees on screen is exactly what comes out of the printer.
 *
 * It is drawn at print resolution (300dpi over a 3.5in x 5in card), so a phone
 * camera has plenty of QR to read even after a print shop scales it.
 */

const DPI = 300;
const W = Math.round(3.5 * DPI);   // 1050
const H = Math.round(5 * DPI);     // 1500

const NAVY = '#002B6B';
const ORANGE = '#FF7F27';
const INK = '#181c1e';
const MUTED = '#6b7280';

export interface ScanCardOptions {
    /** The shop's name, printed under the logo. */
    venueName: string;
    /** "Table 4", "Reception" — what this one code is for. */
    label: string;
    /** The link the code opens. Printed small, so a phone with no camera can type it. */
    url: string;
    /** The QR itself, as a data URL. */
    qrDataUrl: string;
    /** The big line: "SCAN TO ORDER", or whatever this kind of code is for. */
    headline: string;
    /** One quiet line under the square. */
    note?: string;
    /** The company logo, already resolved to a loadable URL. Optional. */
    logoUrl?: string | null;
}

const loadImage = (src: string, crossOrigin = false): Promise<HTMLImageElement | null> =>
    new Promise(resolve => {
        const img = new Image();
        if (crossOrigin) img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });

/** A rounded rectangle path, for browsers without roundRect. */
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

/** Centre one line of text, shrinking it until it fits the width given. */
const fitText = (
    ctx: CanvasRenderingContext2D, text: string, cx: number, y: number,
    maxWidth: number, size: number, weight: string, colour: string, tracking = 0,
) => {
    let px = size;
    const font = (p: number) => `${weight} ${p}px "Hanken Grotesk", Arial, Helvetica, sans-serif`;
    ctx.font = font(px);
    const width = (t: string) => ctx.measureText(t).width + tracking * Math.max(0, t.length - 1);
    while (width(text) > maxWidth && px > 12) {
        px -= 2;
        ctx.font = font(px);
    }
    ctx.fillStyle = colour;
    ctx.textAlign = tracking ? 'left' : 'center';
    ctx.textBaseline = 'alphabetic';
    if (!tracking) {
        ctx.fillText(text, cx, y);
    } else {
        // Letter-spacing by hand: canvas has no tracking everywhere yet.
        let x = cx - width(text) / 2;
        for (const ch of text) {
            ctx.fillText(ch, x, y);
            x += ctx.measureText(ch).width + tracking;
        }
    }
    return px;
};

/** Wrap a quiet note into at most two centred lines. */
const drawNote = (ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, maxWidth: number) => {
    ctx.font = `500 30px "Hanken Grotesk", Arial, sans-serif`;
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'center';
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > maxWidth && line) {
            lines.push(line);
            line = word;
        } else {
            line = next;
        }
    }
    if (line) lines.push(line);
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, cx, y + i * 40));
};

/**
 * Draw one card and hand back a PNG data URL.
 *
 * Never throws: a missing logo or an unreadable QR gives a plainer card rather
 * than no card, because the one thing the owner came for is the square.
 */
export const renderScanCard = async (opts: ScanCardOptions): Promise<string> => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return opts.qrDataUrl;

    const cx = W / 2;
    const pad = 70;

    // Paper, then a hairline navy frame with an orange rule at the top: the
    // whole brand in two strokes, nothing to distract from the square.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ORANGE;
    ctx.fillRect(0, 0, W, 18);
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 4;
    roundRect(ctx, 26, 26, W - 52, H - 52, 44);
    ctx.stroke();

    // Where the first thing on the card sits. With no logo there is nothing
    // above the name, so it starts lower and the card stays balanced.
    let y = 150;

    // Logo, if the shop has one. Drawn inside a fixed box so a wide logo and a
    // square one both sit on the same line as the name below.
    // The logo is asked for with CORS first. A backend that serves uploads
    // without the header would hand back a picture that silently taints the
    // canvas, so it is loaded plainly only as a second try, and the export
    // below falls back to a logo-less card if that taint bites.
    const [logo, qr] = await Promise.all([
        opts.logoUrl
            ? loadImage(opts.logoUrl, true).then(img => img || loadImage(opts.logoUrl!, false))
            : Promise.resolve(null),
        loadImage(opts.qrDataUrl),
    ]);
    if (logo && logo.width && logo.height) {
        const boxW = 420;
        const boxH = 150;
        const scale = Math.min(boxW / logo.width, boxH / logo.height);
        const w = logo.width * scale;
        const h = logo.height * scale;
        try {
            ctx.drawImage(logo, cx - w / 2, y - h, w, h);
        } catch { /* a tainted logo just means no logo */ }
        y += 76;
    } else {
        y = 230;
    }

    // The shop's name.
    fitText(ctx, opts.venueName, cx, y, W - pad * 2, 54, '800', NAVY);
    y += 86;

    // The one instruction, the loudest thing on the card.
    fitText(ctx, opts.headline.toUpperCase(), cx, y, W - pad * 2, 62, '900', INK, 3);
    y += 40;

    ctx.fillStyle = ORANGE;
    ctx.fillRect(cx - 70, y, 140, 8);
    y += 70;

    // The square, on a quiet panel with a clear quiet zone around it.
    const qrSize = 580;
    const panel = qrSize + 56;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, cx - panel / 2, y, panel, panel, 28);
    ctx.fill();
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (qr) {
        try {
            ctx.drawImage(qr, cx - qrSize / 2, y + 28, qrSize, qrSize);
        } catch { /* keep the frame; the link below still works */ }
    }
    y += panel + 78;

    // Which code this is — a navy pill, the only thing that changes table to table.
    const labelText = opts.label.toUpperCase();
    ctx.font = '800 40px "Hanken Grotesk", Arial, sans-serif';
    const pillW = Math.min(W - pad * 2, ctx.measureText(labelText).width + 110);
    ctx.fillStyle = NAVY;
    roundRect(ctx, cx - pillW / 2, y - 54, pillW, 76, 38);
    ctx.fill();
    fitText(ctx, labelText, cx, y, pillW - 60, 40, '800', '#ffffff');
    y += 70;

    if (opts.note) {
        drawNote(ctx, opts.note, cx, y, W - pad * 2.4);
        y += 86;
    }

    // The link, for a phone that cannot scan.
    ctx.font = '500 24px "Hanken Grotesk", Arial, sans-serif';
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'center';
    ctx.fillText(opts.url, cx, H - 72);

    try {
        return canvas.toDataURL('image/png');
    } catch {
        // Tainted by a logo the browser will not let us read back. Draw the
        // same card without it rather than hand back nothing to print.
        if (opts.logoUrl) return renderScanCard({ ...opts, logoUrl: null });
        return opts.qrDataUrl;
    }
};

/** Save a data URL to the owner's machine under a tidy file name. */
export const downloadDataUrl = (dataUrl: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
};

/** "Table 4" -> "table-4" — a file name that survives every operating system. */
export const fileSafe = (text: string): string =>
    text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'code';
