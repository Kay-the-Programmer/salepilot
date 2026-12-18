import React from 'react';
import { User } from '../../types';
import AssistantLauncher from '../../pages/assistant/AssistantLauncher';
import StandaloneTopBar from './StandaloneTopBar';
import RailThemeButton from './RailThemeButton';
import NotificationsButton from './NotificationsButton';
import { useNavigate } from 'react-router-dom';
import { STANDALONE_APPS } from './standaloneApps';
import { useLauncherApps } from './useLauncherApps';
import { PlaceRail, BottomTabs, SectionTabs, SectionTab } from './GlobalNav';
import '../crm/crm.css';
import '../../pages/assistant/assistant.css';

/**
 * The frame every standalone app runs in: a fixed navigation rail on desktop,
 * a top bar with the app switcher and a sections menu on mobile.
 *
 * There used to be six of these — CrmShell, DashboardShell, InventoryShell,
 * ProcureShell, TeamShell, AccountingShell — and they were the same file six
 * times. Normalising the names away, two of them differed by thirty-six lines,
 * nearly all of it the nav array. That is the worst kind of duplication,
 * because nothing goes wrong loudly: a fix to the rail's keyboard handling, or
 * the mobile menu, or the logout button lands in one app and silently does not
 * land in the other five, and the only way to notice is to open all six.
 *
 * So the chrome lives here once and each app contributes what is actually
 * particular to it: its nav items, its brand block, its route. The props are
 * deliberately narrow — an app that wants something genuinely new from the
 * frame should add it here, for everyone, rather than fork the frame again.
 */

export interface AppShellNavItem<Id extends string = string> {
    id: Id;
    label: string;
    icon: string;
}

/** An extra rail entry that is not a section — e.g. Inventory's "Point of Sale". */
export interface AppShellAction {
    icon: string;
    label: string;
    onClick: () => void;
}

export interface AppShellProps<Id extends string = string> {
    user: User;
    /** This app's route segment, so the switcher can highlight it. */
    route: string;
    /**
     * The small label under the logo in the rail header, e.g. "Stock Manager".
     * The logo itself is the same everywhere, so this is all an app supplies.
     */
    brandLabel: string;
    /** Accessible name for the desktop rail. */
    navLabel: string;
    nav: AppShellNavItem<Id>[];
    active: Id;
    onNavigate: (id: Id) => void;
    onExit: () => void;
    onLogout: () => void;
    /** Shown in the rail foot and the mobile menu, above "SalePilot Apps". */
    actions?: AppShellAction[];
    /** The embedded AI assistant. Off for apps that have no use for it. */
    assistant?: boolean;
    /** Wrapper for the scrolling content, where an app needs to scope its CSS. */
    contentClassName?: string;
    children: React.ReactNode;
}

export function AppShell<Id extends string = string>({
    user, route, brandLabel, navLabel, nav, active,
    onNavigate, onExit, onLogout,
    actions = [], assistant = true, contentClassName, children,
}: AppShellProps<Id>) {
    const navigateTo = useNavigate();
    // On a phone the sidebar is gone, so the parts of this place (Buy stock
    // under Stock…) and the way back to a parent ride in the section tabs.
    const launcher = useLauncherApps(user);
    const linked = React.useMemo(() => {
        const self = STANDALONE_APPS.find(a => a.route === route);
        const kids = (launcher.inside.get(route) || [])
            .map(a => ({ key: `go-${a.route}`, icon: a.iconName, label: a.shortName || a.name, onClick: () => navigateTo(`/${a.route}`), phoneOnly: true }));
        const parent = self?.place === 'inside' && self.parent ? launcher.all.find(a => a.route === self.parent) : undefined;
        // The way back leads the row (where a back arrow is looked for);
        // links to this place's own parts trail it.
        const back = parent ? [{ key: `go-${parent.route}`, icon: 'arrow_back', label: parent.name, onClick: () => navigateTo(`/${parent.route}`), phoneOnly: true }] : [];
        return { back, kids };
    }, [launcher, route, navigateTo]);

    const tabs: SectionTab[] = [
        ...nav.map(n => ({ key: n.id, icon: n.icon, label: n.label, active: active === n.id, onClick: () => onNavigate(n.id) })),
        ...actions.map(a => ({ key: `act-${a.label}`, icon: a.icon, label: a.label, onClick: a.onClick })),
    ];
    // Phone-only links only count once there is a real section row to add them to.
    const allTabs = tabs.length + linked.back.length + linked.kids.length >= 2
        ? [...linked.back, ...tabs, ...linked.kids]
        : tabs;

    return (
        <div className="crm">
            {/* Desktop: the same places on every screen. */}
            <aside className="crm-rail" aria-label={navLabel}>
                <PlaceRail user={user} route={route} onLogout={onLogout} foot={<><NotificationsButton variant="rail" /><RailThemeButton /></>} />
            </aside>

            {/* Content column (with mobile top bar) */}
            <div className="crm-body crm-body--tabs">
                <StandaloneTopBar
                    className="crm-bar crm-bar--mobile"
                    iconClassName="crm-iconbtn"
                    label={brandLabel}
                    user={user}
                    currentRoute={route}
                    onExit={onExit}
                    onLogout={onLogout}
                />

                <SectionTabs tabs={allTabs} label={`${brandLabel} sections`} />

                {contentClassName
                    ? <div className={contentClassName} style={{ minHeight: '100%' }}>{children}</div>
                    : children}
            </div>

            <BottomTabs user={user} route={route} />

            {assistant && <AssistantLauncher userName={user?.name} />}
        </div>
    );
}

export default AppShell;
