import { describe, it, expect } from 'vitest';
import type { Sale } from '../types';
import { refundForSale, splitRefund } from './refund';
import { fullAmountOfSale, saleNetOfRefunds, survivingFraction } from './revenue';

// Two at K100 plus 16% tax: K232, of which K100 was store credit. `/sales`
// sends the total with the credit and any refunds already taken off.
const sale = (more: Partial<Sale> & { deliveryFee?: number } = {}) => ({
    transactionId: 'S-1', timestamp: '2026-12-20T10:00:00.000Z', subtotal: 200, tax: 32, discount: 0,
    total: 132, storeCreditUsed: 100, refundStatus: 'none',
    cart: [{ productId: 'p', name: 'Widget', price: 100, quantity: 2, returnedQuantity: 0 }],
    ...more,
}) as unknown as Sale;
const halfBack = (more = {}) => sale({
    total: 16, originalTotal: 132, totalRefunded: 116,
    cart: [{ productId: 'p', name: 'Widget', price: 100, quantity: 2, returnedQuantity: 1 }] as never, ...more,
});

describe('a return on a sale partly paid with store credit', () => {
    it('gives the credit back in proportion', () => {
        expect(refundForSale(sale(), { p: 1 }, 16)).toMatchObject({ amount: 116, tax: 16, net: 100, storeCredit: 50, handBack: 66 });
    });

    it('is worth as much the second time', () => {
        // It used to be quoted at K16: what was left of the K132 paid in money.
        expect(refundForSale(halfBack(), { p: 1 }, 16)).toMatchObject({ amount: 116, storeCredit: 50, handBack: 66 });
    });

    it('never gives back more credit than the sale used', () => {
        expect(splitRefund(100, 100, 30, 29)).toEqual({ storeCredit: 1, handBack: 99 });
        expect(splitRefund(100, 100, 0, 0)).toEqual({ storeCredit: 0, handBack: 100 });
    });
});

describe('what a sale came to', () => {
    it('counts store credit and puts refunds back', () => {
        expect(fullAmountOfSale(sale())).toBe(232);
        expect(fullAmountOfSale(halfBack())).toBe(232);
        expect(fullAmountOfSale(halfBack({ originalTotal: undefined }))).toBe(232);
    });

    it('half the goods back leaves half the sale, delivery or not', () => {
        expect(survivingFraction(halfBack())).toBe(0.5);
        expect(survivingFraction(halfBack({ total: 36, originalTotal: 152, deliveryFee: 20 }))).toBe(0.5);
        expect(saleNetOfRefunds(halfBack())).toBe(100);
    });
});
