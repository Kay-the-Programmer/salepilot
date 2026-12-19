/**
 * The cost of ONE, however the shop buys it.
 *
 * Shops buy beer by the crate and sell it by the bottle, and the commonest
 * mistake in the app was the crate's price typed as the cost of one bottle.
 * These are the rules every cost field shares.
 */

const num = (v: unknown): number => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
    return Number.isFinite(n) ? n : 0;
};

/** What one costs out of a crate, or 0 until both numbers make sense. */
export const unitCostOf = (cratePrice: unknown, perCrate: unknown): number => {
    const price = num(cratePrice), units = Math.floor(num(perCrate));
    return price > 0 && units > 1 ? Math.round((price / units) * 10000) / 10000 : 0;
};

/** One costs more than it sells for: nearly always a crate's price in the wrong box. */
export const costsTooMuch = (cost: unknown, sellingPrice: unknown): boolean =>
    num(sellingPrice) > 0 && num(cost) > num(sellingPrice) + 0.004;

/**
 * Was this product's cost worked out from its saved crate price? A cost typed
 * or received since then no longer matches it, and showing the old crate
 * price as the source of the new cost would be wrong.
 */
export const costCameFromCrate = (p: { cartonPrice?: unknown; unitsPerCarton?: unknown; costPrice?: unknown }): boolean => {
    const each = unitCostOf(p.cartonPrice, p.unitsPerCarton);
    return each > 0 && Math.abs(each - num(p.costPrice)) <= Math.max(0.01, each * 0.02);
};

/** What is missing from a half-filled crate, in the owner's words; null when fine. */
export const crateProblem = (cratePrice: unknown, perCrate: unknown): string | null => {
    const price = num(cratePrice) > 0, units = num(perCrate) > 1;
    if (price === units) return null;
    return price
        ? 'Enter how many are in one crate, so the cost of one can be worked out.'
        : 'Enter the price of the whole crate, or switch to "One at a time".';
};
