import React from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';

export type CrmSection = 'dashboard' | 'customers' | 'whatsapp' | 'loyalty' | 'followups';

interface CrmShellProps {
    active: CrmSection;
    user: User;
    onNavigate: (section: CrmSection) => void;
    onExit: () => void;
    onLogout: () => void;
    onSearch?: () => void;
    children: React.ReactNode;
}

const NAV: AppShellNavItem<CrmSection>[] = [
    // No Dashboard tab: the customer figures are a strip on top of Customers
    // (GET /metrics). Insights keeps the analysis — segments and growth.
    { id: 'customers', label: 'Customers', icon: 'group' },
    { id: 'followups', label: 'Follow-ups', icon: 'task_alt' },
    { id: 'whatsapp', label: 'WhatsApp', icon: 'chat' },
    { id: 'loyalty', label: 'Rewards', icon: 'card_membership' },
    { id: 'dashboard', label: 'Insights', icon: 'insights' },
];

/** Standalone CRM frame — the shared chrome, with the CRM's sections. */
export const CrmShell: React.FC<CrmShellProps> = ({ active, user, onNavigate, onExit, onLogout, children }) => (
    <AppShell
        user={user}
        route="crm"
        navLabel="CRM navigation"
        brandLabel="Customer Hub"
        nav={NAV}
        active={active}
        onNavigate={onNavigate}
        onExit={onExit}
        onLogout={onLogout}
    >
        {children}
    </AppShell>
);

export default CrmShell;
