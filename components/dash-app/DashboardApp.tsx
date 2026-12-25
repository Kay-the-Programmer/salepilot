import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, Sale, Customer, StoreSettings, User } from '../../types';
import { DashboardShell, DashSection } from './DashboardShell';
import BizOverview from './BizOverview';
import BizSales from './BizSales';
import BizProducts from './BizProducts';
import SetupChecklist from './SetupChecklist';
import { ActivityRow, activityRows, buildDashboard, DashRange, applyServerMetrics, metricsQueryFor, rangeDates } from './dashboardModel';
import { api } from '../../services/api';
import type { HistoryPage } from '../sales/salesHistoryModel';
import { useMetrics } from '../../services/metrics';
import { AttentionFeed } from '../ui/MetricStrip';
import RoleScorecard from './RoleScorecard';
import { canReadDashboard } from '../../utils/rbac';
import '../crm/crm.css';
import './dash.css';

interface DashboardAppProps {
    section: DashSection;
    user: User;
    sales: Sale[];
    products: Product[];
    customers: Customer[];
    storeSettings: StoreSettings | null;
    onNavigate: (section: DashSection) => void;
    onSalesHistory: () => void;
    onExit: () => void;
    onLogout: () => void;
    onNewSale: () => void;
    onInventory: () => void;
    onOrders: () => void;
}

/**
 * Standalone Business Dashboard. A modern reskin of the /reports overview that
 * opens from the app switcher as its own focused app — every figure is derived live
 * from the sales / products / customers the host already loaded.
 */
export const DashboardApp: React.FC<DashboardAppProps> = ({
    section, user, sales, products, customers, storeSettings,
    onNavigate, onSalesHistory, onExit, onLogout,
    onNewSale, onInventory, onOrders,
}) => {
    const navigate = useNavigate();
    const [range, setRange] = useState<DashRange>({ kind: 'preset', preset: 'week' });

    /**
     * A role without `reports:dashboard` gets its own scorecard, NOT a thinner
     * version of this one.
     *
     * This decides the whole branch, and it ignores `section` on purpose. The
     * section comes straight off the URL in Dashboard.tsx with no capability
     * check of its own, so the moment `staff` could open /dash at all, typing
     * /dash/sales would otherwise have rendered BizSales — and BizSales mounts
     * ProductSalesReport, which is per-product cost, profit and margin. There
     * must be no URL that reaches it, which is why the test for this branch is
     * on the role and not on the path.
     */
    const showScorecard = !canReadDashboard(user?.role);

    // The period's "now" is PINNED, not read at render time. Open-ended presets
    // ("This Week" runs to the current instant) otherwise resolved to a slightly
    // different end on every render, so each render produced a new request URL
    // and the report table refetched in a loop. It is re-pinned when the period
    // changes, which is the only time the window is meant to move.
    const [now, setNow] = useState(() => Date.now());
    const firstRange = useRef(true);
    useEffect(() => {
        // The initial range is already pinned by useState — re-pinning it here
        // would fetch every window twice on mount.
        if (firstRange.current) { firstRange.current = false; return; }
        setNow(Date.now());
    }, [range]);

    // Every figure on the home screen comes from GET /metrics — the one
    // definition shared with Reports, the app strips and the Android and
    // Windows apps. The server resolves the period in the shop's timezone and
    // trading day and decides what this role may see. The client-derived
    // overview is kept for the recent-activity rows and as the offline
    // fallback. The attention feed rides on the same request.
    const metricsQuery = useMemo(
        () => ({ scope: 'home' as const, attention: true, ...metricsQueryFor(range) }),
        [range],
    );
    const { data: metrics, loading: metricsLoading } = useMetrics(metricsQuery);

    // The newest sales AND refunds, each on its own day. `sales` changes when
    // something is sold or refunded, which is when the list is out of date.
    const [recent, setRecent] = useState<ActivityRow[] | null>(null);
    useEffect(() => {
        if (showScorecard) return;
        let live = true;
        const { startDate, endDate } = rangeDates(range, now);
        const q = new URLSearchParams({ startDate, endDate, limit: '12' });
        api.get<HistoryPage>(`/sales/activity?${q.toString()}`)
            .then(res => { if (live) setRecent(activityRows(res?.items || [])); })
            .catch(() => { if (live) setRecent(null); }); // this device's own list
        return () => { live = false; };
    }, [range, now, sales, showScorecard]);

    const overview = useMemo(() => {
        const o = applyServerMetrics(buildDashboard(sales, products, customers, storeSettings, range, now), showScorecard ? null : metrics);
        return recent ? { ...o, activity: recent } : o;
    }, [sales, products, customers, storeSettings, range, now, metrics, showScorecard, recent]);

    // What needs doing, for anyone: a cashier sees the QR order waiting and
    // the guest arriving, an owner also sees overdue bills and the books.
    const attention = (
        <AttentionFeed items={metrics?.attention || []} loading={metricsLoading} />
    );

    let content: React.ReactNode;
    if (showScorecard) {
        // Their own figures, from the server, for whichever cards the owner has
        // switched on. Nothing below this branch is reachable for them.
        content = (
            <>
            <div className="mstrip-wrap">{attention}</div>
            <RoleScorecard
                user={user}
                storeSettings={storeSettings}
                range={range}
                onRange={setRange}
                onNewSale={onNewSale}
                onInventory={onInventory}
            />
            </>
        );
    } else if (section === 'sales') {
        content = (
            <BizSales
                overview={overview}
                storeSettings={storeSettings}
                range={range}
                onRange={setRange}
                now={now}
                onSalesHistory={onSalesHistory}
                preparedBy={user?.name}
                metrics={metrics}
            />
        );
    } else if (section === 'products') {
        content = (
            <BizProducts
                overview={overview}
                storeSettings={storeSettings}
                range={range}
                onRange={setRange}
                onInventory={onInventory}
                onStockList={(f) => navigate(`/inv/items?filter=${f}`)}
            />
        );
    } else {
        content = (
            <BizOverview
                overview={overview}
                storeSettings={storeSettings}
                user={user}
                range={range}
                onRange={setRange}
                onViewSales={() => onNavigate('sales')}
                onViewProducts={() => onNavigate('products')}
                onNewSale={onNewSale}
                onInventory={onInventory}
                onOrders={onOrders}
                firstRun={sales.length === 0}
                attention={attention}
                metrics={metrics}
                metricsLoading={metricsLoading}
            >
                {/* A new shop's first screen should say what to do, not report
                    zeros at them. Hides itself once the shop is set up. */}
                <SetupChecklist
                    products={products}
                    sales={sales}
                    storeSettings={storeSettings}
                    onAddProduct={onInventory}
                    onSell={onNewSale}
                    onSettings={() => navigate('/config')}
                />
            </BizOverview>
        );
    }

    return (
        <DashboardShell
            active={showScorecard ? 'overview' : section}
            user={user}
            onNavigate={onNavigate}
            onExit={onExit}
            onLogout={onLogout}
        >
            {content}
        </DashboardShell>
    );
};

export default DashboardApp;
