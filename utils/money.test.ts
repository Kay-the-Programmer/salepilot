import { describe, expect, it } from 'vitest';
import { num, round2 } from './money';

describe('money', () => {
    it('reads what the API and half-typed boxes send', () => {
        expect(num('12.50')).toBe(12.5);
        expect(num('4.')).toBe(4);
        for (const nothing of ['', null, undefined, 'abc', NaN, Infinity]) expect(num(nothing)).toBe(0);
    });
    it('rounds to the cent as the server does', () => {
        expect(round2(1.005)).toBe(1.01);
        expect(round2(0.1 + 0.2)).toBe(0.3);
        expect(round2('2.345')).toBe(2.35);
    });
});
