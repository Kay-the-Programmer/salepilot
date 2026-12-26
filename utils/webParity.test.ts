import { describe, expect, it } from 'vitest';
import { MODULES, PLAN_MODULES } from './entitlements';
import { ROLE_PERMISSIONS } from './rbac';
import { taxLabel } from './receiptEscPos';
import { refundMethodsFor } from './refund';
import type { StoreSettings } from '../types';

const settings = { taxRate: 16, pricesIncludeTax: false } as unknown as StoreSettings;

describe('the tax line on the till', () => {
    it('names the rate only when the whole basket carried it', () => {
        expect(taxLabel({ subtotal: 100, discount: 0, tax: 16 }, settings)).toBe('Tax (16%)');
        expect(taxLabel({ subtotal: 100, discount: 50, tax: 8 }, settings)).toBe('Tax (16%)');
        expect(taxLabel({ subtotal: 100, discount: 0, tax: 8 }, settings)).toBe('Tax');
    });
    it('says so when the price already held it', () => {
        expect(taxLabel({ subtotal: 100, discount: 0, tax: 16 }, { ...settings, pricesIncludeTax: true }))
            .toBe('Includes tax (16%)');
    });
});

describe('how a refund can be given back', () => {
    const values = (sale: Parameters<typeof refundMethodsFor>[0], credit = true) =>
        refundMethodsFor(sale, credit).map(m => m.value);
    it('comes off the debt first when nothing has been paid', () => {
        expect(values({ customerId: 'c1', total: 100, amountPaid: 0 })[0]).toBe('on_account');
    });
    it('offers the debt second when part has been paid', () => {
        expect(values({ customerId: 'c1', total: 100, amountPaid: 40 }))
            .toEqual(['original_method', 'cash', 'on_account', 'store_credit']);
    });
    it('needs a customer for anything but money', () => {
        expect(values({ total: 100, amountPaid: 100 })).toEqual(['original_method', 'cash']);
        expect(values({ customerId: 'c1', total: 100, amountPaid: 100 }, false)).toEqual(['original_method', 'cash']);
    });
});

describe('the fallback lists match the server', () => {
    it('Shop and Branches both include rooms and guest ordering', () => {
        for (const id of ['plan_pro', 'plan_enterprise']) {
            expect(PLAN_MODULES[id]).toContain(MODULES.LODGE);
            expect(PLAN_MODULES[id]).toContain(MODULES.GUEST_ORDERING);
        }
        expect(PLAN_MODULES.plan_basic).not.toContain(MODULES.LODGE);
    });
    it('a cashier opens their own drawer; only a manager sees the rest', () => {
        expect(ROLE_PERMISSIONS.staff).toContain('cash:operate');
        expect(ROLE_PERMISSIONS.staff).not.toContain('cash:manage');
        expect(ROLE_PERMISSIONS.admin).toEqual(expect.arrayContaining(['cash:operate', 'cash:manage', 'override:authorize']));
    });
});
