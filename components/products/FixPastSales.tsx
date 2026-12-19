import React, { useCallback, useEffect, useState } from 'react';
import type { StoreSettings } from '../../types';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/currency';
import { announcePastCostsFixed } from '../../utils/storeEvents';
import { costsTooMuch } from '../../utils/costEntry';
import { useToast } from '../../contexts/ToastContext';
import { Sheet } from '../standalone/AppKit';

interface PastCostGroup { cost: number; units: number; sales: number; revenue: number; from: string; to: string }
interface PastCosts {
    productId: string; name: string; price: number; currentCost: number;
    groups: PastCostGroup[]; closedSales: number;
}

const load = (productId: string) =>
    api.get<PastCosts>(`/products/${encodeURIComponent(productId)}/past-costs`, { useCache: false });

/** Sold at a loss on a cost that has since come down: almost certainly a typing mistake. */
const isLoss = (g: PastCostGroup, currentCost: number) =>
    g.units > 0 && g.cost > currentCost && g.cost > g.revenue / g.units + 0.004;

const plural = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;
const shortDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * "Was the old cost a mistake?"
 *
 * A sale keeps the cost it was made at, so that a supplier's price rise does not
 * rewrite last month. When the cost was simply typed wrong, the owner says so
 * here and the past sales, the reports and the books are all put right.
 */
