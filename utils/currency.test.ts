import { describe, it, expect } from 'vitest';
import { formatCurrency, formatMoneyByCode, isCashMethod } from './currency';

const K = { currency: { symbol: 'K', code: 'ZMW', position: 'before' as const } };
const AFTER = { currency: { symbol: ' kr', code: 'SEK', position: 'after' as const } };

describe('formatCurrency', () => {
    it('groups with en-US regardless of the browser locale', () => {
        // The copies this replaced used toLocaleString(undefined), so the
        // same figure read "K1.234,56" for a German browser on one screen
        // and "K1,234.56" on the next.
        expect(formatCurrency(1234.56, K)).toBe('K1,234.56');
    });

    it('always shows two decimals for money a customer reads', () => {
        expect(formatCurrency(20, K)).toBe('K20.00');
        expect(formatCurrency(0, K)).toBe('K0.00');
    });

    it('puts the minus in front of the symbol, not between', () => {
        expect(formatCurrency(-20, K)).toBe('-K20.00');
    });

    it('honours a trailing symbol', () => {
        expect(formatCurrency(20, AFTER)).toBe('20.00 kr');
        expect(formatCurrency(-20, AFTER)).toBe('-20.00 kr');
    });

    it('renders without a symbol when settings have not loaded', () => {
        // Rather than inventing "$" for a Zambian shop, which is what two of
        // the copies did. This is also why PDF and CRM needed their own.
        expect(formatCurrency(1234.5, null)).toBe('1,234.50');
        expect(formatCurrency(1234.5, undefined)).toBe('1,234.50');
        expect(formatCurrency(1234.5, {})).toBe('1,234.50');
    });

    it('accepts the strings the API returns for decimals', () => {
        expect(formatCurrency('1234.5', K)).toBe('K1,234.50');
    });

    it('treats nonsense as zero rather than printing NaN', () => {
        expect(formatCurrency('abc', K)).toBe('K0.00');
        expect(formatCurrency(Infinity, K)).toBe('K0.00');
        expect(formatCurrency(null, K)).toBe('K0.00');
    });

    it('rounds for prose when asked, and only from a thousand up', () => {
        expect(formatCurrency(12400, K, { round: true })).toBe('K12,400');
        expect(formatCurrency(999.5, K, { round: true })).toBe('K999.5');
        expect(formatCurrency(20, K, { round: true })).toBe('K20');
        expect(formatCurrency(-12400, K, { round: true })).toBe('-K12,400');
    });
});

describe('formatMoneyByCode', () => {
    it('shows the pricing surfaces K99, not ZMW 99.00', () => {
        expect(formatMoneyByCode(99, 'ZMW')).toBe('K99');
    });

    it('falls back to the bare code for a currency with no known symbol', () => {
        expect(formatMoneyByCode(120, 'XAF')).toBe('XAF 120');
    });
});

describe('isCashMethod', () => {
    it('follows the configured id, so a renamed cash tender still takes cash', () => {
        const settings = { paymentMethods: [{ id: 'cash', name: 'Till Float' }] };
        expect(isCashMethod('Till Float', settings)).toBe(true);
    });

    it('falls back to the name for older rows', () => {
        expect(isCashMethod('CASH')).toBe(true);
        expect(isCashMethod('MTN')).toBe(false);
        expect(isCashMethod(null)).toBe(false);
    });
});
