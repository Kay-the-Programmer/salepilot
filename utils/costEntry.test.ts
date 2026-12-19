import { describe, expect, it } from 'vitest';
import { costCameFromCrate, costsTooMuch, crateProblem, unitCostOf } from './costEntry';

describe('the cost of one', () => {
    it('is the crate divided by what is in it', () => {
        expect(unitCostOf('200', '24')).toBe(8.3333);
        expect(unitCostOf(240, 24)).toBe(10);
    });
    it('waits until both numbers make sense', () => {
        expect(unitCostOf('200', '')).toBe(0);
        expect(unitCostOf('', '24')).toBe(0);
        expect(unitCostOf('200', '1')).toBe(0);
    });
    it('spots a crate price typed as the cost of one', () => {
        expect(costsTooMuch('200', '15')).toBe(true);
        expect(costsTooMuch('10', '15')).toBe(false);
        expect(costsTooMuch('15', '15')).toBe(false);
        // Not priced yet: nothing to compare with.
        expect(costsTooMuch('200', '')).toBe(false);
    });
    it('only shows a crate price that still explains the cost', () => {
        expect(costCameFromCrate({ cartonPrice: 200, unitsPerCarton: 24, costPrice: 8.33 })).toBe(true);
        expect(costCameFromCrate({ cartonPrice: 200, unitsPerCarton: 24, costPrice: 11 })).toBe(false);
        expect(costCameFromCrate({ unitsPerCarton: 24, costPrice: 11 })).toBe(false);
    });
    it('says what is missing from a half-filled crate', () => {
        expect(crateProblem('200', '')).toMatch(/how many/);
        expect(crateProblem('', '24')).toMatch(/price of the whole crate/);
        expect(crateProblem('', '')).toBeNull();
        expect(crateProblem('200', '24')).toBeNull();
    });
});
