import React from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';

export type MenuSection = 'menu' | 'import' | 'codes';

interface MenuShellProps {
    active: MenuSection;
    user: User;
    onNavigate: (section: MenuSection) => void;
    onExit: () => void;
    onLogout: () => void;
    children: React.ReactNode;
}

const NAV: AppShellNavItem<MenuSection>[] = [
    { id: 'menu', label: 'Menu', icon: 'restaurant_menu' },
    { id: 'import', label: 'Upload menu', icon: 'upload_file' },
    // Printed QR codes: the menu customers see on their own phones.
    { id: 'codes', label: 'Table codes', icon: 'qr_code_2' },
];

/** Frame for the Menu app (restaurants, bars and cafes). */
export const MenuShell: React.FC<MenuShellProps> = ({ active, user, onNavigate, onExit, onLogout, children }) => (
    <AppShell
        user={user}
        route="menu"
        navLabel="Menu navigation"
        brandLabel="Menu Manager"
        nav={NAV}
        active={active}
        onNavigate={onNavigate}
        onExit={onExit}
        onLogout={onLogout}
    >
        {children}
    </AppShell>
);

export default MenuShell;
