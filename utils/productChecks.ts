/**
 * Catching stock mistakes while they are being typed.
 *
 * A wrong cost, an extra zero or a product entered twice costs nothing to fix
 * on this screen and a lot to fix after a week of sales. These are the rules
 * every way of entering stock shares: the product form, the stock sheet, a
 * quick price change, a bulk price change, the CSV import and the list.
 *
 * Fixed rules only, no guessing: the same numbers always give the same answer.
 *
 *   stop  cannot be right, or the server would refuse it. Must be changed.
 *   ask   probably a slip. Saves only once somebody says it is right.
 *   tip   worth knowing. Never in the way.
 */
import type { Product, StoreSettings } from '../types';
import { isCounted, kindOf } from './itemKind';
import { costsTooMuch } from './costEntry';
import { formatCurrency } from './currency';

export type CheckLevel = 'stop' | 'ask' | 'tip';
/** Which part of the screen a check belongs beside. */
export type CheckField = 'name' | 'barcode' | 'sku' | 'price' | 'stock';

export type CheckAction =
    | { type: 'patch'; patch: Partial<Product> }
    | { type: 'crate' }                       // the cost typed was for a whole crate
    | { type: 'open'; productId: string }     // the product already exists
    | { type: 'quantity'; value: number }
    | { type: 'cartons'; value: number }
    | { type: 'reason'; value: string }
    | { type: 'unlink' }                      // not part of that purchase order
    | { type: 'cost' };                       // open the cost editor

export interface CheckFix { label: string; action: CheckAction }

export interface Check {
    /** The rule plus the numbers it looked at, so changing a number asks again. */
    key: string;
    id: string;
    level: CheckLevel;
    field: CheckField;
    text: string;
    fixes?: CheckFix[];
}

const num = (v: unknown): number => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
    return Number.isFinite(n) ? n : 0;
};
const cents = (n: number) => Math.round(n * 100) / 100;
const same = (a: unknown, b: unknown) => Math.abs(num(a) - num(b)) < 0.005;
const digits = (v: unknown) => String(v ?? '').replace(/\s/g, '');

/** Selling for this many times the cost is usually a zero too many. */
const TOO_MANY_TIMES = 10;
/** A price that moves this many times over in one edit is worth a second look. */
const BIG_JUMP = 3;
const THIN_MARGIN = 0.05;
/** Nobody has this many of one thing; it is a barcode in the wrong box. */
const NOT_A_COUNT = 100_000;

/* ----------------------------------------------------------- the same item? */

const tokens = (name: string): string[] =>
    name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        // "500 ml" and "500ml" are the same size; "1.5l" is not "15l".
        .replace(/(\d)\s+(ml|cl|l|ltr|g|kg|mg|cm|mm|m|pcs|pk)\b/g, '$1$2')
        .replace(/(\d)[.,](\d)/g, '$1_$2')
        .split(/[^\p{L}\p{N}_]+/u).filter(Boolean);

/** Two names with the same key are the same product, whatever the word order. */
export const nameKey = (name: string): string => tokens(name).sort().join(' ');

const oneLetterApart = (a: string, b: string): boolean => {
    if (Math.abs(a.length - b.length) > 1 || a === b) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
    const [short, long] = a.length < b.length ? [a, b] : [b, a];
    return short.slice(i) === long.slice(i + 1);
};

/** 'same' for the same words, 'close' for one long word a single letter off. */
export const compareNames = (a: string, b: string): 'same' | 'close' | null => {
    const ta = tokens(a), tb = tokens(b);
    if (!ta.length || !tb.length) return null;
    if (ta.join('') === tb.join('') || [...ta].sort().join(' ') === [...tb].sort().join(' ')) return 'same';
    if (ta.length !== tb.length) return null;
    const off = ta.map((t, i) => [t, tb[i]]).filter(([x, y]) => x !== y);
    // Only long words with no digits: "M" and "L", "300ml" and "500ml" are real differences.
    return off.length === 1 && off[0].every(t => t.length >= 5 && !/\d/.test(t)) && oneLetterApart(off[0][0], off[0][1])
        ? 'close' : null;
};

export const sameFamily = (a: Partial<Product>, b: Partial<Product>) =>
    !!a.variantGroupId && a.variantGroupId === b.variantGroupId;

