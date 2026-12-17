import NotificationsButton from './NotificationsButton';
import React from 'react';
import { User } from '../../types';
import { getCurrentUser } from '../../services/authService';
import AppSwitcher from './AppSwitcher';
import AppNavMenu, { AppNavItem } from './AppNavMenu';
import SidebarBrand from './SidebarBrand';

interface StandaloneTopBarProps {
    /**
     * The app's small label under the logo — the same string its sidebar
     * shows, so the header reads the same whichever width you are at.
     */
    label: string;
    /** The current app's own sections, surfaced in the right-hand menu. */
    navItems?: AppNavItem[];
    /** Route of this app, to highlight it in the app switcher (e.g. 'crm'). */
    currentRoute?: string;
    /** "Full SalePilot App" — leave the standalone app. */
    onExit?: () => void;
    onLogout?: () => void;
    /** Override the bar element classes (e.g. a different hide breakpoint). */
    className?: string;
    /** Override the icon-button classes, for the crm.css-styled rails. */
    iconClassName?: string;
    /** The signed-in user, where the app already has it to hand. */
    user?: User | null;
    /** App-specific controls rendered just after the app switcher (left). */
    leftExtra?: React.ReactNode;
    /** App-specific controls rendered just before the menu (right). */
    rightExtra?: React.ReactNode;
}

const ICON_BTN = 'inline-flex items-center justify-center w-10 h-10 rounded-full text-brand-text-muted hover:bg-surface-variant active:scale-90 transition';

/**
 * The mobile top bar every app wears: the app switcher on the left, the
 * SalePilot signature centred — logo over the app's own label, the same
 * block the sidebar opens with — and the sections menu on the right.
 *
 * There were five of these. This file held the Tailwind one (Settings,
 * Assistant, Downloads, Marketing, Subscription) and AppShell, Expenses,
 * Business Manager and Super Admin each repeated the crm.css one inline,
 * right down to the centred `<img>`. They agreed on the shape and nothing
 * else, so the bars drifted: only the Tailwind one took `leftExtra`, only
 * the inline ones could show a notification dot, and none of them named the
 * app you were actually in.
 *
 * Now there is one bar and two skins. `className` and `iconClassName` are
 * the whole difference — the crm.css apps pass their own classes because
 * their stylesheet, not Tailwind, is what is loaded in that tree.
 */
export const StandaloneTopBar: React.FC<StandaloneTopBarProps> = ({
    label, navItems = [], currentRoute, onExit, onLogout,
    className, iconClassName, user, leftExtra, rightExtra,
}) => {
    // Apps that don't thread `user` down still need one for the switcher.
    const currentUser = user ?? getCurrentUser();
    const iconBtn = iconClassName ?? ICON_BTN;
    return (
        <header className={className ?? 'relative md:hidden flex-shrink-0 h-16 bg-surface border-b border-brand-border shadow-sm flex items-center justify-between px-3 z-20'}>
            <div className="sp-bar__side">
                <AppSwitcher user={currentUser} currentRoute={currentRoute} triggerClassName={iconBtn} />
                {leftExtra}
            </div>
            <SidebarBrand label={label} className="sp-brand--bar" />
            <div className="sp-bar__side sp-bar__side--end">
                <NotificationsButton variant="bar" className={iconBtn} />
                {rightExtra}
                <AppNavMenu items={navItems} onExit={onExit} onLogout={onLogout} triggerClassName={iconBtn} />
            </div>
        </header>
    );
};

export default StandaloneTopBar;
