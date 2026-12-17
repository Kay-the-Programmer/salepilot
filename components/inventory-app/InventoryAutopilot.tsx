import React, { useEffect, useState } from 'react';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { formatMoney } from '../crm/crmModel';
import { useToast } from '../../contexts/ToastContext';
import {
    automationApi, ReorderPointRow, StockHealthRow, PriceSuggestionRow, StockIssueKind,
} from '../../services/automation';

type Tab = 'problems' | 'reorder' | 'prices' | 'today';

interface Props {
    storeSettings?: StoreSettings | null;
    /** Owners/admins see the end-of-day summary (it shows profit and till variance). */
    canSeeSummary: boolean;
    onViewItems: () => void;
    onStockTake: () => void;
    onBuyStock?: () => void;
}

const ISSUE: Record<StockIssueKind, { label: string; why: string; action: string }> = {
    negative_stock: { label: 'Stock below zero', why: 'More was sold than was ever recorded coming in.', action: 'Count it' },
    selling_at_zero: { label: 'Selling at zero', why: 'Still selling while stock shows 0 — a delivery was probably not recorded.', action: 'Record delivery' },
    below_cost: { label: 'Priced below cost', why: 'Every sale of this item loses money.', action: 'Fix price' },
    missing_cost: { label: 'No cost price', why: 'Profit and stock value are wrong until the cost is set.', action: 'Add cost' },
    dead_stock: { label: 'Not selling', why: 'No sales in 60 days — money sitting on the shelf.', action: 'Review' },
};

const pct = (m: number) => `${Math.round(m * 100)}%`;

