import React, { useEffect } from 'react';
import { PlaceRail } from '../standalone/GlobalNav';
import NavRail from '../standalone/NavRail';
import { User } from '../../types';
import { BroadcastStrip } from '../PriorityNotificationModal';
import PosIcon from '../sales/PosIcon';
import AssistantLauncher from '../../pages/assistant/AssistantLauncher';
import { recordAppUse } from '../standalone/appUsage';
import { useTheme, THEME_PREFERENCE_ICON, THEME_PREFERENCE_LABEL } from '../../contexts/ThemeContext';
import '../../pages/sale-v2.css';
import './pos-shell.css';

// The POS terminal is for selling and stock. The dashboard lives in the
// Reports/Dashboard apps, reachable from the app switcher, and is no longer
// offered here.
export type PosSection = 'pos' | 'inventory';

interface PosShellProps {
    active: PosSection;
    user: User;
    drawerOpen: boolean;
    onCloseDrawer: () => void;
    onNavigate: (section: PosSection) => void;
    onExit: () => void;
    onLogout: () => void;
    children: React.ReactNode;
}


/**
 * Standalone POS frame. Reuses existing page components as children; this only
 * provides the focused navigation chrome (rail on desktop, drawer on mobile).
 */
export const PosShell: React.FC<PosShellProps> = ({
    active,
    user,
    drawerOpen,
    onCloseDrawer,
    onLogout,
    children,
}) => {
    const { preference, cycleTheme } = useTheme();
    useEffect(() => { recordAppUse('pos'); }, []);
    // The same places sidebar as every other screen; the till's old
    // "Point of Sale / Inventory Manager" pair is now just Till and Stock.
    const themeButton = (
        <button type="button" className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-brand-text-muted hover:bg-surface-variant hover:text-brand-text transition" onClick={cycleTheme}>
            <PosIcon name={THEME_PREFERENCE_ICON[preference]} size={22} className="sp-rail__icon" />
            <span className="sp-rail__label">{THEME_PREFERENCE_LABEL[preference]}</span>
        </button>
    );
    const renderNav = (inDrawer: boolean) => (
        <>
            {inDrawer && (
                <button type="button" className="v2-iconbtn self-end" aria-label="Close menu" onClick={onCloseDrawer}>
                    <PosIcon name="close" size={20} />
                </button>
            )}
            <div className="flex-1 min-h-0" onClick={inDrawer ? (e => { if ((e.target as HTMLElement).closest('button')) onCloseDrawer(); }) : undefined}>
                <PlaceRail user={user} route={active === 'inventory' ? 'inv' : 'pos'} onLogout={onLogout} foot={themeButton} />
            </div>
        </>
    );

    return (
        <div className="posshell">
            <NavRail className="posshell__rail posshell__rail--desktop" label="POS navigation">
                {renderNav(false)}
            </NavRail>

            {drawerOpen && (
                <>
                    <div className="posshell__backdrop" onClick={onCloseDrawer} aria-hidden="true" />
                    <aside className="posshell__rail posshell__drawer" aria-label="POS navigation">
                        {renderNav(true)}
                    </aside>
                </>
            )}

            {/* POS page content (SalesPage / Inventory / Dashboard / Discover) */}
            <main className="posshell__content">
                <BroadcastStrip />
                {children}
            </main>

            {/* Embedded AI assistant — hidden on the sale terminal so it doesn't
                distract during checkout; still available on dashboard / discover. */}
            {active !== 'pos' && <AssistantLauncher userName={user?.name} />}
        </div>
    );
};

export default PosShell;
