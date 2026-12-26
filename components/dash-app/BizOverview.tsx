import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { StoreSettings, User } from '../../types';
import { Icon } from '../crm/CrmBits';
import { DashboardOverview, DashRange, signedMoney, whenLabel } from './dashboardModel';
import { TrendChart } from './DashBits';
import KeyFigures from './KeyFigures';
import BusinessHealth from './BusinessHealth';
import MoreInsights from './MoreInsights';
import ByCashierPanel from './ByCashierPanel';
import { ProductSalesReport } from '../reports/sales/ProductSalesReport';
import { downloadSalesReport, ReportPeriod } from '../reports/sales/salesReportPdf';
import { useToast } from '../../contexts/ToastContext';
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
    /** The days the figures cover, for the tables and the PDF report. */
    period: ReportPeriod;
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
    period, onSalesHistory, onNewSale,
    children, firstRun, metrics = null, metricsLoading,
}) => {
    const firstName = user?.name?.split(' ')[0] || 'there';
    const [view, setView] = useState<'sales' | 'profit'>('sales');
    const [insights, setInsights] = useState<{ open: boolean; focus: { line: string } | null }>({ open: false, focus: null });
    // A new object each time, so pressing the same figure again scrolls again.
    const explain = (line: string) => setInsights({ open: true, focus: { line } });

    // `?show=products`: where links to the old Sales and Products pages land.
    // The address is then cleaned, so Back does not open it again.
    const { search } = useLocation();
    const navigate = useNavigate();
    useEffect(() => {
        const params = new URLSearchParams(search);
        const show = params.get('show');
        if (!show) return;
        params.delete('show');
        navigate({ search: params.toString() }, { replace: true });
        explain(show);
    }, [search, navigate]);

    const { showToast } = useToast();
    const [preparing, setPreparing] = useState(false);
    const savePdf = async () => {
        if (preparing || !storeSettings) return;
        setPreparing(true);
        try {
            if (!(await downloadSalesReport(period, storeSettings, user?.name))) showToast('Nothing was sold in this period, so there is no report to make.', 'info');
        } catch (e) {
            console.error('[dash] sales report failed', e);
            showToast('The report could not be made. Check your connection and try again.', 'error');
        } finally {
            setPreparing(false);
        }
    };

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
                    <button type="button" className="dash-action" onClick={savePdf} disabled={preparing || !!metricsLoading || !storeSettings} aria-busy={preparing}
                        title={`Save the sales report for ${overview.rangeLabel.toLowerCase()} as a PDF`}>
                        <Icon name="picture_as_pdf" size={20} /> {preparing ? 'Preparing…' : 'Sales report'}
                    </button>
                    <button type="button" className="dash-action dash-action--primary dash-action--sell" onClick={onNewSale}>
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
                        <button type="button" className="dash-link dash-link--end" onClick={() => explain('products')}>View products sold <Icon name="arrow_forward" size={16} /></button>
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
                    onShowProducts={() => explain('products')}
                    onToggle={() => setInsights(s => ({ open: !s.open, focus: null }))}>
                    {storeSettings && (
                        <div data-line="products" className="dash-more__products">
                            <ProductSalesReport storeSettings={storeSettings} startDate={period.startDate} endDate={period.endDate}
                                startDay={period.startDay} endDay={period.endDay} preparedBy={user?.name} />
                        </div>
                    )}
                    {/* Hides itself in a one-person shop, where it would say nothing new. */}
                    <ByCashierPanel storeSettings={storeSettings} startDate={period.startDate} endDate={period.endDate} rangeLabel={overview.rangeLabel} />
                    {(user?.role === 'superadmin' || hasModule(storeSettings, MODULES.AI_ASSISTANT)) && <TodayChecks />}
                </MoreInsights>
            )}
        </main>
    );
};

export default BizOverview;
