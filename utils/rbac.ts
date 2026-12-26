/**
 * Frontend Role-Based Access Control — single source of truth.
 * ---------------------------------------------------------------------------
 * Mirrors the backend matrix in `s-back/src/auth/rbac.ts`. Two layers:
 *
 *  1. CAPABILITIES (`ROLE_PERMISSIONS` + `can`) — fine-grained `resource:action`
 *     permissions, used to show/hide individual controls (e.g. an "edit
 *     customer" button). These MUST stay in sync with the backend so the UI
 *     never offers an action the API will reject.
 *
 *  2. PAGE ACCESS (`PAGE_ACCESS` + `canAccessPage` / `ROLE_PAGES`) — which app
 *     "pages" a role may open. Both the route guard (Dashboard) and the app
 *     switcher (AppSwitcherOverlay) consume this, so navigation and
 *     routing can never disagree.
 *
 * DENY BY DEFAULT: a role only gets what is listed here.
 */
import { User } from '../types';

export type Role = User['role']; // 'superadmin' | 'admin' | 'staff' | 'inventory_manager' | 'customer' | 'supplier'

export type Permission =
    | 'platform:manage'
    | 'users:manage'
    | 'settings:read'
    | 'settings:manage'
    | 'accounting:manage'
    | 'expenses:manage'
    | 'expenses:record'
    | 'sales_docs:create'
    | 'sales_docs:manage'
    | 'billing:manage'
    | 'audit:read'
    | 'inventory:read'
    | 'inventory:manage'
    | 'suppliers:manage'
    | 'purchasing:manage'
    | 'sales:read'
    | 'sales:perform'
    | 'returns:perform'
    // The till's drawer: `operate` opens and closes your own session, `manage`
    // sees everyone's. `override:authorize` is a manager's PIN approval.
    | 'cash:operate'
    | 'cash:manage'
    | 'override:authorize'
    | 'customers:read'
    | 'customers:create'
    | 'customers:manage'
    | 'reports:dashboard'
    | 'reports:sales'
    | 'messaging:read'
    | 'messaging:send'
    | 'messaging:manage'
    // Open bills (restaurants, bars, cafes). `operate` is the waiter's job;
    // `void` writes an unpaid bill off, which stays with a manager.
    | 'tabs:operate'
    | 'tabs:void'
    // A lodge's rooms. `rooms:manage` is the owner's job — what rooms exist and
    // what they cost. `bookings:operate` is the front desk: book, check in,
    // check out. `bookings:void` writes a stay off, which is a night's trade
    // lost, so it stays with a manager.
    | 'rooms:manage'
    | 'bookings:operate'
    | 'bookings:void'
    | 'ai:use';

const STORE_PERMISSIONS: Permission[] = [
    'users:manage', 'settings:read', 'settings:manage', 'accounting:manage', 'expenses:manage', 'expenses:record', 'sales_docs:create', 'sales_docs:manage',
    'billing:manage', 'audit:read', 'inventory:read', 'inventory:manage', 'suppliers:manage',
    'purchasing:manage', 'sales:read', 'sales:perform', 'returns:perform',
    'cash:operate', 'cash:manage', 'override:authorize', 'customers:read',
    'customers:create', 'customers:manage', 'reports:dashboard', 'reports:sales',
    'messaging:read', 'messaging:send', 'messaging:manage',
    'tabs:operate', 'tabs:void',
    'rooms:manage', 'bookings:operate', 'bookings:void',
    'ai:use',
];

/** Capability matrix — kept identical to the backend. */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
    superadmin: ['platform:manage', ...STORE_PERMISSIONS],
    admin: [...STORE_PERMISSIONS],
    inventory_manager: [
        'inventory:read', 'inventory:manage', 'suppliers:manage', 'purchasing:manage',
        'reports:dashboard', 'settings:read',
        'rooms:manage', 'bookings:operate', 'bookings:void',
        'ai:use',
    ],
    staff: [
        'inventory:read', 'sales:read', 'sales:perform', 'returns:perform', 'cash:operate', 'customers:read',
        'customers:create', 'reports:sales', 'settings:read',
        'expenses:record', 'sales_docs:create', 'tabs:operate',
        'bookings:operate',
        'messaging:read', 'messaging:send', 'ai:use',
    ],
    customer: [],
    supplier: [],
};

/** Does the role hold the capability? */
/**
 * May this role be shown the Business Dashboard — the shop's own money?
 *
 * TWO keys, not one, and on purpose. `reports:dashboard` is the semantic
 * answer, but the endpoint that feeds the dashboard (`GET /reports/dashboard`)
 * is guarded on `inventory:manage`, a holdover from when it was an inventory
 * report. Today every role either holds both or neither, so the two agree —
 * but a role given one without the other would render the full dashboard and
 * then fill it with zeros from a 403, which is the exact failure this whole
 * change set out to fix. Requiring both means the dashboard is only ever shown
 * to someone who can actually load it; everyone else gets their own scorecard,
 * which is a real screen rather than an empty one.
 */
export const canReadDashboard = (role: User['role'] | undefined | null): boolean =>
    can(role ?? undefined, 'reports:dashboard') && can(role ?? undefined, 'inventory:manage');

export const can = (role: Role | undefined, permission: Permission): boolean =>
    !!role && ROLE_PERMISSIONS[role]?.includes(permission);

