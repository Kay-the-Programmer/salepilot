import React from 'react';
import { StoreSettings, User } from '../../types';
import { Icon } from '../crm/CrmBits';
import { formatMoney, parseApiDate } from '../crm/crmModel';
import { DashboardOverview, DashRange } from './dashboardModel';
import { QuickActions, TrendChart } from './DashBits';
import BusinessFigures from './BusinessFigures';
import PeriodPicker from './PeriodPicker';
import TodayChecks from './TodayChecks';
import MetricStrip from '../ui/MetricStrip';
import type { MetricsResponse } from '../../services/metrics';
import { hasModule, MODULES } from '../../utils/entitlements';

interface BizOverviewProps {
    overview: DashboardOverview;
    storeSettings?: StoreSettings | null;
    user: User;
    range: DashRange;
    onRange: (r: DashRange) => void;
    onViewSales: () => void;
    /** Kept for callers; the stock tiles now open Stock, where you can act. */
    onViewProducts?: () => void;
    onNewSale: () => void;
    onInventory: () => void;
    onOrders: () => void;
    children?: React.ReactNode;
    /** No sales yet: the trend, activity and stock counts would all read zero,
     *  so they stay hidden until there is something to show. */
    firstRun?: boolean;
    /** The "Needs attention" feed. */
    attention?: React.ReactNode;
    /** The /metrics response the figures came from, for the across-apps strip. */
    metrics?: MetricsResponse | null;
    metricsLoading?: boolean;
}

const greeting = () => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning';
    if (h >= 12 && h < 17) return 'Good afternoon';
    return 'Good evening';
};

const fmtTime = (ts: string) => {
    const d = parseApiDate(ts);
    return d ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
};

export const BizOverview: React.FC<BizOverviewProps> = ({
    overview, storeSettings, user, range, onRange,
    onViewSales, onNewSale, onInventory, onOrders,
    children,
    firstRun,
    attention,
    metrics,
    metricsLoading,
}) => {
    const firstName = user?.name?.split(' ')[0] || 'there';

    return (
        <main className="crm-main crm-section-fade dash-home">
            {children}
            {/* Welcome + period picker */}
            <div className="dash-welcome">
                <div>
                    <h2 className="dash-welcome__title">{greeting()}, {firstName}</h2>
                    <p className="dash-welcome__sub">Here's how your shop is doing.</p>
                </div>
                <PeriodPicker range={range} onRange={onRange} />
            </div>

            <BusinessFigures metrics={metrics ?? null} loading={!!metricsLoading} overview={overview} storeSettings={storeSettings}>
                <QuickActions actions={[
                { icon: 'add_shopping_cart', label: 'New Sale', run: onNewSale, primary: true },
                { icon: 'inventory_2', label: 'Inventory', run: onInventory },
                { icon: 'shopping_cart', label: 'Orders', run: onOrders },
                { icon: 'assessment', label: 'Reports', run: onViewSales },
                ]} />
            </BusinessFigures>

            {attention}

            {/* One headline from each app this shop has switched on: the same
                metric keys the apps' own strips use, so they always agree. */}
            {!firstRun && (
                <MetricStrip
                    data={metrics ?? null}
                    keys={['low_stock', 'out_of_stock', 'occupied_tonight', 'open_bills', 'vat_due', 'stock_value']}
                    storeSettings={storeSettings}
                    max={6}
                />
            )}

            {!firstRun && <>
            {/* Lower bento: sales trend + recent activity */}
            <div className="dash-lower">
                <section className="dash-card dash-trend-card">
                    <div className="dash-card__head">
                        <h3 className="dash-card__title">Sales Trend</h3>
                        <span className="dash-trend__hint">{overview.rangeLabel}</span>
                    </div>
                    <TrendChart points={overview.trend} max={overview.trendMax} storeSettings={storeSettings} height={260} />
                </section>

                <section className="dash-card dash-activity">
                    <div className="dash-activity__head">
                        <h3 className="dash-card__title">Recent Activity</h3>
                        <button type="button" className="dash-activity__viewall" onClick={onViewSales}>View All</button>
                    </div>
                    <div className="dash-activity__list">
                        {overview.activity.length === 0 ? (
                            <div className="dash-empty">
                                <Icon name="receipt_long" size={32} />
                                <p>No sales yet — completed transactions appear here.</p>
                            </div>
                        ) : (
                            overview.activity.map(row => {
                                const refund = row.kind === 'refund';
                                const unpaid = !refund && row.status !== 'paid';
                                return (
                                    <div className="dash-activity__row" key={row.id}>
                                        <span className={`dash-activity__icon${unpaid ? ' dash-activity__icon--warn' : ''}`}>
                                            <Icon name={refund ? 'undo' : unpaid ? 'pending_actions' : 'receipt_long'} size={20} />
                                        </span>
                                        <div className="dash-activity__main">
                                            <p className="dash-activity__name">{row.customer}</p>
                                            <p className="dash-activity__meta">
                                                {fmtTime(row.ts)} • {refund ? 'Refund' : row.channel === 'online' ? 'Online' : 'POS'} • {row.itemCount} {row.itemCount === 1 ? 'item' : 'items'}
                                            </p>
                                        </div>
                                        <span className="dash-activity__amount">{row.total < 0 ? `−${formatMoney(-row.total, storeSettings)}` : formatMoney(row.total, storeSettings)}</span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </section>
            </div>
            </>}

            {(user?.role === 'superadmin' || hasModule(storeSettings, MODULES.AI_ASSISTANT)) && <TodayChecks />}
        </main>
    );
};

export default BizOverview;
