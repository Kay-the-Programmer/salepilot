import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { QrOrderCode, QrOrderSettings } from '../../types';
import { createCodes, listCodes, qrErrorMessage, updateCode } from '../../services/qrOrdering';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../ui/useConfirm';
import { printHtml } from '../../utils/printHtml';
import { downloadDataUrl, fileSafe, renderScanCard } from '../../utils/scanCardImage';
import { bytesOfDataUrl, downloadBlob, makeZip } from '../../utils/zipFile';
import { buildAssetUrl } from '../../services/api';
import { Icon } from '../crm/CrmBits';
import '../standalone/appkit.css';
import '../menu-app/menu.css';

/**
 * The printed codes for ONE kind of scan, and everything that happens to them:
 * adding, renaming, printing, retiring, holding one up on screen.
 *
 * A code is a token and a label; what makes two codes different is only the
 * page behind them. That is exactly why they cannot share a screen: an owner
 * looking at a grid of identical black squares has no way to tell the poster
 * that opens the menu from the one that opens the rooms, and will print the
 * wrong one. So the Menu app owns `table` codes, the Rooms app owns `rooms`
 * codes, each list holds nothing else, and the wording down the page — the
 * placeholder, the empty state, the line on the poster — belongs to its kind.
 *
 * The QR picture is always drawn from the URL the SERVER returned, never from
 * one built here: the link on a poster has to be the link the server answers.
 */
export type CodeKind = 'table' | 'rooms';

interface Copy {
    /** "3 table codes in use" */
    noun: string;
    nounPlural: string;
    placeholder: string;
    emptyTitle: string;
    emptyHint: string;
    /** The one line of instruction printed under the square. */
    poster: string;
    /** The loudest line on the printed card. */
    headline: string;
    /** The quiet line under the square on the card. */
    cardNote: string;
    printTitle: string;
}

const COPY: Record<CodeKind, Copy> = {
    table: {
        noun: 'table code',
        nounPlural: 'table codes',
        placeholder: 'Table 4, Bar, Patio 2…',
        emptyTitle: 'No table codes yet',
        emptyHint: 'Add one per table, or ten in a tap, then print and stand them up.',
        poster: 'Scan to see the menu and order from your table. Join to collect points and birthday treats.',
        headline: 'Scan to order',
        cardNote: 'Point your camera at the code to see the menu and order from your table.',
        printTitle: 'table codes',
    },
    rooms: {
        noun: 'rooms code',
        nounPlural: 'rooms codes',
        placeholder: 'Reception, Front door, Our Facebook page…',
        emptyTitle: 'No rooms code yet',
        emptyHint: 'One for the front desk is usually enough. Print it, or share the link anywhere.',
        poster: 'Scan to see our rooms and book your stay. Join for a welcome treat on your next visit.',
        headline: 'Scan to book',
        cardNote: 'Point your camera at the code to see our rooms and book your stay.',
        printTitle: 'rooms codes',
    },
};

interface QrCodeBoardProps {
    kind: CodeKind;
    /** Printed at the top of every poster. */
    venueName: string;
    /** Can this user change the setup, or only look and reprint? */
    canManage: boolean;
    /**
     * The settings the codes endpoint answers with, handed up so a parent that
     * owns the on/off switch does not have to ask for them a second time.
     */
    onSettings?: (settings: QrOrderSettings) => void;
    /** Offer "+ 10 tables"? Only a room full of tables wants it. */
    allowBatch?: boolean;
    /**
     * The shop's logo, as stored (`store_settings.logo_url`). It heads every
     * printed card, so a customer can see whose table they are sitting at.
     */
    logoUrl?: string | null;
}

/**
 * A card is the picture of one code AS LABELLED. Keying the drawn cards by the
 * label as well as the id is what makes a rename redraw the poster instead of
 * printing the old table number over the new name.
 */
const cardKey = (code: QrOrderCode) => `${code.id}:${code.label}`;

