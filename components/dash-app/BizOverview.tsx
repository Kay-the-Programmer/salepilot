import React, { useState } from 'react';
import { StoreSettings, User } from '../../types';
import { Icon } from '../crm/CrmBits';
import { DashboardOverview, DashRange, signedMoney, whenLabel } from './dashboardModel';
import { TrendChart } from './DashBits';
import KeyFigures from './KeyFigures';
import BusinessHealth from './BusinessHealth';
import MoreInsights from './MoreInsights';
import PeriodPicker from './PeriodPicker';
import TodayChecks from './TodayChecks';
import type { MetricsResponse } from '../../services/metrics';
import { hasModule, MODULES } from '../../utils/entitlements';

interface BizOverviewProps {
    overview: DashboardOverview;
    storeSettings?: StoreSettings | null;
    user: User;
    range: DashRange;
    onRange: (r: DashRange) => void;
    /** The Sales page: what sold, and who sold it. */
    onViewSales: () => void;
    /** Every sale and refund. */
    onSalesHistory: () => void;
    onNewSale: () => void;
    children?: React.ReactNode;
    /** No sales yet: the trend, activity and stock counts would all read zero,
     *  so they stay hidden until there is something to show. */
    firstRun?: boolean;
    /** The /metrics response every figure here comes from. */
    metrics?: MetricsResponse | null;
    metricsLoading?: boolean;
}

const greeting = () => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning';
    if (h >= 12 && h < 17) return 'Good afternoon';
    return 'Good evening';
};

/** How many transactions the home screen lists; the rest are in Sales History. */
const RECENT = 5;

/**
 * The owner's home screen, in the order the questions are asked: how is the
 * shop doing, how did it get there, what needs me. Anything looked at less
 * often waits, closed, at the end.
 */
export const BizOverview: React.FC<BizOverviewProps> = ({
    overview, storeSettings, user, range, onRange,
    onViewSales, onSalesHistory, onNewSale,
    children, firstRun, metrics = null, metricsLoading,
}) => {
    const firstName = user?.name?.split(' ')[0] || 'there';
    const [view, setView] = useState<'sales' | 'profit'>('sales');
    const [insights, setInsights] = useState<{ open: boolean; focus: string | null }>({ open: false, focus: null });
    const explain = (focus: string) => setInsights({ open: true, focus });

    // Absent offline, and from a server that does not send it yet.
    const profitTrend = metrics?.metrics.profit_trend?.series;
    const profit = view === 'profit' && !!profitTrend;

    return (
        <main className="crm-main crm-section-fade dash-home">
            {children}
            <div className="dash-welcome">
                <div>
                    <h2 className="dash-welcome__title">{greeting()}, {firstName}</h2>
                    <p className="dash-welcome__sub">Here's your business overview.</p>
                </div>
                <div className="dash-welcome__tools">
                    <PeriodPicker range={range} onRange={onRange} />
                    <button type="button" className="dash-action dash-action--primary" onClick={onNewSale}>
                        <Icon name="add_shopping_cart" size={20} /> New sale
                    </button>
                </div>
            </div>

            <KeyFigures metrics={metrics} loading={!!metricsLoading} overview={overview} storeSettings={storeSettings}
                onExplainProfit={() => explain('net_profit')} />

            {!firstRun && (
                <div className="dash-lower">
                    <section className="dash-card" aria-labelledby="dash-perf">
                        <div className="dash-card__head">
                            <h3 className="dash-card__title" id="dash-perf">Sales performance</h3>
                            {profitTrend && (
                                <div className="dash-segment" role="group" aria-label="What the chart shows">
                                    {(['sales', 'profit'] as const).map(v => (
                                        <button key={v} type="button" className={`dash-segment__btn${view === v ? ' is-active' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>
                                            {v === 'sales' ? 'Sales' : 'Profit'}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <TrendChart points={profit ? profitTrend! : overview.trend} storeSettings={storeSettings} height={270}
                            name={`${profit ? 'Net profit' : 'Net sales'}, ${overview.rangeLabel.toLowerCase()}`} />
                        <button type="button" className="dash-link dash-link--end" onClick={onViewSales}>View all <Icon name="arrow_forward" size={16} /></button>
                    </section>

                    <section className="dash-card dash-activity" aria-labelledby="dash-recent">
                        <div className="dash-activity__head">
                            <h3 className="dash-card__title" id="dash-recent">Recent transactions</h3>
                            <button type="button" className="dash-link" onClick={onSalesHistory}>View all <Icon name="arrow_forward" size={16} /></button>
                        </div>
                        {overview.activity.length === 0 ? (
                            <div className="dash-empty">
                                <Icon name="receipt_long" size={32} />
                                <p>No sales in this period. Completed sales appear here.</p>
                            </div>
                        ) : (
                            <ul className="dash-activity__list">
                                {overview.activity.slice(0, RECENT).map(row => {
                                    const refund = row.kind === 'refund';
                                    const unpaid = !refund && row.status !== 'paid';
                                    return (
                                        <li className="dash-activity__row" key={row.id}>
                                            <div className="dash-activity__main">
                                                <p className="dash-activity__name">{row.customer}</p>
                                                <p className="dash-activity__meta">
                                                    {[
                                                        whenLabel(row.ts),
                                                        row.itemCount > 0 && `${row.itemCount.toLocaleString()} ${row.itemCount === 1 ? 'item' : 'items'}`,
                                                        refund ? 'Refund' : row.channel === 'online' && 'Online',
                                                    ].filter(Boolean).join(' · ')}
                                                    {unpaid && <span className="dash-activity__due"> · {row.status === 'unpaid' ? 'Unpaid' : 'Part-paid'}</span>}
                                                </p>
                                            </div>
                                            <span className={`dash-activity__amount${row.total < 0 ? ' dash-activity__amount--out' : ''}`}>{signedMoney(row.total, storeSettings)}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                </div>
            )}

            {!firstRun && !(metricsLoading && !metrics) && (
                <BusinessHealth metrics={metrics} overview={overview} storeSettings={storeSettings} onShowDiscrepancies={() => explain('discrepancies')} />
            )}

            {!firstRun && metrics?.metrics.revenue && (
                <MoreInsights metrics={metrics} range={range} storeSettings={storeSettings} open={insights.open} focus={insights.focus}
                    onToggle={() => setInsights(s => ({ open: !s.open, focus: null }))}>
                    {(user?.role === 'superadmin' || hasModule(storeSettings, MODULES.AI_ASSISTANT)) && <TodayChecks />}
                </MoreInsights>
            )}
        </main>
    );
};

export default BizOverview;