export const FixPastSalesSheet: React.FC<{
    productId: string;
    storeSettings: StoreSettings;
    /** The cost just replaced. Given, the sheet stays hidden when no sale used it. */
    replacedCost?: number;
    onClose: () => void;
    onFixed?: () => void;
    /** Offered when the product's cost still needs correcting first. */
    onOpenProduct?: (id: string) => void;
}> = ({ productId, storeSettings, replacedCost, onClose, onFixed, onOpenProduct }) => {
    const { showToast } = useToast();
    const [data, setData] = useState<PastCosts | null>(null);
    const [picked, setPicked] = useState<Set<number>>(new Set());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const asking = replacedCost !== undefined;

    useEffect(() => {
        let live = true;
        load(productId).then(d => {
            if (!live) return;
            const match = d.groups.filter(g => (asking ? Math.abs(g.cost - replacedCost!) < 0.006 : isLoss(g, d.currentCost)));
            if (asking && !match.length) { onClose(); return; }
            setPicked(new Set((match.length ? match : d.groups.length === 1 ? d.groups : []).map(g => g.cost)));
            setData(d);
        }).catch(e => {
            if (!live) return;
            // Uninvited, it must not interrupt with its own trouble.
            if (asking) onClose(); else setError(e?.message || 'Could not load the past sales.');
        });
        return () => { live = false; };
        // Loaded once for the product it was opened on.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [productId]);

    if (asking && !data) return null;

    const money = (n: number) => formatCurrency(n, storeSettings);
    const stillWrong = !!data && (costsTooMuch(data.currentCost, data.price) || !(data.currentCost > 0));
    const chosen = data?.groups.filter(g => picked.has(g.cost)) ?? [];
    const sum = (f: (g: PastCostGroup) => number) => chosen.reduce((a, g) => a + f(g), 0);
    const was = sum(g => g.revenue - g.cost * g.units);
    const willBe = sum(g => g.revenue - (data?.currentCost ?? 0) * g.units);

    const fix = async () => {
        if (!data || !chosen.length || busy) return;
        setBusy(true);
        setError(null);
        try {
            await api.post(`/products/${encodeURIComponent(productId)}/past-costs`,
                { costs: chosen.map(g => g.cost), cost: data.currentCost }, { skipQueue: true });
            announcePastCostsFixed();
            showToast(`Past sales of ${data.name} now use ${money(data.currentCost)}. Your reports are updated.`, 'success');
            onFixed?.();
            onClose();
        } catch (e: any) {
            setError(e?.message || 'Could not update past sales. Try again.');
            setBusy(false);
        }
    };

    const canFix = !!data && data.groups.length > 0 && !stillWrong;
    return (
        <Sheet
            title={asking ? 'Fix past sales too?' : 'Fix past sales'}
            subtitle={data?.name}
            onClose={onClose}
            footerRow
            footer={canFix ? <>
                <button type="button" className="ak-btn-ghost" disabled={busy} onClick={onClose}>{asking ? 'No, the price changed' : 'Cancel'}</button>
                <button type="button" className="ak-btn" disabled={busy || !chosen.length} onClick={fix}>
                    {busy ? 'Fixing…' : asking ? 'Yes, fix past sales' : 'Fix past sales'}
                </button>
            </> : <>
                <button type="button" className="ak-btn-ghost" onClick={onClose}>Close</button>
                {stillWrong && onOpenProduct && <button type="button" className="ak-btn" onClick={() => onOpenProduct(productId)}>Open product</button>}
            </>}
        >
            {!data && !error && <p className="text-sm text-brand-text-muted">Loading past sales…</p>}
            {data && stillWrong && (
                <p className="text-sm text-brand-text">
                    {data.currentCost > 0
                        ? <>One still costs <strong>{money(data.currentCost)}</strong> but sells for <strong>{money(data.price)}</strong>. Correct the cost on the product first, then its past sales can be fixed.</>
                        : 'This product has no cost price. Set it on the product first.'}
                </p>
            )}
            {data && !stillWrong && !data.groups.length && (
                <p className="text-sm text-brand-text">
                    Its past sales already use today’s cost of {money(data.currentCost)}. If a figure still looks wrong, check the price it was sold at.
                </p>
            )}
            {canFix && data && (
                <div className="space-y-3 text-sm text-brand-text">
                    <p>
                        {asking
                            ? <>Was <strong>{money(replacedCost!)}</strong> a mistake? These sales were recorded at that cost, so your reports still use it.</>
                            : <>One now costs <strong>{money(data.currentCost)}</strong>. Choose the costs that were typed wrong.</>}
                    </p>
                    <ul className="space-y-2">
                        {(asking ? chosen : data.groups).map(g => (
                            <li key={g.cost}>
                                <label className="flex items-start gap-3 p-3 rounded-lg border border-brand-border">
                                    {!asking && (
                                        <input type="checkbox" className="mt-1 w-4 h-4" checked={picked.has(g.cost)}
                                            onChange={() => setPicked(prev => {
                                                const next = new Set(prev);
                                                if (!next.delete(g.cost)) next.add(g.cost);
                                                return next;
                                            })} />
                                    )}
                                    <span>
                                        <span className="block font-bold">{g.cost > 0 ? `${money(g.cost)} each` : 'No cost recorded'}</span>
                                        <span className="block text-xs text-brand-text-muted mt-0.5">
                                            {g.units.toLocaleString()} sold in {plural(g.sales, 'sale')}, {shortDay(g.from)} to {shortDay(g.to)}
                                        </span>
                                    </span>
                                </label>
                            </li>
                        ))}
                    </ul>
                    {chosen.length > 0 && (
                        <dl className="grid grid-cols-2 gap-2 tabular-nums">
                            <div className="p-3 rounded-lg bg-surface-variant">
                                <dt className="text-xs text-brand-text-muted">Profit on them now</dt>
                                <dd className={`font-bold ${was < 0 ? 'text-danger' : ''}`}>{money(was)}</dd>
                            </div>
                            <div className="p-3 rounded-lg bg-success-muted">
                                <dt className="text-xs text-brand-text-muted">After the fix</dt>
                                <dd className={`font-bold ${willBe < 0 ? 'text-danger' : ''}`}>{money(willBe)}</dd>
                            </div>
                        </dl>
                    )}
                    <p className="text-xs text-brand-text-muted">
                        Only the cost changes. What customers paid stays the same.
                        {data.closedSales > 0 && ` ${plural(data.closedSales, 'sale')} in a closed period will be left as ${data.closedSales === 1 ? 'it is' : 'they are'}.`}
                    </p>
                </div>
            )}
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}
        </Sheet>
    );
};

/** On a product's page: past sales still show a loss from a cost since corrected. */
export const PastCostNotice: React.FC<{ productId: string; cost: number; storeSettings: StoreSettings }> = ({ productId, cost, storeSettings }) => {
    const [loss, setLoss] = useState<PastCostGroup[]>([]);
    const [open, setOpen] = useState(false);
    const refresh = useCallback(() => {
        let live = true;
        load(productId)
            .then(d => { if (live) setLoss(costsTooMuch(d.currentCost, d.price) ? [] : d.groups.filter(g => isLoss(g, d.currentCost))); })
            .catch(() => { if (live) setLoss([]); });
        return () => { live = false; };
    }, [productId]);
    useEffect(() => refresh(), [refresh, cost]);

    if (!loss.length) return null;
    const sales = loss.reduce((a, g) => a + g.sales, 0);
    return (
        <section role="status" className="p-3.5 rounded-lg border border-danger/30 bg-danger-muted/60 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-brand-text min-w-0 flex-1 basis-56">
                <strong>{plural(sales, 'past sale')} still {sales === 1 ? 'uses' : 'use'} the old cost</strong> of {loss.map(g => formatCurrency(g.cost, storeSettings)).join(', ')}, so your reports show a loss.
            </p>
            <button type="button" onClick={() => setOpen(true)} className="px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-bold">Fix past sales</button>
            {open && <FixPastSalesSheet productId={productId} storeSettings={storeSettings} onClose={() => setOpen(false)} onFixed={refresh} />}
        </section>
    );
};

export default FixPastSalesSheet;
