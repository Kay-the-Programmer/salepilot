import React from 'react';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { formatMoney, timeAgo } from '../crm/crmModel';
import { DashboardOverview, DashRange, rangeDates, rangeDaysOf, signedPct, windowFor } from './dashboardModel';
import { TrendChart } from './DashBits';
import { StatCard, StatGrid } from '../ui/StatCard';
import { MetricTile } from '../ui/MetricStrip';
import { useNavigate } from 'react-router-dom';
import PeriodPicker from './PeriodPicker';
import type { MetricsResponse } from '../../services/metrics';
import { ProductSalesReport } from '../reports/sales/ProductSalesReport';
import ByCashierPanel from './ByCashierPanel';

interface BizSalesProps {
    overview: DashboardOverview;
    storeSettings?: StoreSettings | null;
    range: DashRange;
    onRange: (r: DashRange) => void;
    /** The pinned instant the period resolves against — see DashboardApp. */
    now: number;
    /** Open the canonical sales history (POS app) for the full transaction list. */
    onSalesHistory: () => void;
    /** Signed-in user, printed on exports as who ran the report. */
    preparedBy?: string;
    /** The figures, and the period GET /metrics resolved (shop timezone + trading day). When
     *  present the table and cashier panel use it, so they cover exactly the
     *  days the cards above were counted over. */
    metrics?: MetricsResponse | null;
}

const STATUS_LABEL: Record<string, string> = { paid: 'Paid', unpaid: 'Unpaid', partially_paid: 'Part-paid' };

export const BizSales: React.FC<BizSalesProps> = ({ overview, storeSettings, range, onRange, now, onSalesHistory, preparedBy, metrics }) => {
    const navigate = useNavigate();
    const m = metrics?.metrics;
    const serverPeriod = metrics?.period;
    // The table below is filtered by the SAME window the cards above are — one
    // conversion, from the one window definition, so the two can't drift apart.
    const local = rangeDates(range, now);
    const w = windowFor(range, now);
    const localDays = rangeDaysOf(w.start, w.end);
    const startDate = serverPeriod?.start ?? local.startDate;
    const endDate = serverPeriod?.end ?? local.endDate;
    const startDay = serverPeriod?.startDay ?? localDays.startDay;
    const endDay = serverPeriod?.endDay ?? localDays.endDay;

    return (
    <main className="crm-main crm-section-fade dash-sales">
        <div className="crm-pagehead dash-sales__head">
            <div>
                <h2 className="crm-pagehead__title">Sales Performance</h2>
                <p className="crm-pagehead__sub">Net sales, refunds and what sold.</p>
            </div>
            <PeriodPicker range={range} onRange={onRange} />
        </div>

        <StatGrid cols={4} label="Sales figures">
            <StatCard icon="payments" label="Net sales" value={formatMoney(overview.revenue, storeSettings)} delta={signedPct(overview.revenueDelta)} note={m?.revenue?.note} />
            <StatCard icon="receipt_long" label="Sales made" value={overview.orders.toLocaleString()} delta={signedPct(overview.ordersDelta)}
                note={m?.sales_made && `worth ${formatMoney(m.sales_made.value, storeSettings)}`} />
            {m?.refunds && <MetricTile m={m.refunds} storeSettings={storeSettings} onOpen={x => navigate(x.href!)} />}
            <StatCard icon="analytics" label="Average sale" value={formatMoney(overview.aov, storeSettings)} delta={signedPct(overview.aovDelta)} note="after discounts and refunds" />
        </StatGrid>

        <section className="dash-card dash-card--chart" style={{ marginBottom: 16 }}>
            <div className="dash-card__head">
                <div>
                    <h3 className="dash-card__title">Sales Trend</h3>
                    <p className="dash-card__sub">Net sales across {overview.rangeLabel.toLowerCase()}</p>
                </div>
            </div>
            <TrendChart points={overview.trend} storeSettings={storeSettings} height={260} name={`Net sales, ${overview.rangeLabel.toLowerCase()}`} />
        </section>

        {/* Who rang it up. Hides itself in a one-person shop, where a table of
            one row says nothing the cards above have not already said. */}
        <ByCashierPanel
            storeSettings={storeSettings}
            startDate={startDate}
            endDate={endDate}
            rangeLabel={overview.rangeLabel}
        />

        {/* What actually sold in this period, with PDF/CSV export. Same
            component the Reports app uses, so the two can never disagree. */}
        {storeSettings && (
            <section style={{ marginBottom: 16 }}>
                <ProductSalesReport storeSettings={storeSettings} startDate={startDate} endDate={endDate} startDay={startDay} endDay={endDay} preparedBy={preparedBy} />
            </section>
        )}

        <section className="crm-panel">
            <div className="crm-panel__head">
                <div>
                    <h3 className="crm-panel__title">Recent Transactions</h3>
                    <p className="crm-panel__sub">Newest sales and refunds in {overview.rangeLabel.toLowerCase()}, POS and online</p>
                </div>
                <button className="crm-link" type="button" onClick={onSalesHistory}>View all</button>
            </div>
            {overview.activity.length === 0 ? (
                <div className="crm-empty" style={{ padding: '48px 16px' }}>
                    <Icon name="receipt_long" size={36} />
                    <p className="crm-empty__text">No transactions yet. Completed sales will appear here.</p>
                </div>
            ) : (
                <div className="crm-activity">
                    {overview.activity.map(a => (
                        <div key={a.id} className="crm-activity__row" style={{ cursor: 'default' }}>
                            <span className="dash-product__art" style={{ width: 44, height: 44 }}>
                                <Icon name={a.kind === 'refund' ? 'undo' : a.channel === 'online' ? 'language' : 'storefront'} size={20} />
                            </span>
                            <div className="crm-activity__body">
                                <p className="crm-activity__name">{a.customer}</p>
                                <p className="crm-activity__meta">{a.itemCount} item{a.itemCount === 1 ? '' : 's'} · {timeAgo(a.ts)}</p>
                            </div>
                            <div className="crm-activity__right">
                                <p className={`crm-activity__amount${a.total < 0 ? '' : ' crm-activity__amount--pos'}`}>{a.total < 0 ? `−${formatMoney(-a.total, storeSettings)}` : formatMoney(a.total, storeSettings)}</p>
                                <span className={`crm-pill-status ${a.kind !== 'refund' && a.status === 'paid' ? 'crm-pill-status--ok' : 'crm-pill-status--due'}`} style={{ marginTop: 4 }}>
                                    {a.kind === 'refund' ? 'Refund' : STATUS_LABEL[a.status] || a.status}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </section>
    </main>
    );
};

export default BizSales;
