import { StoreSettings } from '../types';

/**
 * What each tier is called, holds and includes.
 *
 * Two layers. The **configured** tiers come from the server at boot —
 * `GET /subscriptions/plans`, installed by {@link setPlanConfig} — so a name,
 * a price, a seat ceiling or a capability changed in the Super Admin console
 * reaches this UI without a release. The **static** tables below mirror
 * `s-back/src/services/plans.ts` and are the fallback for the first paint and
 * for an offline start, so nothing here depends on that fetch having landed.
 *
 * The SERVER is still authoritative — it answers 402 and that refusal is what a
 * shopkeeper ultimately sees. This file exists so the UI can lock a tile, grey
 * out a button or show a meter before the round trip. The reasoning behind
 * every price and gate is in `PRICING.md`.
 */

/**
 * Paid capabilities. A capability absent from the store's tier answers
 * 402 `FEATURE_NOT_IN_PLAN`.
 */
export const MODULES = {
    /** The Accounting Hub: ledger, journals, supplier bills, statements, VAT return, period lock. */
    BOOKS: 'books',
    /** Quotations, invoices, customer accounts and statements of what is owed. */
    RECEIVABLES: 'receivables',
    /** Reorder suggestions from reorder rules and sales velocity. */
    AUTO_REORDER: 'auto_reorder',
    /** SMS to customers (costs real money per message). */
    SMS_MESSAGING: 'sms_messaging',
    /** Ask SalePilot. On every tier — metered, not gated. */
    AI_ASSISTANT: 'ai_assistant',
    /**
     * All your shops on one dashboard, with the consolidated totals. BUILT
     * and now gated — it is what Branches is for. See PRICING.md.
     */
    MULTI_SHOP: 'multi_shop',
    /**
     * A lodge's rooms: what rooms exist, who is in them tonight, and what the
     * rooms earned. Gated rather than core — unlike a bar's open bill, which is
     * just ringing up a sale, this ships a booking layer (availability across
     * dates, one room never let twice) that is a job of its own.
     */
    LODGE: 'lodge',
    /**
     * Customers ordering for themselves: the QR code on the table, the menu
     * on their own phone, the order arriving at the till. A sales CHANNEL —
     * it takes orders when nobody is standing there — which is why it is paid
     * while a bar's open bill, being an ordinary sale, is not.
     */
    GUEST_ORDERING: 'guest_ordering',

    // --- Retired ids, kept so older code and older stored rows still resolve.
    // All of these except SOCIAL_MARKETING are now included on every tier
    // (see CORE_MODULES): a shopkeeper cannot buy or lose them.
    ADVANCED_REPORTS: 'advanced_reports',
    UNLIMITED_PRODUCTS: 'unlimited_products',
    TEAM_MEMBERS: 'team_members',
    QUICK_IMPORT: 'quick_import',
    WHATSAPP_MESSAGING: 'whatsapp_messaging',
    PAYMENT_GATEWAY: 'payment_gateway',
    HOSPITALITY: 'hospitality',
    /** Off sale (not core): the Marketing Suite is not in the launcher. */
    SOCIAL_MARKETING: 'social_marketing',
} as const;

export type ModuleId = typeof MODULES[keyof typeof MODULES];

/**
 * Capabilities included on every tier, because gating them would break ringing
 * up a sale or seeing what the sale was worth. Mirrors `plans.CORE_MODULES`.
 */
export const CORE_MODULES: readonly string[] = [
    MODULES.AI_ASSISTANT,
    MODULES.ADVANCED_REPORTS,
    MODULES.UNLIMITED_PRODUCTS,
    MODULES.TEAM_MEMBERS,
    MODULES.QUICK_IMPORT,
    MODULES.WHATSAPP_MESSAGING,
    MODULES.PAYMENT_GATEWAY,
    MODULES.HOSPITALITY,
];

/**
 * WhatsApp messaging ships INCLUDED, not sold. Connecting the inbox requires
 * Meta dashboard work (an app, a phone_number_id, a permanent token, our
 * callback URL registered) that a one-till shop cannot do unaided, so it is not
 * billed; its catalogue row is off sale to match. Set `VITE_WHATSAPP_FREE=false`
 * (and `WHATSAPP_FREE=false` on the backend) to charge for it once onboarding is
 * self-serve.
 */
export const WHATSAPP_FREE = (import.meta.env?.VITE_WHATSAPP_FREE ?? 'true') !== 'false';

/**
 * Apps withheld from the launch. Their tiles are already commented out of
 * `standaloneApps.ts`, but the router's catch-all sends any unmatched path to
 * `Dashboard`, which dispatches on the path — so without this flag `/marketing`
 * still opened the full app for anyone who typed the URL. That is a half-launch:
 * unadvertised, unsupported and untested surface area.
 *
 * Set `VITE_MARKETING_ENABLED=true` to bring it back (tile line in
 * `standaloneApps.ts` must be uncommented too).
 */
