import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StoreSettings } from '../../types';
import { formatMetric, MetricsResponse, MetricValue } from '../../services/metrics';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Icon } from '../crm/CrmBits';
import { formatMoney } from '../crm/crmModel';
import { StatCard, StatGrid } from '../ui/StatCard';
import { DashboardOverview } from './dashboardModel';

interface BusinessFiguresProps {
    metrics: MetricsResponse | null;
    loading: boolean;
    /** What this device worked out itself, for when the server cannot be reached. */
    overview: DashboardOverview;
    storeSettings?: StoreSettings | null;
    /** Sits under the cards, beside the sum when the screen is wide. */
    children?: React.ReactNode;
}

/** The lines that are answers, not steps. */
const TOTALS = new Set(['revenue', 'net_profit']);

/**
 * The owner's figures: two headlines, four small cards, and the sum behind
 * them. Everything comes from GET /metrics; nothing is added up here, so the
 * breakdown cannot disagree with the cards.
 *
 * Pressing a card points at its line in the breakdown. Pressing a line opens
 * the records it was counted from.
 */
export const BusinessFigures: React.FC<BusinessFiguresProps> = ({ metrics, loading, overview, storeSettings, children }) => {
    const navigate = useNavigate();
    // Beside the figures there is room for the sum; on a phone it would push
    // the rest of the page away, so it waits behind a button.
    const roomy = useMediaQuery('(min-width: 768px)');
    const beside = useMediaQuery('(min-width: 1280px)');
    const [opened, setOpened] = useState(false);
    const [focus, setFocus] = useState<string | null>(null);
    const sumRef = useRef<HTMLElement>(null);
    const open = roomy || opened;

    const m = metrics?.metrics;
    const lines = m?.breakdown?.items;

    if (!m || !lines) {
        if (loading) {
            return (
                <div aria-busy="true">
                    <div className="mstrip mstrip--2">{[0, 1].map(i => <div key={i} className="mstrip__skel mstrip__skel--big" />)}</div>
                    <div className="mstrip mstrip--4">{[0, 1, 2, 3].map(i => <div key={i} className="mstrip__skel" />)}</div>
                    {children}
                </div>
            );
        }
        return (
            <>
                <StatGrid cols={2} label="Key figures">
                    <StatCard big icon="payments" label="Net sales" value={formatMoney(overview.revenue, storeSettings)} note="From this device" />
                    <StatCard big icon="receipt_long" label="Sales made" value={overview.orders.toLocaleString()} note="From this device" />
                </StatGrid>
                <p className="dash-figures__line">Profit, refunds, expenses and discrepancies show when you are back online.</p>
                {children}
            </>
        );
    }

    const money = (v: number) => (v < 0 ? `−${formatMoney(-v, storeSettings)}` : formatMoney(v, storeSettings));
    const point = (id: string) => {
        const again = focus === id;
        setFocus(again ? null : id);
        if (again) return;
        setOpened(true);
        // Once the phone's breakdown is on the page.
        requestAnimationFrame(() => requestAnimationFrame(() =>
            sumRef.current?.querySelector(`[data-line="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })));
    };
    const card = (x: MetricValue | undefined, icon: string, line: string, over: Partial<React.ComponentProps<typeof StatCard>> = {}) => x && (
        <StatCard
            icon={icon} label={x.label} value={x.format === 'money' ? money(x.value) : formatMetric(x, storeSettings)} note={x.note}
            delta={x.deltaPct} upIsGood={x.upIsGood} tone={x.tone} active={focus === line}
            onClick={() => point(line)} hint="Show where this comes from" {...over}
        />
    );
    const odd = m.discrepancies;
    const issues = odd?.items || [];

    const soldCount = m.orders && `${m.orders.value.toLocaleString()} sale${m.orders.value === 1 ? '' : 's'}`;
    const aside = [
        m.receivables && soldCount,
        m.aov && `Average sale ${formatMoney(m.aov.value, storeSettings)}`,
        m.margin_pct && `Gross margin ${formatMetric(m.margin_pct, storeSettings)}`,
        m.new_customers && `${m.new_customers.value.toLocaleString()} new customer${m.new_customers.value === 1 ? '' : 's'}`,
    ].filter(Boolean).join(' · ');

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
        const c = `dash-sum__row${cls}${focus === l.id ? ' is-focus' : ''}`;
        return (
            <li key={l.id} data-line={l.id}>
                {l.href
                    ? <button type="button" className={c} onClick={() => navigate(l.href!)}>{body}</button>
                    : <div className={c}>{body}</div>}
            </li>
        );
    };

    const sum = open && (
        <section className="dash-sum" ref={sumRef} aria-label={m.breakdown.label}>
            <h3 className="dash-card__title">{m.breakdown.label}</h3>
            <ul>{lines.map(l => row(l, money(l.value), TOTALS.has(l.id) ? ' dash-sum__row--total' : ''))}</ul>
            {odd && (
                <div data-line="discrepancies" className={focus === 'discrepancies' ? 'is-focus' : undefined}>
                    <h4 className="dash-sum__sub">Discrepancies <span>not part of the sum above</span></h4>
                    {issues.length === 0
                        ? <p className="dash-sum__clear">All clear. Nothing to check.</p>
                        : <ul>{issues.map(i => row(i, i.units != null ? i.units.toLocaleString() : money(i.value)))}</ul>}
                </div>
            )}
        </section>
    );

    return (
        <div className="dash-figures">
            <div className="dash-figures__cards">
                <StatGrid cols={2} label="Headline figures">
                    {card(m.revenue, 'payments', 'revenue', { big: true })}
                    {card(m.net_profit, 'savings', 'net_profit', { big: true })}
                </StatGrid>
                <StatGrid cols={2} label="Key figures">
                    {/* What is owed today, whatever the period: not a step in the sum, so it opens the list. */}
                    {m.receivables
                        ? card(m.receivables, 'group', 'receivables', {
                            note: m.receivables.value > 0 ? `${m.receivables.note}, as of now` : 'nobody owes you now',
                            onClick: () => navigate(m.receivables!.href!), hint: 'See who owes you',
                        })
                        : card(m.orders, 'receipt_long', 'sales_made', { label: 'Sales made', note: m.sales_made && `worth ${money(m.sales_made.value)}` })}
                    {card(m.refunds, 'undo', 'refunds')}
                    {card(m.expenses, 'account_balance_wallet', 'expenses')}
                    {card(odd, 'rule', 'discrepancies', {
                        value: issues.length ? `${issues.length} to check` : 'All clear',
                        note: issues.length ? issues[0].name : 'nothing to check',
                    })}
                </StatGrid>
                {aside && <p className="dash-figures__line">{aside}</p>}
                {!roomy && (
                    <button type="button" className="dash-figures__toggle" aria-expanded={opened} onClick={() => { setOpened(o => !o); setFocus(null); }}>
                        {opened ? 'Hide how this adds up' : 'See how this adds up'}
                        <Icon name={opened ? 'expand_less' : 'expand_more'} size={20} />
                    </button>
                )}
                {!beside && sum}
                {children}
            </div>
            {beside && sum}
        </div>
    );
};

export default BusinessFigures;