/* ------------------------------------------------------- price against cost */

type Priced = Pick<Product, 'price'> & Partial<Product>;

/**
 * Is this price sensible for this cost, and for what it was before?
 * `before` given means an edit: something already on record and not touched is
 * a tip, because the person came to change something else.
 */
export const checkPrice = (p: Priced, settings: StoreSettings, before?: Priced | null): Check[] => {
    const kind = kindOf(p as Product);
    if (kind === 'ingredient') return [];
    const money = (n: number) => formatCurrency(n, settings);
    const price = num(p.price), cost = num(p.costPrice);
    const priceMoved = !before || !same(price, before.price);
    const costMoved = !before || !same(cost, before.costPrice);
    const level: CheckLevel = priceMoved || costMoved ? 'ask' : 'tip';
    const key = (id: string) => `${id}:${price}:${cost}`;
    const counted = isCounted(p as Product);
    const each = p.unitOfMeasure === 'kg' ? 'kg' : 'one';
    const out: Check[] = [];

    if (price < 0 || cost < 0) {
        return [{ key: key('negative'), id: 'negative', level: 'stop', field: 'price', text: 'A price or a cost cannot be below zero.' }];
    }
    if (costsTooMuch(cost, price)) {
        out.push({
            key: key('loss'), id: 'loss', level, field: 'price',
            text: `You pay ${money(cost)} for ${each} and sell it for ${money(price)}. You would lose ${money(cost - price)} every time.`,
            fixes: counted && p.unitOfMeasure !== 'kg'
                ? [{ label: `${money(cost)} is for a whole crate`, action: { type: 'crate' } }] : undefined,
        });
        return out;
    }
    // A plate or a cocktail can honestly sell for many times its ingredients.
    if (counted && cost > 0 && price >= cost * TOO_MANY_TIMES) {
        const less = cents(price / 10);
        out.push({
            key: key('extra-zero'), id: 'extra-zero', level, field: 'price',
            text: `${money(price)} is ${Math.round(price / cost)} times what you pay (${money(cost)}). Is there an extra zero?`,
            fixes: less > cost ? [{ label: `Make it ${money(less)}`, action: { type: 'patch', patch: { price: less } } }] : undefined,
        });
        return out;
    }
    // Getting here means the new figures make sense together. If the old ones did
    // not, the big change is the correction, and asking about it is noise.
    const oldPrice = num(before?.price), oldCost = num(before?.costPrice);
    const correcting = costsTooMuch(oldCost, oldPrice) || (counted && oldCost > 0 && oldPrice >= oldCost * TOO_MANY_TIMES);
    if (before && !correcting) {
        const jump = (from: number, to: number) => from > 0 && to > 0 && (to >= from * BIG_JUMP || to <= from / BIG_JUMP);
        if (priceMoved && jump(num(before.price), price)) {
            out.push({
                key: key('price-jump'), id: 'price-jump', level: 'ask', field: 'price',
                text: `The price goes from ${money(num(before.price))} to ${money(price)}. That is a big change.`,
                fixes: [{ label: `Keep ${money(num(before.price))}`, action: { type: 'patch', patch: { price: num(before.price) } } }],
            });
        } else if (costMoved && jump(num(before.costPrice), cost)) {
            out.push({
                key: key('cost-jump'), id: 'cost-jump', level: 'ask', field: 'price',
                text: `The cost goes from ${money(num(before.costPrice))} to ${money(cost)}. Is that the cost of ONE?`,
            });
        }
    }
    if (price > 0 && cost > 0 && (price - cost) / price < THIN_MARGIN) {
        out.push({
            key: key('thin'), id: 'thin', level: 'tip', field: 'price',
            text: price - cost < 0.005 ? 'You sell it for what you paid, so you make nothing on it.' : `You make only ${money(price - cost)} on each.`,
        });
    }
    if (counted && price > 0 && !(cost > 0)) {
        out.push({ key: key('no-cost'), id: 'no-cost', level: 'tip', field: 'price', text: 'Without a cost, your reports cannot tell you the profit on this.' });
    }
    if (!(price > 0)) {
        out.push({ key: key('no-price'), id: 'no-price', level: 'tip', field: 'price', text: 'No selling price yet, so it stays off the till until you add one.' });
    }
    return out;
};

