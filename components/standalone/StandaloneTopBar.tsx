import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../../types';
import { getCurrentUser } from '../../services/authService';
import { useAppSwitcher } from '../../contexts/AppSwitcherContext';
import NotificationsButton from './NotificationsButton';
import SidebarBrand from './SidebarBrand';
import ThemeToggle from './ThemeToggle';
import { recordAppUse } from './appUsage';
import useSyncStatus from '../../hooks/useSyncStatus';
import './global-nav.css'; // --sp-topbar-h, the bar's height

interface StandaloneTopBarProps {
    /**
     * The app's small label under the logo — the same string its sidebar
     * shows, so the header reads the same whichever width you are at.
     */
    label: string;
    /** Route of this app, counted toward the menu's suggestions (e.g. 'crm'). */
    currentRoute?: string;
    /** The signed-in user, where the app already has it to hand. */
    user?: User | null;
    /** Only on phones, for an app whose sidebar takes over from 768px. */
    phoneOnly?: boolean;
}

const ICON_BTN = 'inline-flex items-center justify-center w-10 h-10 rounded-full text-brand-text-muted hover:bg-surface-variant active:scale-90 transition';

/**
 * You: your photo, or your initial. Opens My Account, where unsent changes are
 * listed, so it carries a red dot while something on this device was not saved.
 */
const AccountButton: React.FC<{ user: User }> = ({ user }) => {
    const navigate = useNavigate();
    const [broken, setBroken] = useState(false);
    const photo = !broken && user.profilePicture;
    const { failed } = useSyncStatus();
    return (
        <button type="button" onClick={() => navigate('/account')} aria-label={failed > 0 ? `My account, ${failed} not saved` : 'My account'} title={user.name} className={`${ICON_BTN} relative`}>
            <span className="w-8 h-8 rounded-full overflow-hidden bg-primary/10 text-primary text-sm font-bold flex items-center justify-center">
                {photo
                    ? <img src={photo} alt="" onError={() => setBroken(true)} className="w-full h-full object-cover" />
                    : (user.name || '?').trim().charAt(0).toUpperCase()}
            </span>
            {failed > 0 && <span aria-hidden="true" className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-red-600 border-2 border-surface" />}
        </button>
    );
};

/**
 * The one top bar, the same on every screen that has one: your account and
 * the light/dark switch on the left, the SalePilot signature in the middle, the bell and the menu on the
 * right.
 *
 * It takes no extra controls on purpose. Each app used to add its own, so the
 * bar changed from screen to screen and filled up. An app's sections are tabs
 * under the bar, its actions belong on its page, and Log out lives in the
 * menu.
 */
export const StandaloneTopBar: React.FC<StandaloneTopBarProps> = ({ label, currentRoute, user, phoneOnly }) => {
    const { openAppSwitcher } = useAppSwitcher();
    const currentUser = user ?? getCurrentUser();
    // Visiting an app counts toward the menu's "most used" suggestions.
    useEffect(() => { recordAppUse(currentRoute); }, [currentRoute]);

    return (
        <header className={`sp-topbar${phoneOnly ? ' crm-bar crm-bar--mobile' : ''}`}>
            <div className="sp-bar__side">
                {currentUser && <AccountButton user={currentUser} />}
                <ThemeToggle />
            </div>
            <SidebarBrand label={label} className="sp-brand--bar" />
            <div className="sp-bar__side sp-bar__side--end">
                {currentUser && <NotificationsButton variant="bar" className={ICON_BTN} />}
                <button type="button" onClick={openAppSwitcher} aria-label="Menu" className={ICON_BTN}>
                    <span className="material-symbols-rounded" aria-hidden="true">menu</span>
                </button>
            </div>
        </header>
    );
};

export default StandaloneTopBar;
