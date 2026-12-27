import React from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../../types';
import { Icon, Avatar } from '../crm/CrmBits';
import RailThemeButton from '../standalone/RailThemeButton';
import { useAppSwitcher } from '../../contexts/AppSwitcherContext';
import SuperAdminDashboard from '../../pages/superadmin/SuperAdminDashboard';
import SuperAdminStores from '../../pages/superadmin/SuperAdminStores';
import SuperAdminStoreDetails from '../../pages/superadmin/SuperAdminStoreDetails';
import SuperAdminNotifications from '../../pages/superadmin/SuperAdminNotifications';
import SuperAdminSubscriptions from '../../pages/superadmin/SuperAdminSubscriptions';
import SuperAdminCatalog from '../../pages/superadmin/SuperAdminCatalog';
import SuperAdminEmails from '../../pages/superadmin/SuperAdminEmails';
import SuperAdminFeedback from '../../pages/superadmin/SuperAdminFeedback';
import SuperAdminAppUsage from '../../pages/superadmin/SuperAdminAppUsage';
import SuperAdminSecurity from '../../pages/superadmin/SuperAdminSecurity';
import SuperAdminSettings from '../../pages/superadmin/SuperAdminSettings';
import SuperAdminDownloads from '../../pages/superadmin/SuperAdminDownloads';
import WhatsAppConversationsPage from '../../pages/WhatsAppConversationsPage';
import WhatsAppSettingsPage from '../../pages/WhatsAppSettingsPage';
import '../crm/crm.css';
import SidebarBrand from '../standalone/SidebarBrand';
import NavRail from '../standalone/NavRail';
import StandaloneTopBar from '../standalone/StandaloneTopBar';
import { SectionTabs, useRoomyChrome } from '../standalone/GlobalNav';

export type SuperSection = 'overview' | 'usage' | 'stores' | 'broadcasts' | 'billing' | 'catalog' | 'emails' | 'feedback' | 'whatsapp' | 'whatsapp-settings' | 'downloads' | 'security' | 'settings';

interface SuperAdminAppProps {
    user: User;
    /** URL segment after /superadmin (e.g. "stores", "notifications"). */
    subPath?: string;
    /** Store id when viewing /superadmin/stores/:id. */
    storeId?: string;
    onExit: () => void;
    onLogout: () => void;
    /** Switch the superadmin into Store mode (work inside a store's apps).
        Owned by the host because the mode lives in Dashboard state. */
    onStoreMode?: () => void;
}

const NAV: { id: SuperSection; label: string; icon: string; route: string }[] = [
    { id: 'overview',   label: 'Overview',   icon: 'space_dashboard', route: '/superadmin' },
    { id: 'stores',     label: 'Stores',     icon: 'storefront',      route: '/superadmin/stores' },
    { id: 'usage',      label: 'App usage',  icon: 'insights',        route: '/superadmin/usage' },
    { id: 'broadcasts', label: 'Broadcasts', icon: 'campaign',        route: '/superadmin/notifications' },
    { id: 'billing',    label: 'Billing',    icon: 'payments',        route: '/superadmin/subscriptions' },
    { id: 'catalog',    label: 'Plans & Pricing', icon: 'sell',       route: '/superadmin/catalog' },
    { id: 'emails',     label: 'Emails',     icon: 'mail',            route: '/superadmin/emails' },
    { id: 'feedback',   label: 'Feedback',   icon: 'reviews',         route: '/superadmin/feedback' },
    { id: 'whatsapp',   label: 'WhatsApp',   icon: 'chat',            route: '/superadmin/whatsapp' },
    { id: 'whatsapp-settings', label: 'WhatsApp Setup', icon: 'chat_paste_go', route: '/superadmin/whatsapp-settings' },
    { id: 'downloads',  label: 'Desktop App', icon: 'download',       route: '/superadmin/downloads' },
    { id: 'security',   label: 'Security',   icon: 'verified_user',   route: '/superadmin/security' },
    { id: 'settings',   label: 'Settings',   icon: 'settings',        route: '/superadmin/settings' },
];

const sectionForSub = (subPath?: string): SuperSection => {
    switch (subPath) {
        case 'stores': return 'stores';
        case 'usage': return 'usage';
        case 'notifications': return 'broadcasts';
        case 'subscriptions': return 'billing';
        case 'catalog': return 'catalog';
        case 'emails': return 'emails';
        case 'feedback': return 'feedback';
        case 'whatsapp': return 'whatsapp';
        case 'whatsapp-settings': return 'whatsapp-settings';
        case 'downloads': return 'downloads';
        case 'security': return 'security';
        case 'settings': return 'settings';
        default: return 'overview';
    }
};

