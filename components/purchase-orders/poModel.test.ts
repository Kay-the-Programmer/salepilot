import { describe, it, expect } from 'vitest';
import { computePoTotals } from './poModel';

describe('computePoTotals', () => {
    it('rounds each figure to the cent, as the server does', () => {
        // 3 x 33.335 = 100.005, and 16% of the rounded K100.01.
        const items = [{ quantity: 3, costPrice: 33.335 }] as never;
        expect(computePoTotals(items, 10.004, 16)).toEqual({ subtotal: 100.01, tax: 16, total: 126.01, units: 3 });
    });

    it('is nothing for an empty order', () => {
        expect(computePoTotals([])).toEqual({ subtotal: 0, tax: 0, total: 0, units: 0 });
    });
});