export const QrCodeBoard: React.FC<QrCodeBoardProps> = ({
    kind, venueName, canManage, onSettings, allowBatch = kind === 'table', logoUrl,
}) => {
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const copy = COPY[kind];

    const [codes, setCodes] = useState<QrOrderCode[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<string | null>(null);
    const [newLabel, setNewLabel] = useState('');
    const [renaming, setRenaming] = useState<{ id: string; label: string } | null>(null);
    const [qr, setQr] = useState<Record<string, string>>({});
    /** The finished printable card for each code, as a PNG data URL. */
    const [cards, setCards] = useState<Record<string, string>>({});
    const [showing, setShowing] = useState<QrOrderCode | null>(null);

    const fail = (err: any, fallback: string) => showToast(qrErrorMessage(err, fallback), 'error');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            // Only this kind. The server does the filtering, so a client that
            // forgets cannot leak the other kind into this list.
            const res = await listCodes(kind);
            setCodes(res.codes);
            onSettings?.(res.settings);
        } catch (err) {
            fail(err, `Could not load your ${copy.nounPlural}.`);
        } finally {
            setLoading(false);
        }
    }, [kind]);

    useEffect(() => { load(); }, [load]);

    // Draw each code's QR once.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const next: Record<string, string> = {};
            for (const code of codes) {
                if (qr[code.id]) continue;
                try {
                    next[code.id] = await QRCode.toDataURL(code.url, { width: 320, margin: 1 });
                } catch { /* a code without a picture still has a link to copy */ }
            }
            if (!cancelled && Object.keys(next).length) setQr(prev => ({ ...prev, ...next }));
        })();
        return () => { cancelled = true; };
    }, [codes, qr]);

    /**
     * Draw the printable card for each code, once its QR exists.
     *
     * The card is what the owner prints, downloads and sends to a print shop,
     * so it is drawn here rather than in the print window: one picture, and the
     * grid below shows exactly what will come out of the printer.
     */
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const resolvedLogo = logoUrl ? buildAssetUrl(logoUrl) : null;
            for (const code of codes) {
                const key = cardKey(code);
                if (!qr[code.id] || cards[key]) continue;
                try {
                    const card = await renderScanCard({
                        venueName,
                        label: code.label,
                        url: code.url,
                        qrDataUrl: qr[code.id],
                        headline: copy.headline,
                        note: copy.cardNote,
                        logoUrl: resolvedLogo,
                    });
                    if (cancelled) return;
                    setCards(prev => ({ ...prev, [key]: card }));
                } catch { /* the plain square below still prints */ }
            }
        })();
        return () => { cancelled = true; };
    }, [codes, qr, cards, venueName, logoUrl, copy.headline, copy.cardNote]);

    const liveCodes = useMemo(() => codes.filter(c => c.active), [codes]);
    const retired = useMemo(() => codes.filter(c => !c.active), [codes]);

    const addCode = async () => {
        const label = newLabel.trim();
        if (!label) return;
        setBusy('new-code');
        try {
            const res = await createCodes([label], kind);
            if (res.codes.length === 0) {
                showToast(res.message || `You already have a code for ${label}.`, 'warning');
            } else {
                setCodes(prev => [...prev, ...res.codes]);
                setNewLabel('');
            }
        } catch (err) {
            fail(err, 'Could not create that code.');
        } finally {
            setBusy(null);
        }
    };

    /**
     * Twelve tables in one tap.
     *
     * Numbering carries on from the highest "Table n" already there, so
     * pressing it twice gives 13–24 rather than a pile of refusals.
     */
    const addBatch = async (count: number) => {
        const used = codes
            .map(c => /^table\s+(\d+)$/i.exec(c.label.trim()))
            .map(m => (m ? Number(m[1]) : 0));
        const from = Math.max(0, ...used) + 1;
        const labels = Array.from({ length: count }, (_, i) => `Table ${from + i}`);
        setBusy('batch');
        try {
            const res = await createCodes(labels, kind);
            setCodes(prev => [...prev, ...res.codes]);
            showToast(`${res.codes.length} table code${res.codes.length === 1 ? '' : 's'} ready to print.`, 'success');
        } catch (err) {
            fail(err, 'Could not create those codes.');
        } finally {
            setBusy(null);
        }
    };

    const saveRename = async () => {
        if (!renaming) return;
        const label = renaming.label.trim();
        const target = codes.find(c => c.id === renaming.id);
        if (!target || !label || label === target.label) { setRenaming(null); return; }
        setBusy(target.id);
        try {
            const res = await updateCode(target.id, { label });
            setCodes(prev => prev.map(c => (c.id === res.code.id ? res.code : c)));
            setRenaming(null);
        } catch (err) {
            fail(err, 'Could not rename that code.');
        } finally {
            setBusy(null);
        }
    };

    const setActive = async (code: QrOrderCode, active: boolean) => {
        if (!active) {
            const ok = await confirm({
                title: `Retire ${code.label}?`,
                message: 'The poster stops working, but what was already done through it stays in your records. You can bring it back at any time.',
                confirmLabel: 'Retire it',
            });
            if (!ok) return;
        }
        setBusy(code.id);
        try {
            const res = await updateCode(code.id, { active });
            setCodes(prev => prev.map(c => (c.id === res.code.id ? res.code : c)));
        } catch (err) {
            fail(err, 'Could not change that code.');
        } finally {
            setBusy(null);
        }
    };

    const copyLink = async (code: QrOrderCode) => {
        try {
            await navigator.clipboard.writeText(code.url);
            showToast('Link copied.', 'success');
        } catch {
            showToast(code.url, 'info', { duration: 12000 });
        }
    };

    /**
     * Print a poster: the venue's name, the label, the QR and one line of
     * instruction — the line for THIS kind, so a table tent never invites a
     * customer to book a room. One code per page, so each can be cut out.
     */
    const print = (list: QrOrderCode[]) => {
        const ready = list.filter(c => cards[cardKey(c)]);
        if (ready.length === 0) {
            showToast('The cards are still being drawn — try again in a second.', 'warning');
            return;
        }
        printHtml({
            title: ready.length === 1
                ? `${venueName} — ${ready[0].label}`
                : `${venueName} — ${copy.printTitle}`,
            styles: `
                @page { margin: 10mm; }
                body { margin: 0; }
                .card { page-break-after: always; text-align: center; }
                .card:last-child { page-break-after: auto; }
                img { width: 120mm; height: auto; }
            `,
            body: ready.map(code => `
                <div class="card"><img src="${cards[cardKey(code)]}" alt="${code.label}" /></div>
            `).join(''),
            onBlocked: message => showToast(message, 'error'),
        });
    };

    /**
     * Save the cards as pictures — in ONE tap, whatever the number.
     *
     * One card saves as a PNG. Several save as a single zip of PNGs: firing
     * twenty downloads in a row means twenty prompts, and browsers drop most
     * of a burst anyway, so the owner ended up with four of their twenty
     * tables and no way to tell which were missing.
     */
    const download = (list: QrOrderCode[]) => {
        const ready = list.filter(c => cards[cardKey(c)]);
        if (ready.length === 0) {
            showToast('The cards are still being drawn — try again in a second.', 'warning');
            return;
        }
        if (ready.length === 1) {
            downloadDataUrl(
                cards[cardKey(ready[0])],
                `${fileSafe(venueName)}-${fileSafe(ready[0].label)}.png`,
            );
            showToast('Card saved as a picture.', 'success');
            return;
        }
        try {
            const zip = makeZip(ready.map(code => ({
                name: `${fileSafe(code.label)}.png`,
                bytes: bytesOfDataUrl(cards[cardKey(code)]),
            })));
            downloadBlob(zip, `${fileSafe(venueName)}-${fileSafe(copy.printTitle)}.zip`);
            showToast(`${ready.length} cards saved in one file.`, 'success');
        } catch {
            showToast('Could not package the cards. Try saving one at a time.', 'error');
        }
    };

    if (loading) {
        return <p className="text-sm text-brand-text-muted">Loading your {copy.nounPlural}…</p>;
    }

    return (
        <>
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-brand-text-muted">
                    {liveCodes.length} {liveCodes.length === 1 ? copy.noun : copy.nounPlural} in use
                </h2>
                {liveCodes.length > 0 && (
                    <div className="flex gap-2">
                        <button type="button" className="ak-btn-ghost" onClick={() => download(liveCodes)}>
                            <Icon name="download" size={18} /> Save all (one file)
                        </button>
                        <button type="button" className="ak-btn-ghost" onClick={() => print(liveCodes)}>
                            <Icon name="print" size={18} /> Print them all
                        </button>
                    </div>
                )}
            </div>

            {canManage && (
                <div className="menu-add-section mt-3">
                    <input
                        className="ak-input"
                        placeholder={copy.placeholder}
                        value={newLabel}
                        onChange={e => setNewLabel(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') addCode(); }}
                    />
                    <button type="button" className="ak-btn" disabled={!newLabel.trim() || busy === 'new-code'} onClick={addCode}>
                        Add
                    </button>
                    {allowBatch && (
                        <button type="button" className="ak-btn-ghost" disabled={busy === 'batch'} onClick={() => addBatch(10)}>
                            + 10 tables
                        </button>
                    )}
                </div>
            )}

            {liveCodes.length === 0 ? (
                <div className="ak-empty mt-3">
                    <Icon name="qr_code_2" size={36} />
                    <p className="font-bold mt-2">{copy.emptyTitle}</p>
                    <p className="text-sm mt-1">{copy.emptyHint}</p>
                </div>
            ) : (
                <ul className="grid gap-3 mt-3 sm:grid-cols-2 lg:grid-cols-3">
                    {liveCodes.map(code => (
                        <li key={code.id} className="ak-card menu-card" style={{ margin: 0 }}>
                            {renaming?.id === code.id ? (
                                <div className="flex gap-2">
                                    <input
                                        className="ak-input"
                                        value={renaming.label}
                                        autoFocus
                                        onChange={e => setRenaming({ id: code.id, label: e.target.value })}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') saveRename();
                                            if (e.key === 'Escape') setRenaming(null);
                                        }}
                                    />
                                    <button type="button" className="ak-btn" disabled={busy === code.id} onClick={saveRename}>Save</button>
                                </div>
                            ) : (
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="text-base font-extrabold text-brand-text">{code.label}</p>
                                        <p className="text-xs text-brand-text-muted">
                                            {code.scanCount} scan{code.scanCount === 1 ? '' : 's'}
                                        </p>
                                    </div>
                                    {canManage && (
                                        <button
                                            type="button"
                                            className="text-xs font-bold text-brand-text-muted hover:text-primary"
                                            onClick={() => setRenaming({ id: code.id, label: code.label })}
                                        >
                                            Rename
                                        </button>
                                    )}
                                </div>
                            )}

                            <button
                                type="button"
                                className="block w-full mt-3"
                                onClick={() => setShowing(code)}
                                aria-label={`Show the code for ${code.label} large`}
                            >
                                {cards[cardKey(code)] || qr[code.id]
                                    ? <img
                                        src={cards[cardKey(code)] || qr[code.id]}
                                        alt={`The printed card for ${code.label}`}
                                        className="w-full max-w-[200px] mx-auto rounded-lg border border-brand-border bg-white shadow-sm"
                                    />
                                    : <span className="block h-[260px] rounded-lg border border-dashed border-brand-border" />}
                            </button>

                            <div className="flex gap-2 mt-3">
                                <button type="button" className="ak-btn-ghost flex-1" onClick={() => print([code])}>
                                    <Icon name="print" size={16} /> Print
                                </button>
                                <button
                                    type="button"
                                    className="ak-btn-ghost"
                                    onClick={() => download([code])}
                                    aria-label={`Save the card for ${code.label} as a picture`}
                                >
                                    <Icon name="download" size={16} />
                                </button>
                                <button type="button" className="ak-btn-ghost" onClick={() => copyLink(code)} aria-label={`Copy the link for ${code.label}`}>
                                    <Icon name="link" size={16} />
                                </button>
                                {canManage && (
                                    <button
                                        type="button"
                                        className="ak-btn-ghost"
                                        disabled={busy === code.id}
                                        onClick={() => setActive(code, false)}
                                        aria-label={`Retire ${code.label}`}
                                    >
                                        <Icon name="block" size={16} />
                                    </button>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {retired.length > 0 && (
                <details className="mt-4">
                    <summary className="text-xs font-bold text-brand-text-muted cursor-pointer">
                        {retired.length} retired code{retired.length === 1 ? '' : 's'}
                    </summary>
                    <ul className="grid gap-2 mt-2">
                        {retired.map(code => (
                            <li key={code.id} className="flex items-center justify-between gap-3 text-sm">
                                <span className="text-brand-text-muted">{code.label}</span>
                                {canManage && (
                                    <button
                                        type="button"
                                        className="ak-btn-ghost"
                                        disabled={busy === code.id}
                                        onClick={() => setActive(code, true)}
                                    >
                                        Bring back
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                </details>
            )}

            {/* A code held up for a phone to scan, for a table that has lost
                its poster — bigger than the card, nothing else on screen. */}
            {showing && (
                <div
                    className="fixed inset-0 z-[200] bg-black/70 flex items-center justify-center p-6"
                    onClick={() => setShowing(null)}
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${showing.label} code`}
                >
                    <div className="bg-white rounded-2xl p-6 text-center max-w-sm w-full" onClick={e => e.stopPropagation()}>
                        <p className="text-lg font-extrabold text-slate-900">{showing.label}</p>
                        {(cards[cardKey(showing)] || qr[showing.id]) && (
                            <img src={cards[cardKey(showing)] || qr[showing.id]} alt="" className="w-full mt-3" />
                        )}
                        {!cards[cardKey(showing)] && <p className="text-xs text-slate-500 mt-2 break-all">{showing.url}</p>}
                        <button type="button" className="ak-btn mt-4 w-full justify-center" onClick={() => setShowing(null)}>
                            Done
                        </button>
                    </div>
                </div>
            )}
        </>
    );
};

export default QrCodeBoard;
