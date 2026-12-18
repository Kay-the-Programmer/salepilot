import React from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';

export type ProcSection = 'dashboard' | 'suppliers' | 'orders' | 'lists';

interface ProcureShellProps {
    active: ProcSection;
    user: User;
    onNavigate: (section: ProcSection) => void;
    onExit: () => void;
    onLogout: () => void;
    children: React.ReactNode;
}

// No Dashboard tab: its figures are the strip on top of Orders.
const NAV: AppShellNavItem<ProcSection>[] = [
    { id: 'orders', label: 'Orders', icon: 'receipt_long' },
    { id: 'suppliers', label: 'Suppliers', icon: 'local_shipping' },
];

/** Standalone Purchase Orders hub frame. */
export const ProcureShell: React.FC<ProcureShellProps> = ({ active, user, onNavigate, onExit, onLogout, children }) => (
    <AppShell
        user={user}
        route="procure"
        navLabel="Purchase Orders navigation"
        brandLabel="Purchase Orders"
        nav={NAV}
        active={active === 'lists' || active === 'dashboard' ? 'orders' : active}
        onNavigate={onNavigate}
        onExit={onExit}
        onLogout={onLogout}
    >
        {children}
    </AppShell>
);

export default ProcureShell;