/**
 * Super Admin — the platform control center, packaged as a standalone app that
 * opens from the app switcher. Reuses the shared "boutique green" chrome (`.crm` rail,
 * top bar, bottom nav) so it matches the CRM, Dashboard and Inventory apps, and
 * hosts the platform pages (overview, stores, broadcasts, billing, settings)
 * with its own navigation.
 */
export const SuperAdminApp: React.FC<SuperAdminAppProps> = ({
    user, subPath, storeId, onLogout, onStoreMode,
}) => {
    const navigate = useNavigate();
    useRoomyChrome('superadmin'); // bars slide away while reading, compact once scrolled
    const { openAppSwitcher } = useAppSwitcher();
    const active = sectionForSub(subPath);

    let content: React.ReactNode;
    switch (active) {
        case 'stores':
            content = storeId ? <SuperAdminStoreDetails storeId={storeId} /> : <SuperAdminStores />;
            break;
        case 'usage':
            content = <SuperAdminAppUsage />;
            break;
        case 'broadcasts':
            content = <SuperAdminNotifications />;
            break;
        case 'billing':
            content = <SuperAdminSubscriptions />;
            break;
        case 'catalog':
            content = <SuperAdminCatalog />;
            break;
        case 'emails':
            content = <SuperAdminEmails />;
            break;
        case 'feedback':
            content = <SuperAdminFeedback />;
            break;
        case 'whatsapp':
            content = <WhatsAppConversationsPage currentUser={user} superMode="superadmin" />;
            break;
        case 'whatsapp-settings':
            content = <WhatsAppSettingsPage storeSettings={null} />;
            break;
        case 'downloads':
            content = <SuperAdminDownloads />;
            break;
        case 'security':
            content = <SuperAdminSecurity />;
            break;
        case 'settings':
            content = <SuperAdminSettings />;
            break;
        default:
            content = <SuperAdminDashboard currentUser={user} />;
    }

    return (
        <div className="crm">
            {/* Desktop rail */}
            <NavRail className="crm-rail" label="Super Admin navigation">
                <SidebarBrand label="Super Admin" />

                <nav className="crm-rail__nav">
                    {NAV.map(item => (
                        <button
                            key={item.id}
                            type="button"
                            className={`crm-rail__item${active === item.id ? ' is-active' : ''}`}
                            aria-current={active === item.id ? 'page' : undefined}
                            onClick={() => navigate(item.route)}
                        >
                            <Icon name={item.icon} size={22} fill={active === item.id ? 1 : 0} />
                            <span className="sp-rail__label">{item.label}</span>
                        </button>
                    ))}
                </nav>

                <div className="crm-rail__foot">
                    <button type="button" className="crm-rail__item" onClick={openAppSwitcher}>
                        <Icon name="apps" size={22} /> <span className="sp-rail__label">SalePilot Apps</span>
                    </button>
                    {onStoreMode && (
                        <button type="button" className="crm-rail__item" onClick={onStoreMode}>
                            <Icon name="storefront" size={22} /> <span className="sp-rail__label">Store Mode</span>
                        </button>
                    )}
                    <RailThemeButton />
                    <button type="button" className="crm-rail__item crm-rail__item--logout" onClick={onLogout}>
                        <Icon name="logout" size={22} /> <span className="sp-rail__label">Logout</span>
                    </button>
                    <div className="crm-rail__user">
                        <Avatar name={user?.name} src={(user as any)?.profilePicture} size={36} />
                        <div className="crm-rail__user-info">
                            <span className="crm-rail__user-name">{user?.name}</span>
                            <span className="crm-rail__user-role">Super Admin</span>
                        </div>
                    </div>
                </div>
            </NavRail>

            {/* Content column */}
            <div className="crm-body">
                <StandaloneTopBar
                    phoneOnly
                    label="Super Admin"
                    user={user}
                    currentRoute="superadmin"
                />

                {/* Phones: the rail's sections as a scrolling tab row (desktop has the rail). */}
                <div className="contents md:hidden">
                    <SectionTabs
                        label="Super Admin sections"
                        tabs={[
                            ...NAV.map(n => ({ key: n.id, icon: n.icon, label: n.label, active: active === n.id, onClick: () => navigate(n.route) })),
                            ...(onStoreMode ? [{ key: 'store-mode', icon: 'storefront', label: 'Store Mode', onClick: onStoreMode }] : []),
                        ]}
                    />
                </div>

                {content}
            </div>
        </div>
    );
};

export default SuperAdminApp;
