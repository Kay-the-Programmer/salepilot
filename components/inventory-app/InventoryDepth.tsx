import { costsTooMuch } from '../../utils/costEntry';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Product, Category, StoreSettings } from '../../types';
import { api } from '../../services/api';
import { formatMoney } from '../../utils/currency';
import { useConfirm } from '../ui/useConfirm';
import { Sheet, Field, Chip, Segmented, EmptyState, Banner, SkeletonRows } from '../standalone/AppKit';

/*
 * Inventory depth screens in the Stock app:
 *   - Expiry:    what is expiring or expired, write-offs, labelling batches;
 *   - Transfers: sending stock to another branch and receiving it there;
 *   - Sizes & colours: one product in many sizes/colours, each its own SKU.
 * The server does the work (s-back inventory-depth.controller.ts); these
 * screens only ask and show.
 */

type Notify = (msg: string) => void;
const money = (v: number, s?: StoreSettings | null) => formatMoney(v, { currency: (s as any)?.currency?.code || 'ZMW' });
const today = (off = 0) => new Date(Date.now() + off * 86400000).toISOString().slice(0, 10);
const errText = (e: any, fallback: string) => e?.response?.data?.message || e?.data?.message || e?.message || fallback;

const Page: React.FC<{ title: string; sub: string; action?: React.ReactNode; children: React.ReactNode }> = ({ title, sub, action, children }) => (
    <div className="ak-page">
        <div className="ak-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div>
                <h1 style={{ fontSize: 'var(--fs-xl)', fontWeight: 800, margin: 0 }}>{title}</h1>
                <p className="ak-note" style={{ margin: '4px 0 0' }}>{sub}</p>
            </div>
            {action}
        </div>
        <div className="ak-stack" style={{ marginTop: 16 }}>{children}</div>
    </div>
);

const ProductSelect: React.FC<{ products: Product[]; value: string; onChange: (id: string) => void; filter?: (p: Product) => boolean }> = ({ products, value, onChange, filter }) => (
    <select className="ak-input" value={value} onChange={e => onChange(e.target.value)}>
        <option value="">Choose a product…</option>
        {products.filter(p => (p as any).status !== 'archived' && (!filter || filter(p))).sort((a, b) => a.name.localeCompare(b.name)).map(p => (
            <option key={p.id} value={p.id}>{p.name} — {Number(p.stock) || 0} in stock</option>
        ))}
    </select>
);

// ════════════════════════════════════ Expiry ════════════════════════════════════

type ExpiryItem = { batchId: string; productId: string; name: string; sku: string; batchNo: string | null; expiryDate: string; daysLeft: number; quantity: number; valueAtCost: number };