/* ------------------------------------------------------- the whole product */

export interface ProductCheckContext {
    settings: StoreSettings;
    /** Everything already in the shop, archived items included. */
    products: Product[];
    /** The saved product, when editing. */
    before?: Product | null;
}

/** Everything worth saying about a product before it is saved, in screen order. */
export const checkProduct = (p: Omit<Product, 'id'> & { id?: string }, { settings, products, before }: ProductCheckContext): Check[] => {
    const out: Check[] = [];
    const isNew = !before?.id;
    const name = (p.name || '').trim();
    const barcode = digits(p.barcode);
    const sku = (p.sku || '').trim();
    const others = products.filter(o => o.id !== before?.id);
    const openFix = (o: Product): CheckFix[] => [{ label: isNew ? 'Add stock to that one' : 'Open that one', action: { type: 'open', productId: o.id } }];
    const archived = (o: Product) => (o.status === 'archived' ? ' (archived)' : '');

    if (/^\d{8,14}$/.test(name.replace(/\s/g, ''))) {
        out.push({
            key: `name-is-barcode:${name}`, id: 'name-is-barcode', level: 'ask', field: 'name',
            text: 'The name is only numbers. Is it the barcode?',
            fixes: barcode ? undefined : [{ label: 'Move it to the barcode', action: { type: 'patch', patch: { name: '', barcode: name.replace(/\s/g, '') } } }],
        });
    }

    const barcodeTwin = barcode ? others.find(o => digits(o.barcode) === barcode) : undefined;
    if (barcodeTwin) {
        out.push({
            key: `barcode-taken:${barcode}`, id: 'barcode-taken', level: 'stop', field: 'barcode',
            text: `This barcode is already on “${barcodeTwin.name}”${archived(barcodeTwin)}.`, fixes: openFix(barcodeTwin),
        });
    } else if (name && (isNew || name !== (before?.name || '').trim())) {
        // Asked when the name is new; an old pair is on the list's "Needs a look".
        const live = others.filter(o => !sameFamily(o, p));
        const twin = live.find(o => compareNames(o.name, name) === 'same');
        const close = twin ? undefined : live.find(o => compareNames(o.name, name) === 'close');
        if (twin) out.push({
            key: `same-name:${nameKey(name)}`, id: 'same-name', level: 'ask', field: 'name',
            text: `You already have “${twin.name}”${archived(twin)}. Two of the same item split your stock count.`, fixes: openFix(twin),
        });
        else if (close) out.push({
            key: `close-name:${nameKey(name)}`, id: 'close-name', level: 'tip', field: 'name',
            text: `You also have “${close.name}”${archived(close)}. Is it the same thing?`, fixes: openFix(close),
        });
    }

    const skuTwin = sku ? others.find(o => (o.sku || '').trim().toLowerCase() === sku.toLowerCase()) : undefined;
    if (skuTwin) out.push({
        key: `sku-taken:${sku}`, id: 'sku-taken', level: 'stop', field: 'sku',
        text: `“${skuTwin.name}” already uses the SKU ${sku}. Each product needs its own.`,
    });

    out.push(...checkPrice(p, settings, before));

    // Opening stock is typed once; after that it moves through the stock sheet.
    if (isNew && isCounted(p as Product)) out.push(...checkCount(num(p.stock), p.unitOfMeasure === 'kg', barcode, !p.barcode));
    return out;
};

const checkCount = (stock: number, kg: boolean, barcode: string, barcodeFree: boolean): Check[] => {
    if (stock < 0) return [{ key: `stock-negative:${stock}`, id: 'stock-negative', level: 'stop', field: 'stock', text: 'You cannot have less than none in stock.' }];
    if (stock >= NOT_A_COUNT || (barcode.length >= 4 && String(stock) === barcode)) {
        const looksLikeCode = String(stock).length >= 8;
        return [{
            key: `stock-barcode:${stock}`, id: 'stock-barcode', level: 'ask', field: 'stock',
            text: `${stock.toLocaleString()} in stock? That looks like a barcode in the wrong box.`,
            fixes: [barcodeFree && looksLikeCode
                ? { label: 'Move it to the barcode', action: { type: 'patch', patch: { stock: 0, barcode: String(stock) } } }
                : { label: 'Clear it', action: { type: 'patch', patch: { stock: 0 } } }],
        }];
    }
    if (!kg && !Number.isInteger(stock)) return [{
        key: `stock-fraction:${stock}`, id: 'stock-fraction', level: 'stop', field: 'stock',
        text: `You sell this one at a time, so you cannot have ${stock}.`,
        fixes: [{ label: 'I sell it by weight (kg)', action: { type: 'patch', patch: { unitOfMeasure: 'kg' } } }],
    }];
    return [];
};

