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
import { api, shopWriteCount } from './api';
import { viewer } from './viewer';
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
 * The last answer to each question, kept while the app is open. Working out the
 * figures is the heaviest reading the server does, so going back to a screen
 * just left, or flicking between tabs, uses the answer already here. Memory
 * only, and only for the person and shop it was worked out for.
 */
const answers = new Map<string, { data: MetricsResponse; at: number; writes: number }>();
const asking = new Map<string, Promise<MetricsResponse>>();
/** Young enough to stand without asking again, unless something was saved since. */
const FRESH_MS = 30_000;
/** Young enough to show while the new figures are worked out. */
const SHOW_MS = 5 * 60_000;

const answerKey = (url: string) => { const v = viewer(); return `${v.id}@${v.storeId}${url}`; };
const lastAnswer = (url: string) => {
    const a = answers.get(answerKey(url));
    if (!a) return undefined;
    const age = Date.now() - a.at;
    if (age > SHOW_MS) return undefined;
    return { data: a.data, fresh: age < FRESH_MS && a.writes === shopWriteCount() };
};

/** Two parts of a screen asking the same thing at once share one request. */
export const askMetrics = (url: string): Promise<MetricsResponse> => {
    const key = answerKey(url);
    const writes = shopWriteCount();
    const askKey = `${writes}|${key}`;
    let going = asking.get(askKey);
    if (!going) {
        going = api.get<MetricsResponse>(url, { useCache: false })
            .then(data => {
                if (answers.size > 40) answers.clear();
                answers.set(key, { data, at: Date.now(), writes });
                return data;
            })
            .finally(() => { asking.delete(askKey); });
        asking.set(askKey, going);
    }
    return going;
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
            const res = await askMetrics(url);
            if (mine === seq.current) { setData(res); setError(null); }
        } catch (e: any) {
            if (mine === seq.current) setError(e?.message || 'Could not load your figures.');
        } finally {
            if (mine === seq.current) setLoading(false);
        }
    }, [url]);

    useEffect(() => {
        if (!url) { setData(null); setLoading(false); return; }
        const known = lastAnswer(url);
        if (known) { seq.current++; setData(known.data); setError(null); }
        setLoading(!known);
        if (!known?.fresh) load();
        const tick = () => { if (document.visibilityState === 'visible') load(); };
        const onReturn = () => { if (!lastAnswer(url)?.fresh) tick(); };
        const timer = refreshMs > 0 ? window.setInterval(tick, refreshMs) : undefined;
        document.addEventListener('visibilitychange', onReturn);
        window.addEventListener(PAST_COSTS_FIXED_EVENT, tick);
        return () => {
            if (timer) window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onReturn);
            window.removeEventListener(PAST_COSTS_FIXED_EVENT, tick);
        };
    }, [url, load, refreshMs]);

    return { data, loading, error, reload: load };
};