export const ExpiryScreen: React.FC<{ products: Product[]; storeSettings: StoreSettings | null; canManage: boolean; notify: Notify; onChanged?: () => void }> = ({ products, storeSettings, canManage, notify, onChanged }) => {
    const { confirm } = useConfirm();
    const [days, setDays] = useState<'7' | '30' | '90'>('30');
    const [data, setData] = useState<{ expired: ExpiryItem[]; expiringSoon: ExpiryItem[]; totalAtCost: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [labelling, setLabelling] = useState(false);

    const load = useCallback(async () => {
        setError(null);
        try { setData(await api.get(`/inventory/expiring?days=${days}`)); }
        catch (e) { setError(errText(e, 'Could not load expiry dates.')); }
    }, [days]);
    useEffect(() => { load(); }, [load]);

    const writeOff = async (i: ExpiryItem) => {
        const ok = await confirm({
            title: `Write off ${i.quantity} × ${i.name}?`,
            message: `They come off the shelf and ${money(i.valueAtCost, storeSettings)} is recorded as a stock loss. This cannot be undone.`,
            confirmLabel: 'Write off', danger: true,
        });
        if (!ok) return;
        try {
            await api.post(`/inventory/batches/${i.batchId}/write-off`, {}, { skipQueue: true });
            notify(`${i.name} written off`);
            load(); onChanged?.();
        } catch (e) { notify(errText(e, 'Could not write it off.')); }
    };

    const Row: React.FC<{ i: ExpiryItem }> = ({ i }) => (
        <div className="ak-row" style={{ cursor: 'default' }}>
            <div className="ak-row__main">
                <div className="ak-row__name">{i.name}</div>
                <div className="ak-row__meta">
                    {i.quantity} on hand{i.batchNo ? ` · batch ${i.batchNo}` : ''} · {i.daysLeft < 0 ? `expired ${-i.daysLeft} day${i.daysLeft === -1 ? '' : 's'} ago` : i.daysLeft === 0 ? 'expires today' : `expires in ${i.daysLeft} day${i.daysLeft === 1 ? '' : 's'}`} ({i.expiryDate})
                </div>
            </div>
            <div className="ak-row__amount">{money(i.valueAtCost, storeSettings)}</div>
            {canManage && <button type="button" className="ak-btn-danger ak-btn-sm" onClick={() => writeOff(i)}>Write off</button>}
        </div>
    );

    return (
        <Page
            title="Expiry dates"
            sub="Sell what expires first. The till already takes the earliest batch when you sell."
            action={canManage ? <button type="button" className="ak-btn" onClick={() => setLabelling(true)}>Record a batch</button> : undefined}
        >
            <Segmented ariaLabel="How far ahead" value={days} onChange={setDays}
                options={[{ id: '7', label: 'Next 7 days' }, { id: '30', label: 'Next 30 days' }, { id: '90', label: 'Next 90 days' }]} />
            {error && <Banner tone="bad" icon="error">{error}</Banner>}
            {!data && !error && <div className="ak-card"><SkeletonRows count={4} /></div>}
            {data && !data.expired.length && !data.expiringSoon.length && (
                <EmptyState icon="event_available" title="Nothing expiring"
                    body="Add expiry dates when you receive stock on a purchase order, or record a batch for stock already on the shelf." />
            )}
            {data && data.expired.length > 0 && (
                <section>
                    <h2 className="ak-label">Expired — take these off the shelf</h2>
                    <div className="ak-card ak-rows">{data.expired.map(i => <Row key={i.batchId} i={i} />)}</div>
                </section>
            )}
            {data && data.expiringSoon.length > 0 && (
                <section>
                    <h2 className="ak-label">Expiring soon — sell these first</h2>
                    <div className="ak-card ak-rows">{data.expiringSoon.map(i => <Row key={i.batchId} i={i} />)}</div>
                </section>
            )}
            {data && data.totalAtCost > 0 && <p className="ak-note">Worth {money(data.totalAtCost, storeSettings)} at cost in all.</p>}
            {labelling && <LabelBatchSheet products={products} onClose={() => setLabelling(false)} onDone={() => { setLabelling(false); notify('Batch recorded'); load(); }} />}
        </Page>
    );
};

const LabelBatchSheet: React.FC<{ products: Product[]; onClose: () => void; onDone: () => void }> = ({ products, onClose, onDone }) => {
    const [productId, setProductId] = useState('');
    const [quantity, setQuantity] = useState('');
    const [batchNo, setBatchNo] = useState('');
    const [expiryDate, setExpiryDate] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const ready = !!productId && Number(quantity) > 0 && (!!expiryDate || !!batchNo.trim());
    const save = async () => {
        setBusy(true); setError(null);
        try {
            await api.post('/inventory/batches', { productId, quantity: Number(quantity), batchNo: batchNo.trim() || undefined, expiryDate: expiryDate || undefined }, { skipQueue: true });
            onDone();
        } catch (e) { setError(errText(e, 'Could not record the batch.')); }
        finally { setBusy(false); }
    };
    return (
        <Sheet title="Record a batch" subtitle="For stock already on your shelf. New deliveries get their dates when you receive the purchase order." onClose={onClose} footerRow
            footer={<><button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button><button type="button" className="ak-btn" disabled={!ready || busy} onClick={save}>{busy ? 'Saving…' : 'Save batch'}</button></>}>
            <div className="ak-form">
                {error && <Banner tone="bad" icon="error">{error}</Banner>}
                <Field label="Product" wide><ProductSelect products={products} value={productId} onChange={setProductId} /></Field>
                <Field label="How many units"><input className="ak-input ak-input--num" inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} /></Field>
                <Field label="Expiry date"><input className="ak-input" type="date" min={today(-3650)} value={expiryDate} onChange={e => setExpiryDate(e.target.value)} /></Field>
                <Field label="Batch / lot number" hint="Optional if you give a date." wide><input className="ak-input" value={batchNo} onChange={e => setBatchNo(e.target.value)} /></Field>
            </div>
        </Sheet>
    );
};

