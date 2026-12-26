import React from 'react';
import { useNavigate } from 'react-router-dom';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { StatCard } from './StatCard';
import {
    AttentionItem, MetricPeriod, MetricScope, MetricValue, MetricsResponse, formatMetric, useMetrics,
} from '../../services/metrics';

/**
 * The context strip at the top of an app: 3–4 numbers that matter for the job
 * on that screen, each opening the list it counts.
 *
 * It renders what `GET /metrics` returns and nothing else — the server decides
 * which numbers this user may see, so a cashier's strip is simply shorter than
 * the owner's, and a strip with nothing to show renders nothing.
 */
interface MetricStripProps {
    scope?: MetricScope;
    /** Exact keys, in order. Overrides `scope`. */
    keys?: string[];
    period?: MetricPeriod;
    storeSettings?: StoreSettings | null;
    /** Use already-fetched metrics instead of fetching. */
    data?: MetricsResponse | null;
    loading?: boolean;
    /** Called instead of routing, for apps that switch sections in place. */
    onOpen?: (href: string, metric: MetricValue) => void;
    compact?: boolean;
    className?: string;
    /** How many tiles to show at most. */
    max?: number;
}

/** One icon per figure, so it is recognised before it is read. */
const METRIC_ICON: Record<string, string> = {
    revenue: 'payments', sales_made: 'point_of_sale', orders: 'receipt_long', aov: 'analytics',
    refunds: 'undo', expenses: 'account_balance_wallet', net_profit: 'savings', discrepancies: 'rule',
    gross_profit: 'trending_up', margin_pct: 'percent',
    low_stock: 'inventory', out_of_stock: 'production_quantity_limits', dead_stock: 'hourglass_empty', stock_value: 'inventory_2',
    payables: 'request_quote', overdue_bills: 'event_busy', open_orders: 'local_shipping', pending_orders: 'shopping_cart',
    new_customers: 'person_add', customers: 'group', lapsing_customers: 'person_off', receivables: 'account_balance',
    occupied_tonight: 'hotel', arrivals_today: 'login', departures_today: 'logout', unpaid_stays: 'pending_actions', occupancy_pct: 'percent',
    missing_cost: 'sell', stock_adjustments: 'rule', expiring_stock: 'event_busy', store_credit: 'savings', vat_collected: 'percent',
    open_bills: 'receipt', vat_due: 'account_balance', books_warnings: 'rule',
};

export const MetricTile: React.FC<{ m: MetricValue; storeSettings?: StoreSettings | null; onOpen?: (m: MetricValue) => void }> = ({ m, storeSettings, onOpen }) => (
    <StatCard
        icon={METRIC_ICON[m.key]}
        label={m.label}
        value={formatMetric(m, storeSettings)}
        note={m.note}
        delta={m.deltaPct}
        deltaUnit={m.format === 'pct' ? ' pts' : '%'}
        upIsGood={m.upIsGood}
        tone={m.tone}
        onClick={m.href && onOpen ? () => onOpen(m) : undefined}
        hint={m.href && onOpen ? 'Open the list' : undefined}
    />
);

export const MetricStrip: React.FC<MetricStripProps> = ({
    scope, keys, period = 'today', storeSettings, data: given, loading: givenLoading,
    onOpen, compact, className, max = 4,
}) => {
    const navigate = useNavigate();
    const own = useMetrics(given !== undefined ? null : { scope, keys, period });
    const data = given !== undefined ? given : own.data;
    const loading = given !== undefined ? !!givenLoading : own.loading;

    const open = (m: MetricValue) => {
        if (!m.href) return;
        if (onOpen) onOpen(m.href, m);
        else navigate(m.href);
    };

    const list = (keys?.length
        ? keys.map(k => data?.metrics[k]).filter((m): m is MetricValue => !!m)
        : Object.values(data?.metrics || {})
    ).filter(m => !m.series && !m.items).slice(0, max);

    const cls = `mstrip${compact ? ' mstrip--compact' : ''}${className ? ` ${className}` : ''}`;

    if (loading && !data) {
        return <div className={cls} aria-busy="true">{Array.from({ length: Math.min(max, 3) }, (_, i) => <div key={i} className="mstrip__skel" />)}</div>;
    }
    if (!data && own.error) {
        return <div className={cls}><p className="mstrip__error">Figures are unavailable right now. <button type="button" onClick={() => own.reload()}>Try again</button></p></div>;
    }
    if (!list.length) return null;
    return (
        <div className={cls} role="group" aria-label="Key figures">
            {list.map(m => <MetricTile key={m.key} m={m} storeSettings={storeSettings} onOpen={open} />)}
        </div>
    );
};

/**
 * "Needs attention" — every metric that says its value asks for an action,
 * most urgent first. Numbers that want doing beat numbers to look at.
 */
export const AttentionFeed: React.FC<{ items: AttentionItem[]; loading?: boolean; onOpen?: (href: string) => void; title?: string }> = ({
    items, loading, onOpen, title = 'Needs attention',
}) => {
    const navigate = useNavigate();
    if (loading && !items.length) return null;
    const go = (href?: string) => { if (!href) return; if (onOpen) onOpen(href); else navigate(href); };
    return (
        <section className="attn" aria-label={title}>
            <div className="attn__title">
                {title}
                {items.length > 0 && <span className="attn__count">{items.length}</span>}
            </div>
            {items.length === 0 ? (
                <div className="attn__clear"><Icon name="check_circle" size={20} fill={1} /> Nothing needs you right now.</div>
            ) : (
                <ul className="attn__list">
                    {items.map(a => (
                        <li key={a.key}>
                            <button type="button" className="attn__item" onClick={() => go(a.href)}>
                                <span className={`attn__dot attn__dot--${a.severity}`} aria-hidden="true" />
                                <span className="attn__msg">{a.message}</span>
                                <Icon name="chevron_right" size={18} className="attn__go" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
};

export default MetricStrip;