/** All capabilities held by a role. */
export const permissionsForRole = (role: Role | undefined): Permission[] =>
    role && ROLE_PERMISSIONS[role] ? [...ROLE_PERMISSIONS[role]] : [];

/**
 * Canonical page → allowed-roles map. `superadmin` is handled as a wildcard in
 * the helpers below (the platform owner can reach everything), so it does not
 * need to be listed on every store page.
 */
export const PAGE_ACCESS: Record<string, Role[]> = {
    // Dashboards & insight.
    //
    // `staff` is here, but they do NOT get the Business Dashboard: DashboardApp
    // branches on the `reports:dashboard` CAPABILITY and renders RoleScorecard
    // — their own sales, never the shop's margins. Page access and capability
    // are two different gates, and this is the case they were separated for.
    //
    // Opening the page without that branch would have been a leak: the owner's
    // screen holds the per-product profit table. Both halves land together, and `/reports/product-sales` strips cost and profit for anyone
    // without `reports:dashboard` as well.
    'dash':                     ['admin', 'inventory_manager', 'staff'],
    // Kept as the permission key for the Business Dashboard (/dash), which
    // declares `requires: 'reports'`. The standalone Reports app it was named
    // for is retired; the key stays so the backend RBAC mirror and existing
    // roles do not have to change.
    'reports':                  ['admin', 'inventory_manager', 'staff'],
    'quick-view':               ['admin', 'staff', 'inventory_manager', 'customer', 'supplier'],

    // POS & sales
    'pos':                      ['admin', 'staff'],
    'sales':                    ['admin', 'staff'],
    'sales-history':            ['admin', 'staff'],
    'orders':                   ['admin', 'staff'],
    'returns':                  ['admin', 'staff'],

    // Menu (restaurants, bars, cafes). Staff can read the menu to sell from it,
    // but building it is a manager's job — a waiter should not be able to
    // reprice the Mains mid-service. The Menu app itself only opens for stores
    // in hospitality mode (see AppDef.mode in standaloneApps.ts).
    'menu':                     ['admin', 'inventory_manager'],

    // Rooms (lodges and guesthouses). Front-desk staff need this: booking a
    // room and checking a guest in IS their job, unlike building a menu. What
    // they cannot do is set up rooms or write a stay off — those are gated on
    // 'rooms:manage' and 'bookings:void' inside the app. The app itself only
    // opens for a store whose tier includes the Lodge capability.
    'lodge':                    ['admin', 'inventory_manager', 'staff'],

    // Inventory & products
    'inventory':                ['admin', 'inventory_manager', 'staff'],
    'categories':               ['admin', 'inventory_manager'],
    'stock-takes':              ['admin', 'inventory_manager'],
    'suppliers':                ['admin', 'inventory_manager'],
    'purchase-orders':          ['admin', 'inventory_manager'],

    // CRM
    'customers':                ['admin', 'staff'],


    // Multi-Store Manager (manage multiple businesses)
    'businesses':               ['admin'],

    // Finance & billing
    'accounting':               ['admin'],
    // Record-your-own-expenses surface. Staff hold 'expenses:record'; the full
    // books stay on 'accounting' above.
    'expenses':                 ['admin', 'staff'],
    // Customer quotations & invoices. Documents only — the sale they become is
    // what posts to the books, so this is not 'accounting' access.
    'sales-docs':               ['admin', 'staff'],
    'subscription':             ['admin'],

    // Team & governance
    'users':                    ['admin'],
    'audit-trail':              ['admin'],
    'settings':                 ['admin'],

    // Comms & support
    'notifications':            ['admin', 'staff', 'inventory_manager', 'customer', 'supplier'],
    'support':                  ['admin'],
    'whatsapp/conversations':   [], // superadmin-only (wildcard)
    'whatsapp/settings':        [], // superadmin-only (wildcard)

    // Universal
    'profile':                  ['admin', 'staff', 'inventory_manager', 'customer', 'supplier'],
    'user-guide':               ['admin', 'staff', 'inventory_manager', 'customer', 'supplier'],
    'privacy':                  ['admin', 'staff', 'inventory_manager', 'customer', 'supplier'],

    // Platform administration (superadmin)
    'superadmin':               ['superadmin'],
    'superadmin/stores':        ['superadmin'],
    'superadmin/notifications': ['superadmin'],
    'superadmin/subscriptions': ['superadmin'],
    'superadmin/settings':      ['superadmin'],
};

/** Can this role open this page? Superadmin can reach any known page. */
export const canAccessPage = (role: Role | undefined, page: string): boolean => {
    if (!role) return false;
    if (role === 'superadmin') return true;
    return !!PAGE_ACCESS[page]?.includes(role);
};

/** Every page a role may open (superadmin = all known pages). */
export const pagesForRole = (role: Role): string[] => {
    if (role === 'superadmin') return Object.keys(PAGE_ACCESS);
    return Object.keys(PAGE_ACCESS).filter(page => PAGE_ACCESS[page].includes(role));
};

const ALL_ROLES: Role[] = ['superadmin', 'admin', 'staff', 'inventory_manager', 'customer', 'supplier'];

/**
 * Role → pages map. Shape-compatible with the legacy `PERMISSIONS` object the
 * Dashboard route guard relies on (`PERMISSIONS[role]: string[]`).
 */
export const ROLE_PAGES: Record<Role, string[]> = ALL_ROLES.reduce((acc, role) => {
    acc[role] = pagesForRole(role);
    return acc;
}, {} as Record<Role, string[]>);
