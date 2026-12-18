import React from 'react';
import { useNavigate } from 'react-router-dom';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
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

const DeltaPill: React.FC<{ m: MetricValue }> = ({ m }) => {
    if (m.deltaPct == null) return null;
    const flat = Math.abs(m.deltaPct) < 0.5;
    const good = m.upIsGood === false ? m.deltaPct < 0 : m.deltaPct > 0;
    const cls = flat ? 'flat' : good ? 'good' : 'bad';
    const sign = m.deltaPct > 0 ? '+' : m.deltaPct < 0 ? '−' : '';
    const unit = m.format === 'pct' ? ' pts' : '%';
    const mag = Math.abs(m.deltaPct);
    return (
        <span className={`mstrip__delta mstrip__delta--${cls}`} title="Compared with the same part of the previous period">
            {sign}{mag < 10 ? mag.toFixed(1) : Math.round(mag)}{unit}
        </span>
    );
};

export const MetricTile: React.FC<{ m: MetricValue; storeSettings?: StoreSettings | null; onOpen?: (m: MetricValue) => void }> = ({ m, storeSettings, onOpen }) => {
    const body = (
        <>
            <span className="mstrip__label">{m.label}</span>
            <span className="mstrip__row">
                <span className="mstrip__value">{formatMetric(m, storeSettings)}</span>
                <DeltaPill m={m} />
            </span>
            {m.note && <span className="mstrip__note" title={m.note}>{m.note}</span>}
        </>
    );
    const cls = `mstrip__tile mstrip__tile--${m.tone}`;
    return m.href && onOpen
        ? <button type="button" className={cls} onClick={() => onOpen(m)} aria-label={`${m.label}: ${formatMetric(m, storeSettings)}. Open the list.`}>{body}</button>
        : <div className={cls}>{body}</div>;
};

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