/* ---------------------------------------------------------- moving stock */

export interface StockMove {
    product: Product;
    /** in = adds, out = takes away, set = this is the count. */
    direction: 'in' | 'out' | 'set';
    reason: string;
    /** Always positive, in units (or kg). */
    quantity: number;
    byCarton?: boolean;
    /** Left to come on the purchase order this delivery is booked against. */
    outstanding?: number;
    threshold: number;
    settings: StoreSettings;
}

export const checkStockMove = ({ product, direction, reason, quantity, byCarton, outstanding, threshold, settings }: StockMove): Check[] => {
    const kg = product.unitOfMeasure === 'kg';
    const unit = kg ? ' kg' : '';
    const have = num(product.stock), cost = num(product.costPrice);
    const money = (n: number) => formatCurrency(n, settings);
    const show = (n: number) => `${(kg ? cents(n) : Math.round(n)).toLocaleString()}${unit}`;
    const make = (id: string, level: CheckLevel, text: string, fixes?: CheckFix[]): Check =>
        ({ key: `${id}:${direction}:${quantity}`, id, level, field: 'stock', text, fixes });

    if (quantity >= NOT_A_COUNT) return [make('move-barcode', 'ask', `${show(quantity)}? That looks like a barcode in the wrong box.`)];

    if (direction === 'out') {
        if (quantity <= have) return [];
        return [make('more-than-have', 'stop',
            have > 0 ? `You only have ${show(have)}, so you cannot take out ${show(quantity)}.` : 'The app says you have none left, so there is nothing to take out.',
            [
                ...(have > 0 ? [{ label: `Take out all ${show(have)}`, action: { type: 'quantity', value: have } as CheckAction }] : []),
                { label: 'The number is wrong: count it', action: { type: 'reason', value: 'Stock Count' } },
            ])];
    }

    if (direction === 'set') {
        const gap = cents(quantity - have);
        const big = Math.abs(gap) >= Math.max(kg ? 5 : 10, have * 0.5);
        if (gap < 0) {
            // A kitchen count always comes out lower: that is what was cooked.
            if (kindOf(product) === 'ingredient') return [];
            const worth = cost > 0 ? `, worth ${money(-gap * cost)}` : '';
            return big || quantity === 0
                ? [make('count-drop', 'ask', `That says ${show(-gap)} are missing${worth}. Count again if you are not sure.`)]
                : [];
        }
        if (gap > 0) return [make('count-rise', big ? 'ask' : 'tip',
            `That is ${show(gap)} more than the app has. If a delivery came in, record that instead so your costs stay right.`,
            [{ label: 'It was a delivery', action: { type: 'reason', value: 'Receiving Stock' } }])];
        return [];
    }

    const out: Check[] = [];
    if (outstanding !== undefined && quantity > outstanding) {
        // The server adds only what is still to come; the rest would vanish quietly.
        return [make('over-order', 'stop', `Only ${show(outstanding)} are left to come on this order. The rest would not be added.`, [
            { label: `Receive ${show(outstanding)}`, action: { type: 'quantity', value: outstanding } },
            { label: 'Not from this order', action: { type: 'unlink' } },
        ])];
    }
    if (reason === 'Receiving Stock') {
        const per = Math.floor(num(product.unitsPerCarton));
        const usual = Math.max(have, threshold * 4, 50);
        if (quantity > usual * 10) {
            out.push(make('huge-delivery', 'ask', `${show(quantity)} is far more than you usually hold. Is there an extra zero?`,
                quantity % 10 === 0 ? [{ label: `Make it ${show(quantity / 10)}`, action: { type: 'quantity', value: quantity / 10 } }] : undefined));
        } else if (!byCarton && !kg && per > 1 && quantity > 0 && quantity < per) {
            out.push(make('maybe-cartons', 'tip', `You buy this ${per} to a crate. Did you mean ${show(quantity)} crate${quantity === 1 ? '' : 's'}?`,
                [{ label: `${show(quantity)} crate${quantity === 1 ? '' : 's'} = ${show(quantity * per)}`, action: { type: 'cartons', value: quantity } }]));
        }
        if (!(cost > 0)) out.push(make('move-no-cost', 'tip', 'This product has no cost, so your profit will look too high.', [{ label: 'Add what it costs', action: { type: 'cost' } }]));
    }
    if (reason === 'Return') out.push(make('return-twice', 'tip', 'A refund at the till already puts the item back. Use this only if you did not refund it there.'));
    return out;
};

