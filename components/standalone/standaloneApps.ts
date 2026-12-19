import { User, StoreSettings } from '../../types';
import { ROLE_PAGES, can } from '../../utils/rbac';
import { MODULES } from '../../utils/entitlements';
import { BusinessMode, businessModeOf, isLodgeEnabled } from '../../utils/hospitality';

/**
 * Canonical registry of the standalone "apps" that open from the SalePilot
 * launcher. Consumed by the in-app `AppSwitcher` / `AppSwitcherOverlay`. Each
 * app launches by navigating to `/<route>`; access is gated by `requires`
 * against the role's page permissions (`ROLE_PAGES`), with premium add-ons
 * gated further by the destination app's own paywall.
 */
/**
 * The jobs a shop does, in the order a shopkeeper thinks about them.
 *
 * The launcher used to list every app A–Z, which put Account, Accounting Hub
 * and Audit Trail next to each other and left Expenses nowhere near the books.
 * Alphabetical order only helps someone who already knows what the app is
 * called — which is precisely not the person opening this screen for the first
 * time. Grouping by the job instead means you can find something by knowing
 * what you want to do, not what we named it.
 */
export const APP_GROUPS = ['Sell', 'Stock', 'Customers', 'Money', 'Setup', 'Platform'] as const;
export type AppGroup = typeof APP_GROUPS[number];

export type AppDef = {
    name: string;
    page: string;
    route: string;
    desc: string;
    iconName: string;
    requires: string;
    group: AppGroup;
    module?: string;
    comingSoon?: boolean;
    /**
     * Restrict this app to one kind of business. A grocery has no use for a
     * Menu tile and a restaurant shouldn't have to explain why it is there, so
     * an app tagged 'hospitality' is listed only for stores in that mode.
     * Undefined means every store, which is all of them today bar the Menu.
     */
    mode?: BusinessMode;
    /**
     * This app is listed only once the shop has switched it on in Settings.
     *
     * For apps that are a line of business rather than a part of every shop:
     * Rooms is the one today. A corner shop should not have to look at a Rooms
     * tile, and a guesthouse should not have to re-register to get one — so the
     * owner (or a Super Admin) turns it on, and only then is it here.
     */
    optIn?: 'lodge';
    /**
     * Where the app shows in the launcher.
     *  - 'home'   one of the few places a shop works in every day (big rows);
     *  - 'inside' a part of a home place, listed as a link under its `parent`
     *             rather than as an app of its own (Buy stock under Stock);
     *  - 'owner'  setup and account, tucked into the Owner section.
     * Search always finds every app, whatever its place.
     */
    place: 'home' | 'inside' | 'owner';
    /** For place 'inside': the route of the home app it belongs to. */
    parent?: string;
    /** Short label used for an 'inside' link under its parent. */
    shortName?: string;
    /**
     * Hidden from the launcher until the shop reaches the moment it needs it,
     * so a brand-new shop starts with Till, Stock and Reports only. See
     * {@link isUnlocked}. Search and direct links still reach it.
     */
    unlock?: 'firstCustomer' | 'twoWeeksSelling';
};

/** What the shop has done so far — GET /onboarding/launcher. */
export type LauncherProgress = {
    customers: number;
    firstSaleAt: string | null;
    staff: number;
    shops: number;
};

const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Whether an app's unlock moment has come. With no progress (still loading, or
 * the request failed) everything is unlocked: hiding a shop's Books because a
 * request failed would be far worse than showing a new shop one extra row.
 */
export const isUnlocked = (app: Pick<AppDef, 'unlock'>, progress?: LauncherProgress | null, now = Date.now()): boolean => {
    if (!app.unlock || !progress) return true;
    if (app.unlock === 'firstCustomer') return progress.customers > 0;
    if (app.unlock === 'twoWeeksSelling') return !!progress.firstSaleAt && now - Date.parse(progress.firstSaleAt) >= TWO_WEEKS_MS;
    return true;
};

