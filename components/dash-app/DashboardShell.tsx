import React from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';
import { canReadDashboard } from '../../utils/rbac';

export type DashSection = 'overview' | 'sales' | 'products';

interface DashboardShellProps {
    active: DashSection;
    user: User;
    onNavigate: (section: DashSection) => void;
    onExit: () => void;
    onLogout: () => void;
    children: React.ReactNode;
}

const NAV: AppShellNavItem<DashSection>[] = [
    { id: 'overview', label: 'Dashboard', icon: 'dashboard' },
    { id: 'sales', label: 'Sales', icon: 'insights' },
    { id: 'products', label: 'Products', icon: 'inventory_2' },
];

/**
 * Sales and Products are the shop's money — margins, product profit, the full
 * product table. A role without `reports:dashboard` has one screen here, their
 * own, so offering the other two would be offering a 403. DashboardApp refuses
 * those sections for them as well; this is so the nav does not advertise them.
 */
const navFor = (user: User): AppShellNavItem<DashSection>[] =>
    canReadDashboard(user?.role) ? NAV : NAV.slice(0, 1);

/** Standalone Business Dashboard frame. */
export const DashboardShell: React.FC<DashboardShellProps> = ({ active, user, onNavigate, onExit, onLogout, children }) => (
    <AppShell
        user={user}
        route="dash"
        navLabel="Dashboard navigation"
        brandLabel={canReadDashboard(user?.role) ? 'Business Overview' : 'My Figures'}
        nav={navFor(user)}
        active={active}
        onNavigate={onNavigate}
        onExit={onExit}
        onLogout={onLogout}
    >
        {children}
    </AppShell>
);

export default DashboardShell;
