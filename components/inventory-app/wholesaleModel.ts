import type { Product, SellPack } from '@/types';

/**
 * The decisions behind the Wholesale price list, kept out of the screen.
 *
 * A draft holds exactly what was typed, so a half-typed number is never
 * corrected under anybody's fingers. Nothing typed means no draft.
 */
export interface Draft { wholesale: string; units: string; pack: string }

const num = (v: unknown): number => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
    return Number.isFinite(n) ? n : 0;
};
const text = (v: unknown): string => (num(v) > 0 ? String(num(v)) : '');

/** The list edits one pack per product: the first. Others stay as they are. */
const firstPack = (p: Product): SellPack | undefined => p.sellPacks?.[0];

/** What the product has now. The size is suggested from the carton it is bought in. */
export const draftOf = (p: Product): Draft => ({
    wholesale: text(p.wholesalePrice),
    units: text(firstPack(p)?.units ?? (p.unitOfMeasure === 'kg' ? '' : p.unitsPerCarton)),
    pack: text(firstPack(p)?.price),
});

export const hasWholesale = (p: Product): boolean => num(p.wholesalePrice) > 0 || !!p.sellPacks?.length || !!p.priceTiers?.length;

export interface Change { id: string; wholesalePrice?: number | null; sellPacks?: SellPack[] }

/** What to send for this row: null when nothing changed. `problem` stops the save. */
export const changeOf = (p: Product, d: Draft): { change: Change | null; problem: string | null } => {
    const was = draftOf(p);
    const change: Change = { id: p.id };
    if (num(d.wholesale) !== num(was.wholesale)) change.wholesalePrice = num(d.wholesale) || null;

    if (num(d.units) !== num(was.units) || num(d.pack) !== num(was.pack)) {
        const rest = (p.sellPacks ?? []).slice(1);
        const old = firstPack(p);
        if (num(d.pack) > 0) {
            if (!(num(d.units) > 1)) return { change: null, problem: 'How many are in one carton?' };
            if (rest.some(k => num(k.units) === num(d.units))) return { change: null, problem: `There is already a pack of ${num(d.units)}.` };
            change.sellPacks = [{ name: old?.name || 'Carton', barcode: old?.barcode ?? null, units: num(d.units), price: num(d.pack) }, ...rest];
        } else if (old) {
            change.sellPacks = rest;
        }
        // A size with no price sells nothing: wait for the price.
    }
    return { change: change.wholesalePrice === undefined && !change.sellPacks ? null : change, problem: null };
};

/** Something worth saying about the prices typed. Said, never enforced. */
export const warningOf = (p: Product, d: Draft): string | null => {
    const cost = num(p.costPrice), shelf = num(p.price);
    const each = num(d.units) > 1 ? num(d.pack) / num(d.units) : 0;
    for (const [price, what] of [[num(d.wholesale), 'Wholesale price'], [each, 'Carton price']] as const) {
        if (!(price > 0)) continue;
        if (cost > 0 && price < cost - 0.005) return `${what} is below what you pay. You lose money.`;
        if (shelf > 0 && price >= shelf) return `${what} is not cheaper than your normal price.`;
    }
    return null;
};

/**
 * Fill the empty boxes at a percentage off the normal price. Never overwrites a
 * price, and never fills in one at or below cost: `skipped` says how many boxes
 * were left for the owner to decide.
 */
export const fillBlanks = (
    p: Product, d: Draft, off: { wholesale: number; pack: number },
): { draft: Draft; filled: number; skipped: number } => {
    const shelf = num(p.price), cost = num(p.costPrice);
    const next = { ...d };
    let filled = 0, skipped = 0;
    const at = (pct: number) => shelf * (1 - pct / 100);
    const ok = (unit: number) => unit > 0 && unit < shelf && !(cost > 0 && unit <= cost);

    if (shelf > 0 && off.wholesale > 0 && !num(d.wholesale)) {
        if (ok(at(off.wholesale))) { next.wholesale = String(Math.round(at(off.wholesale) * 100) / 100); filled++; } else skipped++;
    }
    if (shelf > 0 && off.pack > 0 && !num(d.pack) && num(d.units) > 1) {
        if (ok(at(off.pack))) { next.pack = String(Math.round(at(off.pack) * num(d.units) * 100) / 100); filled++; } else skipped++;
    }
    return { draft: next, filled, skipped };
};
