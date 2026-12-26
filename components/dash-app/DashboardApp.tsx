import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, Sale, StoreSettings, User } from '../../types';
import { DashboardShell } from './DashboardShell';
import BizOverview from './BizOverview';
import SetupChecklist from './SetupChecklist';
import { ActivityRow, activityRows, buildDashboard, DashRange, applyServerMetrics, metricsQueryFor, rangeDates, rangeDaysOf, windowFor } from './dashboardModel';
import { api } from '../../services/api';
import type { HistoryPage } from '../sales/salesHistoryModel';
import { useMetrics } from '../../services/metrics';
import { AttentionFeed } from '../ui/MetricStrip';
import RoleScorecard from './RoleScorecard';
import { canReadDashboard } from '../../utils/rbac';
import '../crm/crm.css';
import './dash.css';

interface DashboardAppProps {
    user: User;
    sales: Sale[];
    products: Product[];
    storeSettings: StoreSettings | null;
    onHome: () => void;
    onSalesHistory: () => void;
    onExit: () => void;
    onLogout: () => void;
    onNewSale: () => void;
    onInventory: () => void;
}

/**
 * Standalone Business Dashboard. A modern reskin of the /reports overview that
 * opens from the app switcher as its own focused app — every figure is derived live
 * from the sales / products / customers the host already loaded.
 */
export const DashboardApp: React.FC<DashboardAppProps> = ({
    user, sales, products, storeSettings,
    onHome, onSalesHistory, onExit, onLogout,
    onNewSale, onInventory,
}) => {
    const navigate = useNavigate();
    const [range, setRange] = useState<DashRange>({ kind: 'preset', preset: 'week' });

    /**
     * A role without `reports:dashboard` gets its own scorecard, NOT a thinner
     * version of this one.
     *
     * This decides the whole branch, on the role and never on the address: the
     * owner's screen mounts ProductSalesReport, which is per-product cost,
     * profit and margin, and there must be no URL that takes a cashier to it.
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
        const o = applyServerMetrics(buildDashboard(sales, products, storeSettings, range, now), showScorecard ? null : metrics);
        return recent ? { ...o, activity: recent } : o;
    }, [sales, products, storeSettings, range, now, metrics, showScorecard, recent]);

    // The days the figures were counted over, for the tables and the report. The
    // server's own when it answered: it knows the shop's timezone.
    const period = useMemo(() => {
        const p = metrics?.period;
        if (p) return { startDate: p.start, endDate: p.end, startDay: p.startDay, endDay: p.endDay };
        const w = windowFor(range, now);
        return { ...rangeDates(range, now), ...rangeDaysOf(w.start, w.end) };
    }, [metrics?.period, range, now]);

    // What needs doing, for a cashier: the QR order waiting, the guest
    // arriving. The owner's own screen has it under Business health.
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
    } else {
        content = (
            <BizOverview
                overview={overview}
                storeSettings={storeSettings}
                user={user}
                range={range}
                onRange={setRange}
                period={period}
                onSalesHistory={onSalesHistory}
                onNewSale={onNewSale}
                firstRun={sales.length === 0}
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
            user={user}
            onHome={onHome}
            onExit={onExit}
            onLogout={onLogout}
        >
            {content}
        </DashboardShell>
    );
};

export default DashboardApp;