// ═══════════════════════════════════ Transfers ═══════════════════════════════════

type TransferItem = { id: string; productId: string; name: string; quantity: number; receivedQuantity: number | null; batchNo: string | null; expiryDate: string | null };
type Transfer = { id: string; fromName: string; toName: string; status: 'in_transit' | 'received' | 'cancelled'; note: string | null; createdAt: string; receivedAt: string | null; items: TransferItem[] };

const STATUS: Record<Transfer['status'], { label: string; tone: 'warn' | 'good' | 'neutral' }> = {
    in_transit: { label: 'On the way', tone: 'warn' },
    received: { label: 'Received', tone: 'good' },
    cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const TransfersScreen: React.FC<{ products: Product[]; hasBranches: boolean; canManage: boolean; notify: Notify; onChanged?: () => void; onUpgrade?: () => void }> = ({ products, hasBranches, canManage, notify, onChanged, onUpgrade }) => {
    const { confirm } = useConfirm();
    const [tab, setTab] = useState<'incoming' | 'outgoing'>('incoming');
    const [data, setData] = useState<{ incoming: Transfer[]; outgoing: Transfer[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [receiving, setReceiving] = useState<Transfer | null>(null);

    const load = useCallback(async () => {
        if (!hasBranches) return;
        setError(null);
        try { setData(await api.get('/inventory/transfers')); }
        catch (e) { setError(errText(e, 'Could not load transfers.')); }
    }, [hasBranches]);
    useEffect(() => { load(); }, [load]);

    if (!hasBranches) {
        return (
            <Page title="Transfers" sub="Move stock between your shops.">
                <EmptyState icon="local_shipping" title="Transfers come with the Branches plan"
                    body="Send stock from one shop to another, see what is on the way, and confirm what arrived — with batches and expiry dates carried across."
                    action={onUpgrade ? <button type="button" className="ak-btn" onClick={onUpgrade}>See plans</button> : undefined} />
            </Page>
        );
    }

    const pendingIn = data?.incoming.filter(t => t.status === 'in_transit').length || 0;
    const list = data ? data[tab] : [];

    const cancel = async (t: Transfer) => {
        if (!await confirm({ title: 'Cancel this transfer?', message: 'The stock comes back onto this shop’s shelf.', confirmLabel: 'Cancel transfer', danger: true })) return;
        try { await api.post(`/inventory/transfers/${t.id}/cancel`, {}, { skipQueue: true }); notify('Transfer cancelled'); load(); onChanged?.(); }
        catch (e) { notify(errText(e, 'Could not cancel it.')); }
    };

    return (
        <Page title="Transfers" sub="Stock leaves when you send it and arrives when the other shop confirms it."
            action={canManage ? <button type="button" className="ak-btn" onClick={() => setSending(true)}>Send stock</button> : undefined}>
            <Segmented ariaLabel="Direction" value={tab} onChange={setTab}
                options={[{ id: 'incoming', label: 'Coming in', count: pendingIn }, { id: 'outgoing', label: 'Sent' }]} />
            {error && <Banner tone="bad" icon="error">{error}</Banner>}
            {!data && !error && <div className="ak-card"><SkeletonRows count={3} /></div>}
            {data && !list.length && (
                <EmptyState icon="local_shipping" title={tab === 'incoming' ? 'Nothing coming in' : 'Nothing sent yet'}
                    body={tab === 'incoming' ? 'When another of your shops sends stock here, it shows up to be received.' : 'Send stock to another of your shops with Send stock.'} />
            )}
            {list.length > 0 && (
                <div className="ak-card ak-rows">
                    {list.map(t => {
                        const units = t.items.reduce((s, i) => s + i.quantity, 0);
                        const short = t.status === 'received' ? t.items.reduce((s, i) => s + (i.quantity - (i.receivedQuantity ?? i.quantity)), 0) : 0;
                        return (
                            <div key={t.id} className="ak-row" style={{ cursor: 'default', flexWrap: 'wrap' }}>
                                <div className="ak-row__main">
                                    <div className="ak-row__name">{tab === 'incoming' ? `From ${t.fromName}` : `To ${t.toName}`}</div>
                                    <div className="ak-row__meta">
                                        {t.items.length} line{t.items.length === 1 ? '' : 's'} · {units} units · {new Date(t.createdAt).toLocaleDateString()}
                                        {short > 0 ? ` · ${short} short on arrival` : ''}{t.note ? ` · ${t.note}` : ''}
                                    </div>
                                </div>
                                <Chip tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Chip>
                                {t.status === 'in_transit' && tab === 'incoming' && <button type="button" className="ak-btn ak-btn-sm" onClick={() => setReceiving(t)}>Receive</button>}
                                {t.status === 'in_transit' && tab === 'outgoing' && canManage && <button type="button" className="ak-btn-ghost ak-btn-sm" onClick={() => cancel(t)}>Cancel</button>}
                            </div>
                        );
                    })}
                </div>
            )}
            {sending && <SendSheet products={products} onClose={() => setSending(false)} onDone={() => { setSending(false); setTab('outgoing'); notify('Stock sent'); load(); onChanged?.(); }} />}
            {receiving && <ReceiveSheet transfer={receiving} onClose={() => setReceiving(null)} onDone={() => { setReceiving(null); notify('Stock received'); load(); onChanged?.(); }} />}
        </Page>
    );
};

const SendSheet: React.FC<{ products: Product[]; onClose: () => void; onDone: () => void }> = ({ products, onClose, onDone }) => {
    const [dests, setDests] = useState<{ id: string; name: string }[] | null>(null);
    const [toStoreId, setTo] = useState('');
    const [lines, setLines] = useState<{ productId: string; quantity: string }[]>([{ productId: '', quantity: '' }]);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        api.get<{ id: string; name: string }[]>('/inventory/transfers/destinations')
            .then(d => { setDests(d); if (d.length === 1) setTo(d[0].id); })
            .catch(e => setError(errText(e, 'Could not load your shops.')));
    }, []);
    const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
    const valid = lines.filter(l => l.productId && Number(l.quantity) > 0);
    const over = valid.find(l => Number(l.quantity) > (Number(byId.get(l.productId)?.stock) || 0));
    const ready = !!toStoreId && valid.length > 0 && !over;
    const set = (i: number, patch: Partial<{ productId: string; quantity: string }>) => setLines(ls => ls.map((l, j) => j === i ? { ...l, ...patch } : l));
    const send = async () => {
        setBusy(true); setError(null);
        try {
            await api.post('/inventory/transfers', { toStoreId, note: note.trim() || undefined, items: valid.map(l => ({ productId: l.productId, quantity: Number(l.quantity) })) }, { skipQueue: true });
            onDone();
        } catch (e) { setError(errText(e, 'Could not send the stock.')); }
        finally { setBusy(false); }
    };
    return (
        <Sheet title="Send stock to another shop" wide onClose={onClose} footerRow
            footer={<><button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button><button type="button" className="ak-btn" disabled={!ready || busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button></>}>
            <div className="ak-form">
                {error && <Banner tone="bad" icon="error">{error}</Banner>}
                {dests && !dests.length && <Banner tone="info" icon="info">You have no other shop to send to. Add one in My Shops.</Banner>}
                <Field label="Send to" wide>
                    <select className="ak-input" value={toStoreId} onChange={e => setTo(e.target.value)}>
                        <option value="">Choose a shop…</option>
                        {(dests || []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                </Field>
                {lines.map((l, i) => (
                    <React.Fragment key={i}>
                        <Field label={i === 0 ? 'Product' : `Product ${i + 1}`}><ProductSelect products={products} value={l.productId} onChange={v => set(i, { productId: v })} filter={p => (Number(p.stock) || 0) > 0} /></Field>
                        <Field label="Units" hint={l.productId && Number(l.quantity) > (Number(byId.get(l.productId)?.stock) || 0) ? `Only ${Number(byId.get(l.productId)?.stock) || 0} in stock` : undefined}>
                            <input className="ak-input ak-input--num" inputMode="decimal" value={l.quantity} onChange={e => set(i, { quantity: e.target.value })} />
                        </Field>
                    </React.Fragment>
                ))}
                <div className="ak-field--wide"><button type="button" className="ak-btn-ghost ak-btn-sm" onClick={() => setLines(ls => [...ls, { productId: '', quantity: '' }])}>+ Add another product</button></div>
                <Field label="Note" hint="Optional — the driver, the vehicle, anything the other shop should know." wide><input className="ak-input" value={note} onChange={e => setNote(e.target.value)} /></Field>
                <p className="ak-note ak-field--wide">Stock leaves this shop as soon as you send it. Items with expiry dates travel with their batch and date.</p>
            </div>
        </Sheet>
    );
};

const ReceiveSheet: React.FC<{ transfer: Transfer; onClose: () => void; onDone: () => void }> = ({ transfer, onClose, onDone }) => {
    const [counts, setCounts] = useState<Record<string, string>>(() => Object.fromEntries(transfer.items.map(i => [i.id, String(i.quantity)])));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const short = transfer.items.reduce((s, i) => s + Math.max(0, i.quantity - (Number(counts[i.id]) || 0)), 0);
    const receive = async () => {
        setBusy(true); setError(null);
        try {
            await api.post(`/inventory/transfers/${transfer.id}/receive`, { items: transfer.items.map(i => ({ id: i.id, receivedQuantity: Math.min(i.quantity, Math.max(0, Number(counts[i.id]) || 0)) })) }, { skipQueue: true });
            onDone();
        } catch (e) { setError(errText(e, 'Could not receive the stock.')); }
        finally { setBusy(false); }
    };
    return (
        <Sheet title={`Receive from ${transfer.fromName}`} subtitle="Count what actually arrived. Change a number only if something is missing." onClose={onClose} footerRow
            footer={<><button type="button" className="ak-btn-ghost" onClick={onClose}>Not now</button><button type="button" className="ak-btn" disabled={busy} onClick={receive}>{busy ? 'Saving…' : short > 0 ? `Receive (${short} short)` : 'Everything arrived'}</button></>}>
            <div className="ak-form">
                {error && <Banner tone="bad" icon="error">{error}</Banner>}
                {transfer.items.map(i => (
                    <Field key={i.id} label={`${i.name}${i.batchNo ? ` · batch ${i.batchNo}` : ''}${i.expiryDate ? ` · exp ${i.expiryDate}` : ''}`} hint={`${i.quantity} sent`} wide>
                        <input className="ak-input ak-input--num" inputMode="decimal" value={counts[i.id]} onChange={e => setCounts(c => ({ ...c, [i.id]: e.target.value }))} />
                    </Field>
                ))}
            </div>
        </Sheet>
    );
};

// ════════════════════════════════ Sizes & colours ════════════════════════════════

export const VariantsScreen: React.FC<{ products: Product[]; categories: Category[]; storeSettings: StoreSettings | null; canManage: boolean; notify: Notify; onChanged?: () => void }> = ({ products, categories, storeSettings, canManage, notify, onChanged }) => {
    const [creating, setCreating] = useState<{ groupId?: string; name?: string } | null>(null);
    const groups = useMemo(() => {
        const m = new Map<string, Product[]>();
        for (const p of products) if (p.variantGroupId && (p as any).status !== 'archived') m.set(p.variantGroupId, [...(m.get(p.variantGroupId) || []), p]);
        return [...m.entries()].map(([id, items]) => ({ id, name: items[0].variantGroupName || items[0].name, items })).sort((a, b) => a.name.localeCompare(b.name));
    }, [products]);
    return (
        <Page title="Sizes & colours" sub="One product in several sizes or colours. Each one has its own price, barcode and stock, and sells at the till like any product."
            action={canManage ? <button type="button" className="ak-btn" onClick={() => setCreating({})}>New product with sizes</button> : undefined}>
            {!groups.length && <EmptyState icon="style" title="No products with sizes yet" body="Shoes in sizes 38–44, a shirt in three colours, a drink in 330ml and 500ml — set them up once and every combination is made for you." />}
            {groups.map(g => {
                const stock = g.items.reduce((s, p) => s + (Number(p.stock) || 0), 0);
                return (
                    <section key={g.id} className="ak-card">
                        <div className="ak-row" style={{ cursor: 'default' }}>
                            <div className="ak-row__main">
                                <div className="ak-row__name">{g.name}</div>
                                <div className="ak-row__meta">{g.items.length} versions · {stock} in stock</div>
                            </div>
                            {canManage && <button type="button" className="ak-btn-ghost ak-btn-sm" onClick={() => setCreating({ groupId: g.id, name: g.name })}>Add sizes</button>}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '10px 14px 14px' }}>
                            {g.items.map(p => (
                                <Chip key={p.id} tone={(Number(p.stock) || 0) <= 0 ? 'bad' : 'neutral'}>
                                    {Object.values(p.variantOptions || {}).join(' / ') || p.name} · {Number(p.stock) || 0} · {money(Number(p.price), storeSettings)}
                                </Chip>
                            ))}
                        </div>
                    </section>
                );
            })}
            {creating && <VariantSheet categories={categories} groupId={creating.groupId} groupName={creating.name} onClose={() => setCreating(null)}
                onDone={n => { setCreating(null); notify(`${n} product${n === 1 ? '' : 's'} added`); onChanged?.(); }} />}
        </Page>
    );
};

const VariantSheet: React.FC<{ categories: Category[]; groupId?: string; groupName?: string; onClose: () => void; onDone: (created: number) => void }> = ({ categories, groupId, groupName, onClose, onDone }) => {
    const [name, setName] = useState(groupName || '');
    const [price, setPrice] = useState('');
    const [cost, setCost] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [opts, setOpts] = useState<{ key: string; values: string }[]>([{ key: 'Size', values: '' }, { key: 'Colour', values: '' }]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const options: Record<string, string[]> = {};
    for (const o of opts) {
        const vals = o.values.split(',').map(v => v.trim()).filter(Boolean);
        if (o.key.trim() && vals.length) options[o.key.trim()] = vals;
    }
    const count: number = Object.values(options).reduce((n, v) => n * v.length, Object.keys(options).length ? 1 : 0);
    const ready = count > 0 && count <= 100 && (groupId || (name.trim() && Number(price) > 0));
    const save = async () => {
        setBusy(true); setError(null);
        try {
            const r: any = await api.post('/inventory/variants', {
                groupId, name: name.trim() || undefined, options,
                price: Number(price) || undefined, costPrice: cost ? Number(cost) : undefined, categoryId: categoryId || undefined,
            }, { skipQueue: true });
            onDone(r?.created?.length ?? 0);
        } catch (e) { setError(errText(e, 'Could not create them.')); }
        finally { setBusy(false); }
    };
    return (
        <Sheet title={groupId ? `Add sizes to ${groupName}` : 'New product with sizes'} onClose={onClose} footerRow
            footer={<><button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button><button type="button" className="ak-btn" disabled={!ready || busy} onClick={save}>{busy ? 'Saving…' : `Create ${count || ''} product${count === 1 ? '' : 's'}`}</button></>}>
            <div className="ak-form">
                {error && <Banner tone="bad" icon="error">{error}</Banner>}
                {!groupId && <>
                    <Field label="Product name" wide><input className="ak-input" placeholder="e.g. Polo shirt" value={name} onChange={e => setName(e.target.value)} /></Field>
                    <Field label="Selling price"><input className="ak-input ak-input--num" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} /></Field>
                    <Field label="Cost of one" hint={costsTooMuch(cost, price) ? 'More than it sells for. Enter the cost of one, not a whole carton.' : 'Optional. One piece, not a whole carton.'}><input className="ak-input ak-input--num" inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} /></Field>
                    <Field label="Category" wide>
                        <select className="ak-input" value={categoryId} onChange={e => setCategoryId(e.target.value)}>
                            <option value="">No category</option>
                            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    </Field>
                </>}
                {opts.map((o, i) => (
                    <React.Fragment key={i}>
                        <Field label="Option"><input className="ak-input" value={o.key} onChange={e => setOpts(os => os.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} /></Field>
                        <Field label="Values, separated by commas"><input className="ak-input" placeholder={i === 0 ? 'S, M, L, XL' : 'Red, Blue'} value={o.values} onChange={e => setOpts(os => os.map((x, j) => j === i ? { ...x, values: e.target.value } : x))} /></Field>
                    </React.Fragment>
                ))}
                {opts.length < 3 && <div className="ak-field--wide"><button type="button" className="ak-btn-ghost ak-btn-sm" onClick={() => setOpts(os => [...os, { key: '', values: '' }])}>+ Add another option</button></div>}
                <p className="ak-note ak-field--wide">
                    {count > 100 ? `That makes ${count} products — keep it to 100 or fewer.` : count ? `Makes ${count} product${count === 1 ? '' : 's'}, each with its own stock and SKU. Prices can be changed one by one afterwards.${groupId ? ' Ones that already exist are skipped.' : ''}` : 'Add values to at least one option.'}
                </p>
            </div>
        </Sheet>
    );
};
