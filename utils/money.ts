/**
 * Reading and rounding amounts: the ONE place it is done, the same way as the
 * server (`s-back/src/utils/money.ts`), so a figure worked out here is the
 * figure the server stores.
 */

/** An amount as a finite number: numbers, strings from the API and half-typed boxes; anything else is 0. */
export const num = (v: unknown): number => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
    return Number.isFinite(n) ? n : 0;
};

/** To the nearest cent. */
export const round2 = (v: unknown): number => Math.round((num(v) + Number.EPSILON) * 100) / 100;
