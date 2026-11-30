import { describe, it, expect } from 'vitest';
import {
    MODULES, CORE_MODULES, PLAN_LIMITS, PLAN_MODULES, PLAN_NAMES,
    limitsForPlan, withinLimit, describeLimit, planName, cheapestPlanWith,
    hasModule, isPageEntitled, PAGE_MODULES, setPageModules,
} from './entitlements';
import type { StoreSettings } from '../types';

/**
 * This file is a mirror of the server's tier table
 * (`s-back/src/services/plans.ts`), and a mirror that drifts is worse than no
 * mirror: the UI would lock a capability the shop has paid for, or offer one it
 * has not. These tests pin the numbers and the sets, so a change on the server
 * that is not copied here fails loudly. The pricing itself is argued in
 * `PRICING.md`.
 */

const settings = (enabledModules?: string[], subscriptionPlan?: string) =>
    ({ enabledModules, subscriptionPlan } as unknown as StoreSettings);

describe('tier table mirror', () => {
    it('names the three tiers the way the pricing page does', () => {
        expect(PLAN_NAMES).toEqual({
            plan_basic: 'Till',
            plan_pro: 'Shop',
            plan_enterprise: 'Branches',
        });
        expect(planName('plan_pro')).toBe('Shop');
        // An unknown or missing plan reads as the entry tier rather than blank.
        expect(planName(undefined)).toBe('Till');
        expect(planName('plan_made_up')).toBe('Till');
    });

    it('mirrors the seat ceilings — the one capacity dial left', () => {
        expect(PLAN_LIMITS.plan_basic.seats).toBe(3);
        expect(PLAN_LIMITS.plan_pro.seats).toBe(8);
        expect(PLAN_LIMITS.plan_enterprise.seats).toBe(-1);
    });

    it('leaves products and shops uncapped on every tier', () => {
        // The product cap punished SKU-heavy trades and fired during catalogue
        // import; the shops cap double-charged owners already paying per shop.
        for (const id of Object.keys(PLAN_LIMITS)) {
            expect(PLAN_LIMITS[id].products).toBe(-1);
            expect(PLAN_LIMITS[id].stores).toBe(-1);
        }
    });

    it('meters AI per tier rather than gating it', () => {
        expect(PLAN_LIMITS.plan_basic.aiRequests).toBe(100);
        expect(PLAN_LIMITS.plan_pro.aiRequests).toBe(1000);
        expect(PLAN_LIMITS.plan_enterprise.aiRequests).toBe(5000);
        // Metered, not gated: every tier includes it.
        for (const id of Object.keys(PLAN_MODULES)) {
            expect(PLAN_MODULES[id]).toContain(MODULES.AI_ASSISTANT);
        }
    });

    it('is a ladder: each tier includes everything below it, and more', () => {
        const [till, shop, branches] = [
            PLAN_MODULES.plan_basic, PLAN_MODULES.plan_pro, PLAN_MODULES.plan_enterprise,
        ];
        expect(till.length).toBeLessThan(shop.length);
        expect(shop.length).toBeLessThan(branches.length);
        for (const m of till) expect(shop).toContain(m);
        for (const m of shop) expect(branches).toContain(m);
    });

    it('puts the books, receivables, reorder and SMS on Shop, not Till', () => {
        for (const m of [MODULES.BOOKS, MODULES.RECEIVABLES, MODULES.AUTO_REORDER, MODULES.SMS_MESSAGING]) {
            expect(PLAN_MODULES.plan_basic).not.toContain(m);
            expect(PLAN_MODULES.plan_pro).toContain(m);
            expect(cheapestPlanWith(m)).toBe('plan_pro');
        }
        expect(cheapestPlanWith(MODULES.MULTI_SHOP)).toBe('plan_enterprise');
    });

    it('puts a lodge’s rooms on Branches only', () => {
        // Unlike a bar's open bill — which is core, because it IS ringing up a
        // sale — rooms ship a booking layer: availability across dates, and one
        // room never let twice. That is a job of its own, so it is gated.
        expect(PLAN_MODULES.plan_basic).not.toContain(MODULES.LODGE);
        expect(PLAN_MODULES.plan_pro).not.toContain(MODULES.LODGE);
        expect(PLAN_MODULES.plan_enterprise).toContain(MODULES.LODGE);
        expect(cheapestPlanWith(MODULES.LODGE)).toBe('plan_enterprise');
        expect(CORE_MODULES).not.toContain(MODULES.LODGE);
    });

    it('treats a limit of -1 as unlimited', () => {
        expect(withinLimit(3, 3)).toBe(false);
        expect(withinLimit(2, 3)).toBe(true);
        expect(withinLimit(99999, -1)).toBe(true);
        expect(describeLimit(-1)).toBe('unlimited');
        expect(describeLimit(8)).toBe('8');
    });

    it('falls back to the entry tier for an unknown plan', () => {
        expect(limitsForPlan('plan_made_up')).toEqual(PLAN_LIMITS.plan_basic);
        expect(limitsForPlan(null)).toEqual(PLAN_LIMITS.plan_basic);
    });
});