export const MARKETING_ENABLED = (import.meta.env?.VITE_MARKETING_ENABLED ?? 'false') !== 'false';

/* Hustle POS is gone, not flagged off. It was a second till — its own keypad,
   cart and printing path — and the "Quick mode" it was folded into has since
   been removed too, so the flag guarded a surface that no longer existed.
   `/hustle` redirects to the one till. */

/* ------------------------------- Tier table ------------------------------- */

/** The three tiers, as the pricing page names them. Ids are frozen. */
export const PLAN_NAMES: Record<string, string> = {
    plan_basic: 'Till',
    plan_pro: 'Shop',
    plan_enterprise: 'Branches',
};

/**
 * How much of the product each tier holds. `-1` means unlimited.
 *
 * Only `seats` is a live ceiling. Products and shops are uncapped: the product
 * cap punished SKU-heavy trades and fired during catalogue import, and the
 * shops cap double-charged owners who already pay per shop. Both fields remain
 * so a Super Admin can reinstate a ceiling per plan without a deploy.
 */
export interface PlanLimits {
    stores: number;
    seats: number;
    products: number;
    aiRequests: number;
}

export const PLAN_LIMITS: Record<string, PlanLimits> = {
    plan_basic: { stores: -1, seats: 3, products: -1, aiRequests: 100 },
    plan_pro: { stores: -1, seats: 8, products: -1, aiRequests: 1000 },
    plan_enterprise: { stores: -1, seats: -1, products: -1, aiRequests: 5000 },
};

/** Which paid capabilities each tier includes. */
export const PLAN_MODULES: Record<string, readonly string[]> = {
    plan_basic: [MODULES.AI_ASSISTANT],
    plan_pro: [
        MODULES.AI_ASSISTANT, MODULES.BOOKS, MODULES.RECEIVABLES,
        MODULES.AUTO_REORDER, MODULES.SMS_MESSAGING,
    ],
    plan_enterprise: [
        MODULES.AI_ASSISTANT, MODULES.BOOKS, MODULES.RECEIVABLES,
        MODULES.AUTO_REORDER, MODULES.SMS_MESSAGING, MODULES.MULTI_SHOP,
        MODULES.LODGE,
    ],
};

/* --------------------------- Configured tiers ----------------------------- */

/**
 * A tier exactly as `GET /subscriptions/plans` sends it. Every field after
 * `interval` may be missing on an older backend, so each is read defensively
 * and falls back to the static table.
 */
export interface PlanConfigEntry {
    id: string;
    name: string;
    price: number;
    currency: string;
    interval: 'month' | 'year';
    description?: string;
    features?: string[];
    /** Capacity as configured. `-1` = unlimited. */
    limits?: Partial<PlanLimits>;
    /** Paid capabilities this tier includes (core ones are implicit). */
    moduleIds?: string[];
    aiRequestsLimit?: number;
    isPopular?: boolean;
    sortOrder?: number;
}

/** The configured tiers; null until the fetch lands (or when it fails). */
let configuredPlans: PlanConfigEntry[] | null = null;

/**
 * Install the tiers the server is actually selling and gating on. Call once at
 * boot with the body of `GET /subscriptions/plans`; pass `null` to go back to
 * the static tables (the tests do this between cases).
 */
export const setPlanConfig = (plans: PlanConfigEntry[] | null | undefined): void => {
    configuredPlans = Array.isArray(plans) && plans.length
        ? plans.filter(p => p && typeof p.id === 'string')
        : null;
};

/** The configured tiers, cheapest first — for a pricing card or an upsell. */
export const planConfig = (): PlanConfigEntry[] =>
    configuredPlans ? [...configuredPlans].sort((a, b) => (a.price || 0) - (b.price || 0)) : [];

const configuredPlan = (planId?: string | null): PlanConfigEntry | undefined =>
    planId ? configuredPlans?.find(p => p.id === planId) : undefined;

/** The entry tier: the cheapest tier on sale, or the shipped one. */
const entryPlanId = (): string => planConfig()[0]?.id || 'plan_basic';

/* ----------------------------- Tier lookups ------------------------------- */

/**
 * Capacity for a plan id — the entry tier when it is unknown or missing.
 *
 * A configured ceiling wins field by field, so a Super Admin who raises only
 * the seat count does not blank the rest.
 */
