/**
 * Client for `GET /metrics` — the ONE place every summary number comes from.
 *
 * The server (s-back services/metrics.service.ts) defines each figure, applies
 * role / plan / app-switch gating, and resolves the period in the shop's
 * timezone and trading day. This file only fetches and formats: no screen
 * computes its own revenue, low-stock count or margin any more, which is what
 * let 13 surfaces drift apart (DASHBOARD_METRICS_AUDIT.md).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { StoreSettings } from '../types';
import { formatCurrency } from '../utils/currency';
import { PAST_COSTS_FIXED_EVENT } from '../utils/storeEvents';

export type MetricScope = 'home' | 'sales' | 'inventory' | 'procure' | 'crm' | 'lodge' | 'bar' | 'books';
export type MetricPeriod = 'today' | 'week' | 'month' | 'last_month' | 'quarter' | 'year' | 'all';

export interface AttentionItem {
    key: string;
    severity: 'info' | 'warn' | 'danger';
    message: string;
    href?: string;
}

export interface MetricValue {
    key: string;
    label: string;
    format: 'money' | 'count' | 'pct' | 'number';
    value: number;
    prev?: number | null;
    deltaPct?: number | null;
    upIsGood?: boolean;
    note?: string;
    tone: 'neutral' | 'good' | 'warn' | 'danger';
    href?: string;
    series?: { label: string; value: number }[];
    items?: { id: string; name: string; value: number; units?: number; note?: string; href?: string }[];
    attention?: AttentionItem | null;
}

export interface MetricsPeriodInfo {
    preset: MetricPeriod | 'custom';
    label: string;
    start: string;
    end: string;
    prevStart: string;
    prevEnd: string;
    comparable: boolean;
    startDay: string;
    endDay: string;
}

export interface MetricsResponse {
    period: MetricsPeriodInfo;
    metrics: Record<string, MetricValue>;
    attention: AttentionItem[];
    withheld: { key: string; reason: string }[];
    apps: { lodge: boolean; hospitality: boolean; books: boolean };
}

export interface MetricsQuery {
    scope?: MetricScope;
    keys?: string[];
    period?: MetricPeriod;
    /** A custom range, as inclusive local days (YYYY-MM-DD). */
    startDate?: string;
    endDate?: string;
    attention?: boolean;
}

export const metricsUrl = (q: MetricsQuery): string => {
    const p = new URLSearchParams();
    if (q.keys?.length) p.set('keys', q.keys.join(','));
    else if (q.scope) p.set('scope', q.scope);
    if (q.startDate && q.endDate) { p.set('startDate', q.startDate); p.set('endDate', q.endDate); }
    else if (q.period) p.set('period', q.period);
    if (q.attention) p.set('attention', '1');
    return `/metrics?${p.toString()}`;
};

export const fetchMetrics = (q: MetricsQuery) => api.get<MetricsResponse>(metricsUrl(q), { useCache: false });

/** Format a metric's value the way every screen should show it. */
export const formatMetric = (m: Pick<MetricValue, 'format' | 'value'>, settings?: StoreSettings | null): string => {
    switch (m.format) {
        case 'money': return formatCurrency(m.value, settings);
        case 'pct': return `${(Math.round(m.value * 10) / 10).toLocaleString()}%`;
        default: return Math.round(m.value * 100) / 100 === Math.round(m.value)
            ? Math.round(m.value).toLocaleString()
            : (Math.round(m.value * 100) / 100).toLocaleString();
    }
};

/**
 * Live metrics for a scope or key list. Refreshes every `refreshMs` while the
 * tab is visible (operational numbers like "QR orders waiting" go stale fast)
 * and when the tab comes back into view.
 */
export const useMetrics = (q: MetricsQuery | null, refreshMs = 60_000) => {
    const [data, setData] = useState<MetricsResponse | null>(null);
    const [loading, setLoading] = useState(!!q);
    const [error, setError] = useState<string | null>(null);
    const url = q ? metricsUrl(q) : null;
    const seq = useRef(0);

    const load = useCallback(async () => {
        if (!url) return;
        const mine = ++seq.current;
        try {
            const res = await api.get<MetricsResponse>(url, { useCache: false });
            if (mine === seq.current) { setData(res); setError(null); }
        } catch (e: any) {
            if (mine === seq.current) setError(e?.message || 'Could not load your figures.');
        } finally {
            if (mine === seq.current) setLoading(false);
        }
    }, [url]);

    useEffect(() => {
        if (!url) { setData(null); setLoading(false); return; }
        setLoading(true);
        load();
        const tick = () => { if (document.visibilityState === 'visible') load(); };
        const timer = refreshMs > 0 ? window.setInterval(tick, refreshMs) : undefined;
        document.addEventListener('visibilitychange', tick);
        window.addEventListener(PAST_COSTS_FIXED_EVENT, tick);
        return () => {
            if (timer) window.clearInterval(timer);
            document.removeEventListener('visibilitychange', tick);
            window.removeEventListener(PAST_COSTS_FIXED_EVENT, tick);
        };
    }, [url, load, refreshMs]);

    return { data, loading, error, reload: load };
};