describe('capability checks', () => {
    it('always allows a core capability, whatever the store holds', () => {
        for (const id of CORE_MODULES) {
            expect(hasModule(settings([]), id)).toBe(true);
            expect(hasModule(null, id)).toBe(true);
        }
    });

    it('never treats the retired add-ons as something to buy', () => {
        // Each of these was once sold separately. Charging for importing a
        // catalogue, adding a cashier, accepting mobile money or seeing a true
        // margin all gated the thing a shop is paying for in the first place.
        for (const id of [MODULES.QUICK_IMPORT, MODULES.TEAM_MEMBERS, MODULES.PAYMENT_GATEWAY,
            MODULES.ADVANCED_REPORTS, MODULES.UNLIMITED_PRODUCTS, MODULES.WHATSAPP_MESSAGING]) {
            expect(CORE_MODULES).toContain(id);
        }
        // Not core: off sale, because the Marketing Suite is not in the launcher.
        expect(CORE_MODULES).not.toContain(MODULES.SOCIAL_MARKETING);
    });

    it('honours the grant the server wrote at checkout', () => {
        expect(hasModule(settings(['books']), MODULES.BOOKS)).toBe(true);
        expect(hasModule(settings(['books']), MODULES.RECEIVABLES)).toBe(false);
    });

    it('falls back to the tier when the grant column was never filled in', () => {
        // A store repaired or created by some other path has no grant written.
        // Showing it as locked while it is paying for Shop would be the worse
        // bug, so the tier answers instead.
        expect(hasModule(settings(undefined, 'plan_pro'), MODULES.BOOKS)).toBe(true);
        expect(hasModule(settings([], 'plan_pro'), MODULES.BOOKS)).toBe(true);
        expect(hasModule(settings(undefined, 'plan_basic'), MODULES.BOOKS)).toBe(false);
        expect(hasModule(settings(undefined, undefined), MODULES.BOOKS)).toBe(false);
    });
});

describe('page gating', () => {
    it('locks only the apps that are genuinely paid for', () => {
        expect(PAGE_MODULES).toEqual({
            books: MODULES.BOOKS,
            'sales-docs': MODULES.RECEIVABLES,
            lodge: MODULES.LODGE,
        });
    });

    it('lets a Shop store open the Books app and a Till store not', () => {
        setPageModules(null);
        expect(isPageEntitled(settings(['books']), 'books')).toBe(true);
        expect(isPageEntitled(settings([]), 'books')).toBe(false);
        // Ringing up a sale and seeing stock are never behind a capability.
        for (const page of ['pos', 'inv', 'dash', 'crm', 'procure', 'config', 'menu']) {
            expect(isPageEntitled(settings([]), page)).toBe(true);
        }
    });

    it('prefers the live catalogue map once it is installed', () => {
        setPageModules({ books: MODULES.BOOKS, 'sales-docs': MODULES.RECEIVABLES, extra: MODULES.MULTI_SHOP });
        expect(isPageEntitled(settings([]), 'extra')).toBe(false);
        expect(isPageEntitled(settings([MODULES.MULTI_SHOP]), 'extra')).toBe(true);
        setPageModules(null);
    });
});
