import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Product, StoreSettings, User } from '@/types';
import { api } from '@/services/api';
import { formatCurrency } from '@/utils/currency';
import { Icon } from '../crm/CrmBits';
import { Change, changeOf, Draft, draftOf, fillBlanks, hasWholesale, warningOf } from './wholesaleModel';

type Drafts = Record<string, Draft>;

/** Typed and not yet saved. Outlives the screen, so a look at another tab loses nothing. */
let kept: { shop: string; drafts: Drafts } = { shop: '', drafts: {} };

const PAGE = 60;
const BATCH = 300;

interface Props {
    products: Product[];
    storeSettings: StoreSettings;
    user: User;
    notify: (message: string) => void;
    onSettingsSaved: (settings: StoreSettings) => void;
    onSaved?: () => void;
    onOpenProduct: (id: string) => void;
}

/**
 * Every product's wholesale and carton price on one screen.
 *
 * Setting these one product form at a time is an evening's work for a shop with
 * two hundred lines. Here it is type, Enter, type, Enter; or fill the blanks at
 * a percentage off and correct the odd one.
 */
const WholesalePrices: React.FC<Props> = ({ products, storeSettings, user, notify, onSettingsSaved, onSaved, onOpenProduct }) => {
    const shop = user.currentStoreId || '';
    const on = storeSettings.wholesaleEnabled === true;
    const mayTurnOn = user.role === 'admin' || user.role === 'superadmin';
    const [drafts, setDrafts] = useState<Drafts>(() => (kept.shop === shop ? kept.drafts : {}));
    const [undo, setUndo] = useState<Drafts | null>(null);
    const [search, setSearch] = useState('');
    const [onlyBlank, setOnlyBlank] = useState(false);
    const [shown, setShown] = useState(PAGE);
    const [off, setOff] = useState({ wholesale: '10', pack: '15' });
    /** What the last fill did. Kept on screen: a toast would cover the Save bar. */
    const [filledNote, setFilledNote] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const listRef = useRef<HTMLUListElement>(null);

    useEffect(() => { kept = { shop, drafts }; }, [shop, drafts]);

    const sellable = useMemo(
        () => products.filter(p => p.status !== 'archived' && p.itemKind !== 'ingredient').sort((a, b) => a.name.localeCompare(b.name)),
        [products],
    );
    const list = useMemo(() => {
        const term = search.trim().toLowerCase();
        return sellable.filter(p =>
            (!term || p.name.toLowerCase().includes(term) || p.sku?.toLowerCase().includes(term) || p.barcode?.toLowerCase() === term)
            && (!onlyBlank || !hasWholesale(p)));
    }, [sellable, search, onlyBlank]);

    const work = useMemo(() => {
        const changes: Change[] = [];
        const problems: Record<string, string> = {};
        for (const p of sellable) {
            if (!drafts[p.id]) continue;
            const r = changeOf(p, drafts[p.id]);
            if (r.problem) problems[p.id] = r.problem;
            else if (r.change) changes.push(r.change);
        }
        return { changes, problems };
    }, [sellable, drafts]);
    const stuck = Object.keys(work.problems).length;
    const unsaved = work.changes.length + stuck;

    // Closing the browser tab is the one way out that really loses typing.
    useEffect(() => {
        if (!unsaved) return;
        const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [unsaved]);

    const money = (n: number) => formatCurrency(n, storeSettings);
    const type = (p: Product, field: keyof Draft, value: string) => {
        if (!/^\d*(\.\d{0,3})?$/.test(value)) return;
        setUndo(null);
        setDrafts(prev => ({ ...prev, [p.id]: { ...(prev[p.id] ?? draftOf(p)), [field]: value } }));
    };

    /** Enter and the arrows go down the column, like a spreadsheet. */
    const move = (e: React.KeyboardEvent<HTMLInputElement>) => {
        const step = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const column = [...(listRef.current?.querySelectorAll<HTMLInputElement>(`input[data-col="${e.currentTarget.dataset.col}"]`) ?? [])];
        const next = column[column.indexOf(e.currentTarget) + step];
        // Centred, or the browser parks it behind the Save bar.
        next?.focus({ preventScroll: true });
        next?.scrollIntoView({ block: 'center' });
    };

    const fill = () => {
        const pct = { wholesale: parseFloat(off.wholesale) || 0, pack: parseFloat(off.pack) || 0 };
        const next = { ...drafts };
        let filled = 0, skipped = 0;
        for (const p of list) {
            const r = fillBlanks(p, drafts[p.id] ?? draftOf(p), pct);
            filled += r.filled; skipped += r.skipped;
            if (r.filled) next[p.id] = r.draft;
        }
        if (filled) { setUndo(drafts); setDrafts(next); }
        const left = skipped ? ` ${skipped} left blank: that price would not cover what you pay.` : '';
        setFilledNote(filled ? `${filled} price${filled === 1 ? '' : 's'} filled in. Check them, then save.${left}` : `Nothing to fill in.${left}`);
    };

    const save = async () => {
        if (busy || !work.changes.length) return;
        setBusy(true); setError(null);
        try {
            let queued = false;
            for (let i = 0; i < work.changes.length; i += BATCH) {
                const items = work.changes.slice(i, i + BATCH);
                const r: any = await api.patch('/products/wholesale', { items });
                queued = queued || !!r?.offline;
            }
            const count = work.changes.length;
            notify(queued ? 'You are offline. These prices will save when you are back.' : `Saved. ${count} product${count === 1 ? '' : 's'} updated.`);
            // Rows with something missing stay, to be finished.
            setDrafts(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => work.problems[id])));
            setUndo(null);
            setFilledNote(null);
            onSaved?.();
        } catch (e: any) {
            setError(e?.message || 'The prices could not be saved. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const turnOn = async () => {
        setBusy(true); setError(null);
        try {
            const r: any = await api.put<StoreSettings>('/settings', { ...storeSettings, wholesaleEnabled: true });
            if (r?.offline) notify('You are offline. Wholesale switches on when you are back.');
            else onSettingsSaved(r);
        } catch (e: any) {
            setError(e?.message || 'That did not work. Try again.');
        } finally {
            setBusy(false);
        }
    };

    if (!on) {
        return (
            <main className="crm-main crm-section-fade">
                <div className="crm-panel wsp-start">
                    <Icon name="inventory_2" size={40} />
                    <h2 className="crm-pagehead__title">Sell wholesale too</h2>
                    <p className="crm-pagehead__sub">Set your prices once. The till then charges the right one by itself.</p>
                    <ul>
                        <li><Icon name="check_circle" size={20} /> A lower price for customers who buy wholesale</li>
                        <li><Icon name="check_circle" size={20} /> Cartons sold whole, in one tap or one scan</li>
                        <li><Icon name="check_circle" size={20} /> Your normal customers still pay your normal prices</li>
                    </ul>
                    {mayTurnOn ? (
                        <button type="button" className="crm-btn crm-btn--primary" disabled={busy} onClick={turnOn}>
                            {busy ? 'Switching on…' : 'Start selling wholesale'}
                        </button>
                    ) : <p className="crm-pagehead__sub">Ask the shop owner to switch this on.</p>}
                    <p className="wsp-note">These prices work on the web till. The Windows and Android apps still charge your normal prices.</p>
                    {error && <p role="alert" className="wsp-warn">{error}</p>}
                </div>
            </main>
        );
    }

    return (
        <main className="crm-main crm-section-fade wsp">
            <div className="crm-pagehead" style={{ marginBottom: 16 }}>
                <div>
                    <h2 className="crm-pagehead__title">Wholesale prices</h2>
                    <p className="crm-pagehead__sub">Type a price and press Enter for the next product. Leave a box empty to keep your normal price.</p>
                </div>
            </div>

            <section className="crm-panel wsp-fill" aria-label="Fill in prices for me">
                <label>Wholesale, % off
                    <input inputMode="decimal" value={off.wholesale} onChange={e => setOff(o => ({ ...o, wholesale: e.target.value.replace(/[^\d.]/g, '') }))} />
                </label>
                <label>Carton, % off
                    <input inputMode="decimal" value={off.pack} onChange={e => setOff(o => ({ ...o, pack: e.target.value.replace(/[^\d.]/g, '') }))} />
                </label>
                <button type="button" className="crm-btn crm-btn--outline" onClick={fill}>Fill empty boxes</button>
                {undo && <button type="button" className="crm-btn crm-btn--ghost" onClick={() => { setDrafts(undo); setUndo(null); setFilledNote(null); }}>Undo</button>}
                {filledNote && <p role="status">{filledNote}</p>}
            </section>

            <div className="wsp-tools">
                <input type="search" aria-label="Search products" placeholder="Search products" value={search}
                    onChange={e => { setSearch(e.target.value); setShown(PAGE); }} />
                <button type="button" className={`crm-chip${onlyBlank ? ' is-active' : ''}`} aria-pressed={onlyBlank}
                    onClick={() => { setOnlyBlank(v => !v); setShown(PAGE); }}>Not set yet</button>
            </div>

            {list.length === 0 ? (
                <div className="crm-panel"><div className="crm-empty" style={{ padding: '40px 16px' }}>
                    <p className="crm-empty__text">
                        {sellable.length === 0 ? 'Add products to your stock first, then set their wholesale prices here.'
                            : search ? 'No product matches that.' : 'Every product has a wholesale price.'}
                    </p>
                </div></div>
            ) : (
                <div className="crm-panel wsp-panel">
                    <div className="wsp-row wsp-head" aria-hidden="true">
                        <span>Product</span><span>Wholesale each</span><span>In a carton</span><span>Carton price</span>
                    </div>
                    <ul ref={listRef} className="wsp-list">
                        {list.slice(0, shown).map(p => {
                            const d = drafts[p.id] ?? draftOf(p);
                            const each = Number(d.units) > 1 ? Number(d.pack) / Number(d.units) : 0;
                            const note = work.problems[p.id] ?? warningOf(p, d);
                            const more = (p.priceTiers?.length ?? 0) + Math.max(0, (p.sellPacks?.length ?? 0) - 1);
                            const box = (field: keyof Draft, label: string, placeholder: string) => (
                                <label className="wsp-cell">
                                    <span>{label}</span>
                                    <input data-col={field} inputMode="decimal" autoComplete="off" value={d[field]} placeholder={placeholder}
                                        aria-label={`${label}, ${p.name}`} onFocus={e => e.currentTarget.select()}
                                        onChange={e => type(p, field, e.target.value)} onKeyDown={move} />
                                </label>
                            );
                            return (
                                <li key={p.id} className="wsp-row">
                                    <div className="wsp-name">
                                        <button type="button" onClick={() => onOpenProduct(p.id)} title="Open this product for bulk prices and pack barcodes">{p.name}</button>
                                        <p>
                                            Sells {money(Number(p.price) || 0)}{Number(p.costPrice) > 0 && ` · costs ${money(Number(p.costPrice))}`}
                                            {each > 0 && ` · carton is ${money(each)} each`}
                                            {more > 0 && ` · ${more} more price${more === 1 ? '' : 's'}`}
                                        </p>
                                        {note && <p role="alert" className="wsp-warn">{note}</p>}
                                    </div>
                                    {box('wholesale', 'Wholesale each', '0.00')}
                                    {box('units', 'In a carton', '24')}
                                    {box('pack', 'Carton price', '0.00')}
                                </li>
                            );
                        })}
                    </ul>
                    {list.length > shown && (
                        <button type="button" className="crm-btn crm-btn--ghost wsp-more" onClick={() => setShown(n => n + PAGE)}>
                            Show more ({list.length - shown} left)
                        </button>
                    )}
                </div>
            )}

            {(unsaved > 0 || error) && (
                <footer className="wsp-foot">
                    <p role="status">
                        {error ? <span className="wsp-warn">{error}</span>
                            : stuck ? <span className="wsp-warn">{stuck} product{stuck === 1 ? ' needs' : 's need'} a carton size</span>
                                : `${unsaved} product${unsaved === 1 ? '' : 's'} changed`}
                    </p>
                    <button type="button" className="crm-btn crm-btn--ghost" disabled={busy} onClick={() => { setUndo(drafts); setDrafts({}); setError(null); setFilledNote(null); }}>Discard</button>
                    <button type="button" className="crm-btn crm-btn--primary" disabled={busy || !work.changes.length} onClick={save}>
                        {busy ? 'Saving…' : 'Save prices'}
                    </button>
                </footer>
            )}
        </main>
    );
};

export default WholesalePrices;