export const STANDALONE_APPS: AppDef[] = [
    { place: 'home', name: 'Super Admin', page: 'superadmin', route: 'superadmin', desc: 'Platform control centre', iconName: 'admin_panel_settings', requires: 'superadmin', group: 'Platform' },
    { place: 'home', name: 'Till', page: 'pos', route: 'pos', desc: 'Sell and take payment', iconName: 'point_of_sale', requires: 'sales', group: 'Sell' },
    { place: 'home', name: 'Reports', page: 'dash', route: 'dash', desc: 'Sales, profit and what to do next', iconName: 'monitoring', requires: 'reports', group: 'Money' },
    // Hustle POS is withheld from launch as a separate app — its keypad is the
    // POS's "Quick" mode. See HUSTLE_APP_ENABLED in utils/entitlements.
    // { name: 'Online Orders', page: 'orders', route: 'orders', desc: 'Orders customers placed online', iconName: 'shopping_bag', requires: 'orders', group: 'Sell' },
    { place: 'home', unlock: 'firstCustomer', name: 'Customers', page: 'crm', route: 'crm', desc: 'Customer list, loyalty and messages', iconName: 'diversity_3', requires: 'customers', group: 'Customers' },
    { place: 'owner', name: 'My Shops', page: 'businesses', route: 'businesses', desc: 'Run all your shops from one place', iconName: 'domain', requires: 'businesses', group: 'Setup' },
    // Restaurants, bars and cafes only — see AppDef.mode.
    { place: 'home', name: 'Menu', page: 'menu', route: 'menu', desc: 'Sections, dishes and drinks you sell', iconName: 'restaurant_menu', requires: 'menu', group: 'Sell', mode: 'hospitality' },
    // Lodges and guesthouses. Deliberately NOT gated on `mode`: business_mode
    // holds one value, and a lodge with a restaurant is the ordinary case —
    // forcing a choice between the two would be wrong. Two gates instead, one
    // for each question: `optIn` is whether this shop runs Rooms at all (its
    // own switch, in Settings), and `module` is whether its plan includes the
    // booking layer. Both have to be yes.
    { place: 'home', name: 'Rooms', page: 'lodge', route: 'lodge', desc: 'Rooms, bookings and what they earn', iconName: 'hotel', requires: 'lodge', module: MODULES.LODGE, group: 'Sell', optIn: 'lodge' },
    { place: 'home', name: 'Stock', page: 'inv', route: 'inv', desc: 'What you have, what is running low', iconName: 'inventory_2', requires: 'inventory', group: 'Stock' },
    { place: 'owner', name: 'Staff', page: 'team', route: 'team', desc: 'Who can use the shop and what they can do', iconName: 'manage_accounts', requires: 'users', group: 'Setup' },
    { place: 'inside', parent: 'inv', shortName: 'Buy stock', name: 'Buy Stock', page: 'procure', route: 'procure', desc: 'Suppliers and orders you place', iconName: 'shopping_cart_checkout', requires: 'suppliers', group: 'Stock' },
    { place: 'home', unlock: 'twoWeeksSelling', name: 'Books', page: 'books', route: 'books', desc: 'Money in, money out and statements', iconName: 'account_balance', requires: 'accounting', group: 'Money' },
    { place: 'inside', parent: 'dash', shortName: 'Spent money', name: 'Expenses', page: 'expenses', route: 'expenses', desc: 'Record what you spend for the shop', iconName: 'receipt_long', requires: 'expenses', group: 'Money' },
    { place: 'inside', parent: 'pos', shortName: 'Quotes & invoices', name: 'Quotes & Invoices', page: 'sales-docs', route: 'quotes', desc: 'Price offers and bills for customers', iconName: 'description', requires: 'sales-docs', group: 'Sell' },
    { place: 'owner', name: 'Settings', page: 'config', route: 'config', desc: 'Shop details, till and receipts', iconName: 'settings', requires: 'settings', group: 'Setup' },
    // Fiscal compliance: the owner connects the till to ZRA themselves. Not
    // behind a tier, matching the server (zra.routes.ts).
    { place: 'owner', name: 'ZRA Smart Invoice', page: 'zra', route: 'zra', desc: 'Send every sale to ZRA automatically', iconName: 'verified', requires: 'settings', group: 'Setup' },
    { place: 'owner', name: 'My Account', page: 'account', route: 'account', desc: 'Your name, password and preferences', iconName: 'account_circle', requires: 'profile', group: 'Setup' },
    // Every role can read the guide, so it is gated on the page every role has.
    { place: 'owner', name: 'Help & Guide', page: 'user-guide', route: 'user-guide', desc: 'How to use every part of SalePilot', iconName: 'menu_book', requires: 'user-guide', group: 'Setup' },
    // Gated on 'profile' so every role can fetch the till installer, not just owners.
    // Was a button fixed to the corner of every screen, where it covered the
    // till's Pay button and inventory's Add. Gated on 'profile' so anyone
    // signed in can report a problem — a cashier hits more of them than an owner.
];

/** Pages the role is entitled to — mirrors Dashboard's `posAllowedPages`. */
const allowedPagesFor = (user: Pick<User, 'role'> | null | undefined): string[] =>
    user?.role === 'superadmin' ? [...ROLE_PAGES['admin'], 'superadmin'] : (ROLE_PAGES[user?.role as User['role']] || []);

/**
 * The standalone apps the given user may open, in registry order.
 *
 * `settings` is optional so every existing caller keeps working; without it,
 * mode-specific apps are hidden rather than shown. A launcher that flashed a
 * Menu tile at a grocery while settings loaded would be worse than one that
 * shows it a moment late.
 */
export const getLaunchableApps = (
    user: Pick<User, 'role'> | null | undefined,
    settings?: Partial<StoreSettings> | null,
): AppDef[] => {
    const allowed = allowedPagesFor(user);
    const mode: BusinessMode = businessModeOf(settings);
    const lodgeOn = isLodgeEnabled(settings);
    const dashboardReader = can(user?.role, 'reports:dashboard');
    return STANDALONE_APPS
        .filter(a =>
            allowed.includes(a.requires)
            && (!a.mode || a.mode === mode)
            && (a.optIn !== 'lodge' || lodgeOn))
        // The Reports tile opens a different screen depending on the role: the
        // shop's dashboard for whoever may see its money, the person's own
        // figures for everyone else. Saying "how the shop is doing" to a cashier
        // would promise what the screen deliberately does not show.
        .map(a => (a.page === 'dash' && !dashboardReader)
            ? { ...a, name: 'My Sales', desc: 'How your own sales are going' }
            : a);
};