/* ------------------------------------------------- what is already recorded */

export type IssueId = 'loss' | 'extra-zero' | 'no-price' | 'no-cost' | 'duplicate' | 'negative';
export interface ProductIssue {
    id: IssueId;
    productId: string;
    /** Short enough for a list row. */
    text: string;
    fix: 'price' | 'cost' | 'open' | 'count';
    /** Set when somebody may fairly say "that is right". */
    dismissKey?: string;
}

export const ISSUE_LABEL: Record<IssueId, string> = {
    loss: 'sold at a loss',
    'extra-zero': 'price looks too high',
    duplicate: 'entered twice',
    'no-price': 'no selling price',
    'no-cost': 'no cost',
    negative: 'below zero',
};
/** Worst first: these lose money today. */
export const ISSUE_ORDER: IssueId[] = ['loss', 'extra-zero', 'duplicate', 'negative', 'no-price', 'no-cost'];
/** What the problem does to the shop, and so what to do about it. */
export const ISSUE_ADVICE: Record<IssueId, string> = {
    loss: 'You lose money every time this sells. Usually the cost of a whole crate was typed as the cost of one.',
    'extra-zero': 'Check the price before a customer is charged it.',
    duplicate: 'Sales and stock are being split between the two. If they are the same item, keep one.',
    'no-price': 'It stays off the till until it has a price.',
    'no-cost': 'Until it has one, your reports count the whole price as profit.',
    negative: 'More was sold than was ever recorded coming in. Count what is on the shelf.',
};

/** Marks these exact figures as looked at and right; change one and it is asked again. */
export const okKey = (id: IssueId, p: Pick<Product, 'id' | 'name' | 'price' | 'costPrice'>): string =>
    id === 'duplicate' ? `duplicate:${p.id}:${nameKey(p.name || '')}` : `${id}:${p.id}:${num(p.price)}:${num(p.costPrice)}`;

/** One problem on one product, for remembering that it was skipped. */
export const issueKey = (i: ProductIssue) => `${i.productId}:${i.id}`;

/**
 * The order to go through them: the one that was tapped, then worst first, with
 * what was skipped last time at the end. Of two that share a name only one is
 * listed, since settling it settles both.
 */
export const fixQueue = (issues: ReadonlyMap<string, ProductIssue>, startAt?: string, later: ReadonlySet<string> = new Set()): string[] => {
    const rank = (i: ProductIssue) => (i.productId === startAt ? -1 : ISSUE_ORDER.indexOf(i.id) + (later.has(issueKey(i)) ? 100 : 0));
    const seen = new Set<string>();
    return [...issues.values()]
        .sort((a, b) => rank(a) - rank(b))
        .filter(i => {
            const name = i.id === 'duplicate' ? i.dismissKey?.split(':').slice(2).join(':') : undefined;
            if (!name) return true;
            if (seen.has(name)) return false;
            seen.add(name);
            return true;
        })
        .map(i => i.productId);
};

