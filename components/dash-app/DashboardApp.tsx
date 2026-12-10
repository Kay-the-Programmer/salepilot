import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, Sale, Customer, StoreSettings, User } from '../../types';
import { api } from '../../services/api';
import { DashboardShell, DashSection } from './DashboardShell';
import BizOverview from './BizOverview';
import BizSales from './BizSales';
import BizProducts from './BizProducts';
import SetupChecklist from './SetupChecklist';
import { buildDashboard, DashRange, DashServerTotals, rangeDatePair } from './dashboardModel';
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

    // Period totals come from the server's aggregate report, which sees every
    // sale. The locally derived figures below are computed from GET /sales,
    // which the backend caps at the newest 1000 rows — so on a busy store
    // "This Year" was quietly under-reported with no warning. The local numbers
    // stay as the offline / no-permission fallback.
    const [serverTotals, setServerTotals] = useState<DashServerTotals | null>(null);
    useEffect(() => {
        // A scorecard role has no business calling /reports/dashboard: it answers
        // 403 for them, and RoleScorecard fetches its own figures.
        if (showScorecard) return;
        let cancelled = false;
        const { current, prior, comparable } = rangeDatePair(range, now);
        const fetchWindow = async (w: { startDate: string; endDate: string }) => {
            const res = await api.get<any>(`/reports/dashboard?startDate=${encodeURIComponent(w.startDate)}&endDate=${encodeURIComponent(w.endDate)}`);
            return {
                revenue: Number(res?.sales?.totalRevenue) || 0,
                orders: Number(res?.sales?.totalTransactions) || 0,
            };
        };
        (async () => {
            try {
                const [cur, prev] = await Promise.all([
                    fetchWindow(current),
                    comparable ? fetchWindow(prior) : Promise.resolve({ revenue: 0, orders: 0 }),
                ]);
                if (!cancelled) setServerTotals({ revenue: cur.revenue, orders: cur.orders, prevRevenue: prev.revenue, prevOrders: prev.orders });
            } catch {
                // Offline, or a role without report permission — fall back to the
                // client-side figures rather than showing nothing.
                if (!cancelled) setServerTotals(null);
            }
        })();
        return () => { cancelled = true; };
    }, [range, now, showScorecard]);

    const overview = useMemo(
        () => buildDashboard(sales, products, customers, storeSettings, range, now, serverTotals),
        [sales, products, customers, storeSettings, range, now, serverTotals],
    );

    let content: React.ReactNode;
    if (showScorecard) {
        // Their own figures, from the server, for whichever cards the owner has
        // switched on. Nothing below this branch is reachable for them.
        content = (
            <RoleScorecard
                user={user}
                storeSettings={storeSettings}
                range={range}
                onRange={setRange}
                onNewSale={onNewSale}
                onInventory={onInventory}
            />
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