export const limitsForPlan = (planId?: string | null): PlanLimits => {
    const effectiveId = planId || entryPlanId();
    const staticBase = PLAN_LIMITS[effectiveId] || PLAN_LIMITS.plan_basic;
    const live = configuredPlan(effectiveId)?.limits;
    if (!live) return staticBase;
    const merged: PlanLimits = { ...staticBase };
    for (const key of ['stores', 'seats', 'products', 'aiRequests'] as const) {
        const v = Number((live as any)[key]);
        if (Number.isFinite(v)) merged[key] = v;
    }
    return merged;
};

/** The tier's name, for copy that has to say which plan is meant. */
export const planName = (planId?: string | null): string =>
    configuredPlan(planId)?.name
    || (planId && PLAN_NAMES[planId])
    || configuredPlan(entryPlanId())?.name
    || PLAN_NAMES.plan_basic;

/** Which paid capabilities a tier includes, as configured. */
export const modulesForPlan = (planId?: string | null): readonly string[] => {
    const live = configuredPlan(planId);
    if (live) return live.moduleIds ?? [];
    return (planId && PLAN_MODULES[planId]) || [];
};

/** Whether a limit allows one more of something. */
export const withinLimit = (used: number, limit: number): boolean => limit === -1 || used < limit;

/** How a limit reads in a sentence. */
export const describeLimit = (limit: number): string => (limit === -1 ? 'unlimited' : String(limit));

/**
 * The cheapest tier that includes a capability, so copy can name it — read off
 * the configured tiers when they are loaded, so an upsell points at the tier a
 * shopkeeper would really have to buy today.
 */
export const cheapestPlanWith = (moduleId: string): string | undefined => {
    const live = planConfig().find(p => (p.moduleIds ?? []).includes(moduleId));
    if (live) return live.id;
    if (configuredPlans) return undefined;
    return ['plan_basic', 'plan_pro', 'plan_enterprise'].find(id => PLAN_MODULES[id]?.includes(moduleId));
};

/* ----------------------------- Capability checks --------------------------- */

/**
 * Whether a store may use a capability.
 *
 * Core capabilities are always yes. Otherwise this trusts the grant the server
 * wrote into `enabledModules` at checkout or trial start, falling back to the
 * store's tier when that column has never been filled in — a store that has
 * paid must not look half-locked in the UI because of a stale row.
 */
export const hasModule = (settings: StoreSettings | null | undefined, moduleId: string): boolean => {
    // The same order of precedence the server applies in
    // `s-back/src/services/entitlements.service.ts`:
    //
    //     core (included on every tier)
    //  OR an explicit Super Admin grant
    //  OR the trial, which unlocks everything
    //  OR the tier includes it
    //
    // It used to stop at the grant: `enabledModules` is written at checkout and
    // nowhere else, so a shop mid-trial, or one whose plan a Super Admin set by
    // hand, had an empty list and read as locked out of everything it was
    // paying for. And a grant of one capability shadowed the whole tier, so a
    // shop granted `books` lost Rooms. `/settings` now carries the tier (see
    // the settings controller), which is what makes the last two lines work.
    //
    // The server remains the authority: it owns the expiry and the grace days,
    // so this can be a shade generous and the 402 is the real answer.
    if (CORE_MODULES.includes(moduleId)) return true;

    const granted = settings?.enabledModules;
    if (Array.isArray(granted) && granted.includes(moduleId)) return true;

    const status = (settings as any)?.subscriptionStatus as string | undefined;
    if (status === 'trial') return true;
    if (status === 'canceled') return false;

    const planId = (settings as any)?.subscriptionPlan as string | undefined;
    return !!planId && modulesForPlan(planId).includes(moduleId);
};

/**
 * Sidebar / launcher page keys that live behind a paid capability. A page absent
 * from this map is always entitled. This static map is the fallback; the live
 * map comes from the Super Admin catalogue (each capability's "pages") and is
 * loaded at runtime via {@link setPageModules}.
 */
export const PAGE_MODULES: Record<string, string> = {
    books: MODULES.BOOKS,
    'sales-docs': MODULES.RECEIVABLES,
    lodge: MODULES.LODGE,
};

/** Catalog-driven page→module map loaded from the backend; null until loaded. */
let dynamicPageModules: Record<string, string> | null = null;

/** Install the live catalog page→module map (call once after fetching it). */
export const setPageModules = (map: Record<string, string> | null | undefined): void => {
    dynamicPageModules = map && typeof map === 'object' ? map : null;
};

/** Whether the current store may open a given page (core pages are always allowed). */
export const isPageEntitled = (settings: StoreSettings | null | undefined, page: string): boolean => {
    const map = dynamicPageModules || PAGE_MODULES;
    const moduleId = map[page];
    return !moduleId || hasModule(settings, moduleId);
};