/** The one thing most worth fixing on each product that needs it. */
export const productIssues = (products: Product[], settings: StoreSettings, dismissed: ReadonlySet<string> = new Set()): Map<string, ProductIssue> => {
    const live = products.filter(p => p.status !== 'archived' && kindOf(p) !== 'room');
    const byName = new Map<string, Product[]>();
    for (const p of live) {
        const k = nameKey(p.name || '');
        if (k) byName.set(k, [...(byName.get(k) ?? []), p]);
    }
    const issues = new Map<string, ProductIssue>();
    for (const p of live) {
        const found = new Set(checkPrice(p, settings, p).map(c => c.id));
        const twin = (byName.get(nameKey(p.name || '')) ?? []).find(o => o.id !== p.id && !sameFamily(o, p));
        const candidates: (ProductIssue | false)[] = [
            found.has('loss') && { id: 'loss', productId: p.id, text: `Costs ${formatCurrency(num(p.costPrice), settings)}, sells for ${formatCurrency(num(p.price), settings)}`, fix: 'price', dismissKey: okKey('loss', p) },
            found.has('extra-zero') && { id: 'extra-zero', productId: p.id, text: `Costs only ${formatCurrency(num(p.costPrice), settings)}. Extra zero in the price?`, fix: 'price', dismissKey: okKey('extra-zero', p) },
            !!twin && { id: 'duplicate', productId: p.id, text: 'Another product has the same name', fix: 'open', dismissKey: okKey('duplicate', p) },
            isCounted(p) && num(p.stock) < 0 && { id: 'negative', productId: p.id, text: `The app says ${num(p.stock)} in stock`, fix: 'count' },
            found.has('no-price') && { id: 'no-price', productId: p.id, text: 'No selling price, so not on the till', fix: 'price' },
            found.has('no-cost') && { id: 'no-cost', productId: p.id, text: 'No cost, so profit is unknown', fix: 'cost' },
        ];
        const first = candidates.find((c): c is ProductIssue => !!c && !(c.dismissKey && dismissed.has(c.dismissKey)));
        if (first) issues.set(p.id, first);
    }
    return issues;
};

/* --------------------------------------------------------------- many rows */

export interface RowWarning { row: number; name: string; text: string }

/** Rows of an import that would go in wrong. `rows` as the CSV reader gives them. */
export const checkImportRows = (rows: Record<string, string>[], settings: StoreSettings, products: Product[], updating = false): RowWarning[] => {
    const names = new Map<string, number>(), codes = new Map<string, number>();
    const warnings: RowWarning[] = [];
    // Read exactly as the server reads them (product-import.controller.ts).
    const n = (v?: string) => { const x = Number(String(v ?? '').trim().replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
    const byKey = new Map(products.map(o => [nameKey(o.name), o]));
    const byCode = new Map(products.filter(o => digits(o.barcode)).map(o => [digits(o.barcode), o]));
    rows.forEach((r, i) => {
        const row = i + 1, name = (r.name || '').trim();
        if (!name) return; // the server rejects it and says so
        const add = (text: string) => warnings.push({ row, name, text });
        const draft = {
            name, sku: '', description: '', imageUrls: [], status: 'active' as const, barcode: r.barcode,
            price: n(r.price), costPrice: n(r.costPrice), stock: n(r.stock),
            unitOfMeasure: (r.unitOfMeasure || '').trim().toLowerCase() === 'kg' ? 'kg' as const : 'unit' as const,
        };
        for (const c of checkProduct(draft, { settings, products: [], before: null })) if (c.level !== 'tip') add(c.text);

        const k = nameKey(name), code = digits(r.barcode);
        const isUpdate = (o: Product) => updating && (o.name.trim().toLowerCase() === name.toLowerCase()
            || (!!r.sku && (o.sku || '').trim().toLowerCase() === r.sku.trim().toLowerCase()));
        const sameName = byKey.get(k), sameCode = code ? byCode.get(code) : undefined;
        if (names.has(k)) add(`Same name as row ${names.get(k)}.`);
        // An exact match is the server's to skip or update; this one it would add again.
        else if (sameName && sameName.name.trim().toLowerCase() !== name.toLowerCase() && !isUpdate(sameName)) add(`You already have “${sameName.name}”.`);
        if (code && codes.has(code)) add(`Same barcode as row ${codes.get(code)}.`);
        else if (sameCode && !isUpdate(sameCode) && sameCode !== sameName) add(`Its barcode is already on “${sameCode.name}”.`);
        if (!names.has(k)) names.set(k, row);
        if (code && !codes.has(code)) codes.set(code, row);
    });
    return warnings;
};
