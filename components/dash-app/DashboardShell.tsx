import React from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';
import { canReadDashboard } from '../../utils/rbac';

interface DashboardShellProps {
    user: User;
    onHome: () => void;
    onExit: () => void;
    onLogout: () => void;
    children: React.ReactNode;
}

const NAV: AppShellNavItem<'overview'>[] = [{ id: 'overview', label: 'Dashboard', icon: 'dashboard' }];

/** Standalone Business Dashboard frame. */
export const DashboardShell: React.FC<DashboardShellProps> = ({ user, onHome, onExit, onLogout, children }) => (
    <AppShell
        user={user}
        route="dash"
        navLabel="Dashboard navigation"
        brandLabel={canReadDashboard(user?.role) ? 'Business Overview' : 'My Figures'}
        nav={NAV}
        active="overview"
        onNavigate={onHome}
        onExit={onExit}
        onLogout={onLogout}
    >
        {children}
    </AppShell>
);

export default DashboardShell;
