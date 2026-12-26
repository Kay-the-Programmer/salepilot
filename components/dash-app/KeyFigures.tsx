import React from 'react';
import { useNavigate } from 'react-router-dom';
import { StoreSettings } from '../../types';
import type { MetricsResponse, MetricValue } from '../../services/metrics';
import { StatCard, StatGrid } from '../ui/StatCard';
import { comparedWith, DashboardOverview, signedMoney } from './dashboardModel';

interface KeyFiguresProps {
    metrics: MetricsResponse | null;
    loading: boolean;
    /** What this device worked out itself, for when the server cannot be reached. */
    overview: DashboardOverview;
    storeSettings?: StoreSettings | null;
    /** Show how the profit was reached. */
    onExplainProfit: () => void;
}

/**
 * The four figures that say how the shop is doing: what it sold, what it kept,
 * what it spent and what it is still owed. All from GET /metrics; nothing is
 * added up here. Everything else is one press away, under Additional insights.
 */
export const KeyFigures: React.FC<KeyFiguresProps> = ({ metrics, loading, overview, storeSettings, onExplainProfit }) => {
    const navigate = useNavigate();
    const m = metrics?.metrics;

    if (!m?.revenue) {
        if (loading) {
            return <div className="mstrip mstrip--4 dash-key" aria-busy="true">{[0, 1, 2, 3].map(i => <div key={i} className="mstrip__skel" />)}</div>;
        }
        return (
            <>
                <StatGrid cols={2} className="dash-key" label="Key figures">
                    <StatCard icon="payments" label="Net sales" value={signedMoney(overview.revenue, storeSettings)} note="From this device" />
                    <StatCard icon="receipt_long" label="Sales made" value={overview.orders.toLocaleString()} note="From this device" />
                </StatGrid>
                <p className="dash-key__offline">Profit, expenses and what customers owe show when you are back online.</p>
            </>
        );
    }

    const than = comparedWith(metrics!.period.preset);
    const compared = (x: MetricValue) => (x.deltaPct != null ? `vs ${than}` : x.note);
    const go = (x: MetricValue) => (x.href ? () => navigate(x.href!) : undefined);

    const profit = m.net_profit;
    const loss = !!profit && profit.value < 0;
    // A percentage between a profit and a loss says nothing, so those are put in words.
    const swung = !!profit && profit.prev != null && (loss || profit.prev < 0);
    const before = profit?.prev ? `was ${signedMoney(profit.prev, storeSettings)}` : '';

    return (
        <StatGrid cols={4} className="dash-key" label="Key figures">
            <StatCard icon="payments" label={m.revenue.label} value={signedMoney(m.revenue.value, storeSettings)}
                delta={m.revenue.deltaPct} upIsGood note={compared(m.revenue)} onClick={go(m.revenue)} hint="Open the sales behind this" />
            {profit && (
                <StatCard icon={loss ? 'trending_down' : 'trending_up'} label={profit.label} value={signedMoney(profit.value, storeSettings)}
                    tone={loss ? 'danger' : profit.value > 0 ? 'good' : 'neutral'}
                    delta={swung ? null : profit.deltaPct} upIsGood
                    note={loss ? `Loss recorded${before ? ` · ${before}` : ''}` : swung && before ? `${before}, ${than}` : compared(profit)}
                    onClick={onExplainProfit} hint="Show how this was worked out" />
            )}
            {m.expenses && (
                <StatCard icon="account_balance_wallet" label={m.expenses.label} value={signedMoney(m.expenses.value, storeSettings)}
                    delta={m.expenses.deltaPct} upIsGood={false} note={compared(m.expenses)} onClick={go(m.expenses)} hint="Open your expenses" />
            )}
            {/* What is owed today, whatever the period. */}
            {m.receivables
                ? <StatCard icon="group" label="Outstanding" value={signedMoney(m.receivables.value, storeSettings)}
                    note={m.receivables.value > 0 ? `${m.receivables.note}, as of now` : 'nobody owes you now'}
                    onClick={go(m.receivables)} hint="See who owes you" />
                : m.orders && <StatCard icon="receipt_long" label="Sales made" value={m.orders.value.toLocaleString()}
                    delta={m.orders.deltaPct} upIsGood note={compared(m.orders)} onClick={go(m.orders)} hint="Open the sales behind this" />}
        </StatGrid>
    );
};

export default KeyFigures;
