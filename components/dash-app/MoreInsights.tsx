import React, { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { StoreSettings } from '../../types';
import { MetricsResponse, MetricValue, useMetrics } from '../../services/metrics';
import { Icon } from '../crm/CrmBits';
import { MetricTile } from '../ui/MetricStrip';
import { StatCard, StatGrid } from '../ui/StatCard';
import { DashRange, metricsQueryFor, signedMoney } from './dashboardModel';

interface MoreInsightsProps {
    metrics: MetricsResponse;
    range: DashRange;
    storeSettings?: StoreSettings | null;
    open: boolean;
    onToggle: () => void;
    /** The line to point at, from a figure pressed further up. */
    focus: { line: string } | null;
    onShowProducts: () => void;
    /** The products sold, who sold them and other checks. Mounted only while open. */
    children?: React.ReactNode;
}

/** Fetched only once the section is opened: most visits never look at these. */
const EXTRA_KEYS = ['vat_collected', 'missing_cost', 'stock_adjustments', 'expiring_stock', 'store_credit'];

/** The lines that are answers, not steps. */
const TOTALS = new Set(['revenue', 'net_profit']);

/** Every figure that is not checked daily, closed until asked for. */
export const MoreInsights: React.FC<MoreInsightsProps> = ({ metrics, range, storeSettings, open, onToggle, focus, onShowProducts, children }) => {
    const navigate = useNavigate();
    const bodyRef = useRef<HTMLDivElement>(null);
    const line = focus?.line;
    const query = useMemo(() => (open ? { keys: EXTRA_KEYS, ...metricsQueryFor(range) } : null), [open, range]);
    const extra = useMetrics(query);

    useEffect(() => {
        if (open && focus) bodyRef.current?.querySelector(`[data-line="${focus.line}"]`)?.scrollIntoView({ block: focus.line === 'products' ? 'start' : 'center', behavior: 'smooth' });
    }, [open, focus]);

    const m: Record<string, MetricValue | undefined> = { ...metrics.metrics, ...extra.data?.metrics };
    const tiles = (keys: string[]) => keys.map(k => m[k]).filter((x): x is MetricValue => !!x)
        .map(x => <MetricTile key={x.key} m={x} storeSettings={storeSettings} onOpen={y => navigate(y.href!)} />);

    const lines = m.breakdown?.items || [];
    const cogs = lines.find(l => l.id === 'cogs');
    const odd = m.discrepancies;
    const issues = odd?.items || [];

    const row = (l: NonNullable<MetricValue['items']>[number], value: React.ReactNode, cls = '') => {
        const body = (
            <>
                <span className="dash-sum__name">
                    {l.name}
                    {l.note && <small>{l.note}</small>}
                </span>
                <span className="dash-sum__value">{value}</span>
                {l.href ? <Icon name="chevron_right" size={18} className="dash-sum__go" /> : <span className="dash-sum__go" />}
            </>
        );
        const c = `dash-sum__row${cls}${line === l.id ? ' is-focus' : ''}`;
        return (
            <li key={l.id} data-line={l.id}>
                {l.href
                    ? <button type="button" className={c} onClick={() => (l.id === 'cogs' ? onShowProducts() : navigate(l.href!))}>{body}</button>
                    : <div className={c}>{body}</div>}
            </li>
        );
    };

    return (
        <section className="dash-block dash-more">
            <button type="button" className="dash-more__toggle" aria-expanded={open} aria-controls="dash-more" onClick={onToggle}>
                <span>
                    <span className="dash-block__title">Additional insights</span>
                    <span className="dash-more__sub">Financial details · Inventory insights · Business performance · Products sold</span>
                </span>
                <span className="dash-more__state">{open ? 'Collapse' : 'Expand'} <Icon name={open ? 'expand_less' : 'expand_more'} size={20} /></span>
            </button>

            {open && (
                <div id="dash-more" className="dash-more__body" ref={bodyRef}>
                    <h4 className="dash-more__head">Financial details</h4>
                    <div className="dash-more__money">
                        <StatGrid cols={2} label="Financial details">
                            {cogs && <StatCard icon="inventory_2" label={cogs.name} value={signedMoney(Math.abs(cogs.value), storeSettings)} note="what the goods sold cost you"
                                onClick={onShowProducts} hint="Show the products sold" />}
                            {tiles(['gross_profit', 'margin_pct', 'refunds', 'vat_collected', 'vat_due'])}
                        </StatGrid>
                        {lines.length > 0 && (
                            <section className="dash-sum" aria-label={m.breakdown!.label}>
                                <h4 className="dash-sum__title">{m.breakdown!.label}</h4>
                                <ul>{lines.map(l => row(l, signedMoney(l.value, storeSettings), TOTALS.has(l.id) ? ' dash-sum__row--total' : ''))}</ul>
                                {odd && (
                                    <div data-line="discrepancies" className={line === 'discrepancies' ? 'is-focus' : undefined}>
                                        <h4 className="dash-sum__sub">Discrepancies <span>not part of the sum above</span></h4>
                                        {issues.length === 0
                                            ? <p className="dash-sum__clear">All clear. Nothing to check.</p>
                                            : <ul>{issues.map(i => row(i, i.units != null ? i.units.toLocaleString() : signedMoney(i.value, storeSettings)))}</ul>}
                                    </div>
                                )}
                            </section>
                        )}
                    </div>

                    <h4 className="dash-more__head">Inventory insights</h4>
                    <StatGrid cols={4} label="Inventory insights">{tiles(['stock_value', 'missing_cost', 'stock_adjustments', 'expiring_stock'])}</StatGrid>

                    <h4 className="dash-more__head">Business performance</h4>
                    <StatGrid cols={3} label="Business performance">{tiles(['sales_made', 'orders', 'aov', 'new_customers', 'store_credit'])}</StatGrid>

                    {extra.error && !extra.data && (
                        <p className="dash-key__offline">Some of these could not be loaded. <button type="button" className="dash-link" onClick={() => extra.reload()}>Try again</button></p>
                    )}
                    {children}
                </div>
            )}
        </section>
    );
};

export default MoreInsights;