/** Ticked set for a list of product ids, all ticked by default. */
const useTicks = () => {
    const [ticked, setTicked] = useState<Set<string>>(new Set());
    const reset = (ids: string[]) => setTicked(new Set(ids));
    const toggle = (id: string) => setTicked(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    return { ticked, reset, toggle };
};

const Empty: React.FC<{ icon: string; title: string; text: string }> = ({ icon, title, text }) => (
    <div className="crm-empty" style={{ padding: '48px 16px' }}>
        <Icon name={icon} size={40} />
        <p className="crm-empty__title">{title}</p>
        <p className="crm-empty__text">{text}</p>
    </div>
);

/**
 * Autopilot — the shop's own numbers, checked for it. Everything here is a
 * fixed rule on the store's sales and stock (no AI): learned reorder points,
 * stock problems, prices that keep the margin, and today's summary. Changes
 * apply only to what the owner ticks, and the server recomputes each one.
 */
export const InventoryAutopilot: React.FC<Props> = ({ storeSettings, canSeeSummary, onViewItems, onStockTake, onBuyStock }) => {
    const { showToast } = useToast();
    const [tab, setTab] = useState<Tab>('problems');
    const [problems, setProblems] = useState<StockHealthRow[] | null>(null);
    const [reorder, setReorder] = useState<ReorderPointRow[] | null>(null);
    const [prices, setPrices] = useState<PriceSuggestionRow[] | null>(null);
    const [summary, setSummary] = useState<{ title: string; message: string } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const reorderTicks = useTicks();
    const priceTicks = useTicks();

    const load = async () => {
        setError(null);
        try {
            const [h, r, p, s] = await Promise.all([
                automationApi.stockHealth(),
                automationApi.reorderPoints(),
                automationApi.prices(),
                canSeeSummary ? automationApi.daySummary() : Promise.resolve(null),
            ]);
            setProblems(h.items);
            setReorder(r.items); reorderTicks.reset(r.items.map(i => i.productId));
            setPrices(p.items); priceTicks.reset(p.items.map(i => i.productId));
            setSummary(s);
        } catch (err: any) {
            setError(err?.body?.message || err?.message || 'Could not check your stock right now.');
        }
    };
    useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

    const applyReorder = async () => {
        if (busy || reorderTicks.ticked.size === 0) return;
        setBusy(true);
        try {
            const res = await automationApi.applyReorderPoints([...reorderTicks.ticked]) as { applied: ReorderPointRow[] };
            showToast(`Reorder points updated for ${res.applied.length} item${res.applied.length === 1 ? '' : 's'}.`, 'success');
            await load();
        } catch (err: any) {
            showToast(err?.body?.message || 'Could not update reorder points.', 'error');
        } finally { setBusy(false); }
    };

    const applyPrices = async () => {
        if (busy || priceTicks.ticked.size === 0) return;
        setBusy(true);
        try {
            const res = await automationApi.applyPrices([...priceTicks.ticked]) as { applied: PriceSuggestionRow[] };
            showToast(`New prices set for ${res.applied.length} item${res.applied.length === 1 ? '' : 's'}.`, 'success');
            await load();
        } catch (err: any) {
            showToast(err?.body?.message || 'Could not update prices.', 'error');
        } finally { setBusy(false); }
    };

    const fixFor = (row: StockHealthRow) => {
        if (row.fix === 'count') return onStockTake;
        if (row.fix === 'receive' && onBuyStock) return onBuyStock;
        return onViewItems;
    };

    const loading = problems === null && !error;
    const urgent = (problems || []).filter(p => p.severity !== 'low').length;

    const tabs: { id: Tab; label: string; count?: number }[] = [
        { id: 'problems', label: 'Stock problems', count: problems?.length },
        { id: 'reorder', label: 'Reorder points', count: reorder?.length },
        { id: 'prices', label: 'Prices', count: prices?.length },
        ...(canSeeSummary ? [{ id: 'today' as Tab, label: 'Today' }] : []),
    ];

    return (
        <main className="crm-main crm-section-fade">
            <div className="crm-pagehead">
                <h2 className="crm-pagehead__title">Autopilot</h2>
                <p className="crm-pagehead__sub">Your stock and prices, checked against your own sales. Nothing changes until you tick it and confirm.</p>
            </div>

            <div className="crm-bento crm-bento--3" style={{ marginBottom: 20 }}>
                <div className={`crm-stat${urgent ? ' ap-stat--alert' : ''}`}><div><p className="crm-stat__label">Problems to fix</p><p className="crm-stat__value">{problems ? urgent : '–'}</p></div></div>
                <div className="crm-stat"><div><p className="crm-stat__label">Reorder points to update</p><p className="crm-stat__value">{reorder ? reorder.length : '–'}</p></div></div>
                <div className={`crm-stat${prices?.length ? ' ap-stat--alert' : ''}`}><div><p className="crm-stat__label">Prices losing margin</p><p className="crm-stat__value">{prices ? prices.length : '–'}</p></div></div>
            </div>

            <div className="ap-tabs" role="tablist">
                {tabs.map(t => (
                    <button key={t.id} type="button" role="tab" aria-selected={tab === t.id}
                        className={`ap-tab${tab === t.id ? ' is-active' : ''}`} onClick={() => setTab(t.id)}>
                        {t.label}{t.count ? <span className="ap-tab__count">{t.count}</span> : null}
                    </button>
                ))}
            </div>

            {error && (
                <div className="crm-panel">
                    <Empty icon="cloud_off" title="Couldn't check your stock" text={error} />
                    <div style={{ textAlign: 'center', paddingBottom: 24 }}>
                        <button type="button" className="crm-btn crm-btn--outlined" onClick={() => void load()}>Try again</button>
                    </div>
                </div>
            )}
            {loading && <div className="crm-panel"><Empty icon="hourglass_top" title="Checking your stock…" text="Going through your sales and stock." /></div>}

            {!error && !loading && tab === 'problems' && (
                <div className="crm-panel">
                    <div className="crm-panel__head">
                        <h3 className="crm-panel__title">Stock problems</h3>
                        <button className="crm-link" type="button" onClick={onViewItems}>Open inventory</button>
                    </div>
                    {problems!.length === 0 ? (
                        <Empty icon="task_alt" title="No problems found" text="Stock, costs and prices all look right." />
                    ) : problems!.map(row => (
                        <div key={`${row.productId}-${row.kind}`} className="inv-stock-row">
                            <div className="inv-stock-row__left" style={{ minWidth: 0 }}>
                                <span className={`ap-sev ap-sev--${row.severity}`}><Icon name={row.severity === 'high' ? 'error' : row.severity === 'medium' ? 'warning' : 'info'} size={22} fill={1} /></span>
                                <div style={{ minWidth: 0 }}>
                                    <p className="inv-stock-row__name">{row.name} · {ISSUE[row.kind].label}</p>
                                    <p className="inv-stock-row__sku">
                                        {ISSUE[row.kind].why} Stock {row.stock}, price {formatMoney(row.price, storeSettings)}
                                        {row.costPrice != null ? `, cost ${formatMoney(row.costPrice, storeSettings)}` : ''}.
                                    </p>
                                </div>
                            </div>
                            <button type="button" className="crm-btn crm-btn--outlined ap-fix" onClick={fixFor(row)}>{ISSUE[row.kind].action}</button>
                        </div>
                    ))}
                </div>
            )}

            {!error && !loading && tab === 'reorder' && (
                <div className="crm-panel">
                    <div className="crm-panel__head">
                        <h3 className="crm-panel__title">Reorder points learned from sales</h3>
                        {reorder!.length > 0 && (
                            <button type="button" className="crm-btn crm-btn--filled ap-cta" disabled={busy || reorderTicks.ticked.size === 0} onClick={() => void applyReorder()}>
                                <Icon name="done_all" size={20} /> Update {reorderTicks.ticked.size}
                            </button>
                        )}
                    </div>
                    <p className="inv-stock-row__sku" style={{ padding: '0 16px 12px' }}>
                        Daily sales over the last 30 days × (supplier delivery time + 3 spare days). Buy stock then suggests orders at the right time.
                    </p>
                    {reorder!.length === 0 ? (
                        <Empty icon="task_alt" title="Reorder points are up to date" text="They match how fast your items sell." />
                    ) : reorder!.map(row => (
                        <label key={row.productId} className="inv-stock-row" style={{ cursor: 'pointer' }}>
                            <div className="inv-stock-row__left" style={{ minWidth: 0 }}>
                                <input type="checkbox" className="ap-check" checked={reorderTicks.ticked.has(row.productId)} onChange={() => reorderTicks.toggle(row.productId)} />
                                <div style={{ minWidth: 0 }}>
                                    <p className="inv-stock-row__name">{row.name}</p>
                                    <p className="inv-stock-row__sku">
                                        Sold {+row.unitsSold30.toFixed(2)} in 30 days · {row.supplierName ? `${row.supplierName} delivers in` : 'no supplier set, delivery assumed'} ~{row.leadTimeDays} day{row.leadTimeDays === 1 ? '' : 's'}
                                    </p>
                                </div>
                            </div>
                            <span className="ap-change">Reorder at {row.current}{row.currentIsShopDefault ? ' (shop default)' : ''} <span className="ap-change__arrow">→</span> <span className="ap-change__to">{row.learned}</span></span>
                        </label>
                    ))}
                </div>
            )}

            {!error && !loading && tab === 'prices' && (
                <div className="crm-panel">
                    <div className="crm-panel__head">
                        <h3 className="crm-panel__title">Prices that keep your margin</h3>
                        {prices!.length > 0 && (
                            <button type="button" className="crm-btn crm-btn--filled ap-cta" disabled={busy || priceTicks.ticked.size === 0} onClick={() => void applyPrices()}>
                                <Icon name="sell" size={20} /> Set {priceTicks.ticked.size} price{priceTicks.ticked.size === 1 ? '' : 's'}
                            </button>
                        )}
                    </div>
                    <p className="inv-stock-row__sku" style={{ padding: '0 16px 12px' }}>
                        Items whose cost went up while the price stayed the same. The new price earns what the item usually makes, rounded up to {formatMoney(0.5, storeSettings)}.
                    </p>
                    {prices!.length === 0 ? (
                        <Empty icon="task_alt" title="Margins are holding" text="No item is earning less than it usually does." />
                    ) : prices!.map(row => (
                        <label key={row.productId} className="inv-stock-row" style={{ cursor: 'pointer' }}>
                            <div className="inv-stock-row__left" style={{ minWidth: 0 }}>
                                <input type="checkbox" className="ap-check" checked={priceTicks.ticked.has(row.productId)} onChange={() => priceTicks.toggle(row.productId)} />
                                <div style={{ minWidth: 0 }}>
                                    <p className="inv-stock-row__name">{row.name}</p>
                                    <p className="inv-stock-row__sku">
                                        Cost {formatMoney(row.costPrice, storeSettings)} · margin {pct(row.currentMargin)}, usually {pct(row.targetMargin)}{row.basedOnHistory ? '' : ' (standard)'}
                                    </p>
                                </div>
                            </div>
                            <span className="ap-change">
                                {formatMoney(row.price, storeSettings)} <span className="ap-change__arrow">→</span> <span className="ap-change__to">{formatMoney(row.suggestedPrice, storeSettings)}</span>
                            </span>
                        </label>
                    ))}
                </div>
            )}

            {!error && !loading && tab === 'today' && canSeeSummary && (
                <div className="crm-panel">
                    <div className="crm-panel__head"><h3 className="crm-panel__title">{summary?.title || 'Today'}</h3></div>
                    <p style={{ padding: '0 16px 20px', lineHeight: 1.6 }}>{summary?.message || 'No summary yet.'}</p>
                    <p className="inv-stock-row__sku" style={{ padding: '0 16px 20px' }}>
                        This is also sent to your notifications every evening after 21:00.
                    </p>
                </div>
            )}
        </main>
    );
};

export default InventoryAutopilot;
