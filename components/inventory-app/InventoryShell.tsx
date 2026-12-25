import React from 'react';
import { User } from '../../types';
import { can } from '../../utils/rbac';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';

export type InvSection = 'dashboard' | 'items' | 'autopilot' | 'stock-takes' | 'closing-report' | 'expiry' | 'transfers' | 'sizes' | 'categories' | 'wholesale';

/** Sections drawn by InventoryPage. They are tabs in the one row, like any other. */
export const ITEM_VIEWS = ['items', 'categories', 'sizes', 'expiry'] as const;
export type ItemView = typeof ITEM_VIEWS[number];
export const isItemView = (s: InvSection): s is ItemView => (ITEM_VIEWS as readonly string[]).includes(s);

interface InventoryShellProps {
    active: InvSection;
    user: User;
    onNavigate: (section: InvSection) => void;
    onPos: () => void;
    onExit: () => void;
    onLogout: () => void;
    /** Transfers only make sense with somewhere to send to. */
    hasOtherShops?: boolean;
    /** Any product comes in sizes or colours, or has a use-by date. */
    usesSizes?: boolean;
    usesExpiry?: boolean;
    /** The shop sells wholesale, so its price list has a tab. */
    wholesale?: boolean;
    children: React.ReactNode;
}

// There is ONE row of tabs: categories, sizes and expiry used to
// be a second row under this one. Sizes and expiry show once a product uses
// them; until then they are under More on the products list. Stock
// helper has its own place: reached only from the "Not selling" tile, hardly
// anybody found it.
const NAV: AppShellNavItem<InvSection>[] = [
    { id: 'items', label: 'Products', icon: 'list_alt' },
    { id: 'categories', label: 'Categories', icon: 'category' },
    { id: 'expiry', label: 'Expiry dates', icon: 'event' },
    { id: 'sizes', label: 'Sizes & colours', icon: 'style' },
    { id: 'wholesale', label: 'Wholesale', icon: 'sell' },
    { id: 'stock-takes', label: 'Stock count', icon: 'fact_check' },
    { id: 'autopilot', label: 'Stock helper', icon: 'tips_and_updates' },
    { id: 'transfers', label: 'Transfers', icon: 'local_shipping' },
    { id: 'closing-report', label: 'Closing report', icon: 'assessment' },
];

/** Standalone Inventory Manager frame. */
export const InventoryShell: React.FC<InventoryShellProps> = ({ active, user, onNavigate, onExit, onLogout, hasOtherShops = false, wholesale = false, usesSizes = false, usesExpiry = false, children }) => {
    // Staff hold `inventory:read` — they look stock up but never count it, so
    // Stock Takes is not offered to them.
    // Stock helper changes reorder points and prices, so it is inventory:manage too.
    const nav = NAV.filter(n => (n.id !== 'stock-takes' && n.id !== 'autopilot') || can(user?.role, 'inventory:manage'))
        .filter(n => n.id !== 'sizes' || usesSizes)
        .filter(n => n.id !== 'expiry' || usesExpiry)
        .filter(n => n.id !== 'transfers' || hasOtherShops)
        .filter(n => n.id !== 'wholesale' || (wholesale && can(user?.role, 'inventory:manage')));

    return (
        <AppShell
            user={user}
            route="inv"
            navLabel="Inventory navigation"
            brandLabel="Stock"
            nav={nav}
            active={active === 'dashboard' ? 'items' : active}
            onNavigate={onNavigate}
            onExit={onExit}
            onLogout={onLogout}
            // The till is in the places sidebar and the phone tab bar now; no shortcut needed here.
            assistant={false}
        >
            {children}
        </AppShell>
    );
};

export default InventoryShell;
