import { describe, expect, it } from 'vitest';
import type { Product, StoreSettings } from '../types';
import { checkImportRows, checkPrice, checkProduct, checkStockMove, compareNames, fixQueue, issueKey, okKey, productIssues, StockMove } from './productChecks';

const settings = { currency: { symbol: 'K', code: 'ZMW', position: 'before' }, lowStockThreshold: 5 } as unknown as StoreSettings;
const item = (over: Partial<Product> = {}): Product => ({
    id: 'p1', name: 'Mosi Lager 375ml', sku: 'S1', description: '', imageUrls: [], status: 'active',
    price: 15, costPrice: 10, stock: 20, unitOfMeasure: 'unit', ...over,
} as Product);
const draft = (over: Partial<Product> = {}) => { const { id: _id, ...d } = item({ sku: 'NEW', ...over }); return d; };
const ids = (cs: { id: string; level: string }[]) => cs.map(c => `${c.level}:${c.id}`);
const check = (over: Partial<Product>, products: Product[] = [], before?: Product) =>
    checkProduct(draft(over), { settings, products, before });

describe('the same item under another name', () => {
    it('sees through spacing, case and word order', () => {
        expect(compareNames('Coca Cola 500ml', 'cocacola 500 ML')).toBe('same');
        expect(compareNames('Rice White 5kg', 'white rice 5 kg')).toBe('same');
    });
    it('notices one wrong letter in a long word', () => {
        expect(compareNames('Colgate Toothpaste', 'Colgate Toothpast')).toBe('close');
    });
    it('keeps real differences apart', () => {
        expect(compareNames('Coke 300ml', 'Coke 500ml')).toBeNull();
        expect(compareNames('Coke 1.5l', 'Coke 15l')).toBeNull();
        expect(compareNames('Shirt M', 'Shirt L')).toBeNull();
        expect(compareNames('Fanta', 'Fanta Orange')).toBeNull();
        expect(compareNames('', '')).toBeNull();
    });
});

describe('price against cost', () => {
    it('says nothing about a normal price', () => expect(checkPrice(item(), settings)).toEqual([]));
    it('asks about a loss, and offers the crate', () => {
        const [c] = checkPrice(item({ costPrice: 200 }), settings);
        expect(`${c.level}:${c.id}`).toBe('ask:loss');
        expect(c.fixes![0].action).toEqual({ type: 'crate' });
    });
    it('does not offer a crate for weighed goods', () => {
        expect(checkPrice(item({ costPrice: 200, unitOfMeasure: 'kg' }), settings)[0].fixes).toBeUndefined();
    });
    it('spots an extra zero and offers the likely price', () => {
        const [c] = checkPrice(item({ price: 150 }), settings);
        expect(c.id).toBe('extra-zero');
        expect(c.fixes![0].action).toEqual({ type: 'patch', patch: { price: 15 } });
    });
    it('lets a dish sell for many times its ingredients', () => {
        expect(checkPrice(item({ price: 150, itemKind: 'made_to_order' }), settings)).toEqual([]);
    });
    it('asks about a price that jumps in one edit', () => {
        expect(ids(checkPrice(item({ price: 60 }), settings, item()))).toEqual(['ask:price-jump']);
        expect(ids(checkPrice(item({ price: 17 }), settings, item()))).toEqual([]);
    });
    it('only mentions an old loss when neither figure was touched', () => {
        const old = item({ costPrice: 200 });
        expect(ids(checkPrice(old, settings, old))).toEqual(['tip:loss']);
    });
    it('asks again once a number changes', () => {
        const a = checkPrice(item({ costPrice: 200 }), settings)[0].key;
        expect(checkPrice(item({ costPrice: 201 }), settings)[0].key).not.toBe(a);
    });
    it('reads figures the server sends as text', () => {
        expect(ids(checkPrice(item({ price: '9' as any, costPrice: '10.00' as any }), settings))).toEqual(['ask:loss']);
    });
    it('leaves ingredients alone: they have no price', () => {
        expect(checkPrice(item({ price: 0, itemKind: 'ingredient' }), settings)).toEqual([]);
    });
});

describe('a new product', () => {
    it('is quiet when nothing is wrong', () => expect(check({}, [item({ id: 'x', name: 'Bread' })])).toEqual([]));
    it('stops a barcode that belongs to another product', () => {
        const cs = check({ name: 'Beer', barcode: '600 123' }, [item({ id: 'x', barcode: '600123' })]);
        expect(ids(cs)).toEqual(['stop:barcode-taken']);
        expect(cs[0].fixes![0].action).toEqual({ type: 'open', productId: 'x' });
    });
    it('asks about a second product with the same name', () => {
        expect(ids(check({ name: 'mosi lager 375 ml' }, [item({ id: 'x' })]))).toEqual(['ask:same-name']);
    });
    it('does not mistake sizes of one product for copies', () => {
        expect(check({ variantGroupId: 'g' }, [item({ id: 'x', variantGroupId: 'g' })])).toEqual([]);
    });
    it('moves a barcode typed as the stock count', () => {
        const [c] = check({ stock: 6001234567890 });
        expect(c.fixes![0].action).toEqual({ type: 'patch', patch: { stock: 0, barcode: '6001234567890' } });
    });
    it('will not have half a bottle, but will have half a kilo', () => {
        expect(ids(check({ stock: 2.5 }))).toEqual(['stop:stock-fraction']);
        expect(check({ stock: 2.5, unitOfMeasure: 'kg' })).toEqual([]);
    });
    it('stops a SKU in use', () => expect(ids(check({ name: 'Soap', sku: 's1' }, [item({ id: 'x' })]))).toEqual(['stop:sku-taken']));
});

describe('editing a product', () => {
    it('does not compare it with itself', () => expect(check({ sku: 'S1' }, [item()], item())).toEqual([]));
    it('does not nag about a name that was already there', () => {
        expect(check({ sku: 'S1' }, [item(), item({ id: 'x', sku: 'S2' })], item())).toEqual([]);
    });
    it('ignores stock, which moves elsewhere', () => {
        const odd = item({ stock: 2.5 });
        expect(check({ sku: 'S1', stock: 2.5 }, [odd], odd)).toEqual([]);
    });
});

describe('moving stock', () => {
    const move = (over: Partial<StockMove>) => checkStockMove({
        product: item(), direction: 'in', reason: 'Receiving Stock', quantity: 24, threshold: 5, settings, ...over,
    });
    it('is quiet for an ordinary delivery', () => expect(move({})).toEqual([]));
    it('will not take out more than there is', () => {
        const [c] = move({ direction: 'out', reason: 'Damaged Goods', quantity: 25 });
        expect(c.level).toBe('stop');
        expect(c.fixes!.map(f => f.action)).toEqual([{ type: 'quantity', value: 20 }, { type: 'reason', value: 'Stock Count' }]);
    });
    it('offers nothing to take out when there is none', () => {
        expect(move({ product: item({ stock: 0 }), direction: 'out', quantity: 1 })[0].fixes).toHaveLength(1);
    });
    it('stops a delivery bigger than its order', () => expect(ids(move({ outstanding: 12 }))).toEqual(['stop:over-order']));
    it('wonders whether 5 meant 5 crates', () => {
        const [c] = move({ product: item({ unitsPerCarton: 24 }), quantity: 5 });
        expect(c.fixes![0]).toEqual({ label: '5 crates = 120', action: { type: 'cartons', value: 5 } });
        expect(move({ product: item({ unitsPerCarton: 24 }), quantity: 120, byCarton: true })).toEqual([]);
    });
    it('asks about a delivery far beyond the usual', () => {
        expect(move({ quantity: 2400 })[0].fixes![0].action).toEqual({ type: 'quantity', value: 240 });
    });
    it('asks before a count wipes out a lot, and says what it is worth', () => {
        const [c] = move({ direction: 'set', reason: 'Stock Count', quantity: 2 });
        expect(c.level).toBe('ask');
        expect(c.text).toMatch(/18 are missing, worth K\s?180/);
        expect(move({ direction: 'set', reason: 'Stock Count', quantity: 18 })).toEqual([]);
    });
    it('expects a kitchen count to come out lower', () => {
        expect(move({ product: item({ itemKind: 'ingredient' }), direction: 'set', quantity: 2 })).toEqual([]);
    });
    it('suggests a delivery when a count comes out higher', () => {
        expect(ids(move({ direction: 'set', quantity: 23 }))).toEqual(['tip:count-rise']);
        expect(ids(move({ direction: 'set', quantity: 90 }))).toEqual(['ask:count-rise']);
    });
});

describe('what the list flags', () => {
    it('gives each product its worst problem', () => {
        const issues = productIssues([
            item({ id: 'ok' }), item({ id: 'loss', name: 'A', costPrice: 99 }), item({ id: 'nocost', name: 'B', costPrice: 0 }),
            item({ id: 'noprice', name: 'C', price: 0 }), item({ id: 'gone', name: 'D', price: 0, status: 'archived' }),
        ], settings);
        expect([...issues].map(([id, i]) => `${id}:${i.id}`)).toEqual(['loss:loss', 'nocost:no-cost', 'noprice:no-price']);
    });
    it('flags both copies until told they are different', () => {
        const two = [item({ id: 'a' }), item({ id: 'b' })];
        const issues = productIssues(two, settings);
        expect(issues.size).toBe(2);
        expect(productIssues(two, settings, new Set([issues.get('a')!.dismissKey!, issues.get('b')!.dismissKey!])).size).toBe(0);
    });
});

describe('going through them one by one', () => {
    it('does not question a correction, but still questions a new slip', () => {
        const wrong = item({ price: 15, costPrice: 240 });
        expect(ids(checkPrice({ ...wrong, costPrice: 10 }, settings, wrong))).toEqual([]);
        expect(ids(checkPrice({ ...wrong, price: 300 }, settings, wrong))).toEqual([]);
        const fine = item({ price: 15, costPrice: 10 });
        expect(ids(checkPrice({ ...fine, price: 95 }, settings, fine))).toEqual(['ask:price-jump']);
    });
    const shop = [
        item({ id: 'nocost', name: 'B', costPrice: 0 }), item({ id: 'noprice', name: 'C', price: 0 }),
        item({ id: 'loss', name: 'A', costPrice: 99 }), item({ id: 'minus', name: 'E', stock: -3 }),
        item({ id: 'x', name: 'Same' }), item({ id: 'y', name: 'same' }),
    ];
    const issues = productIssues(shop, settings);
    it('takes the worst first, and a pair once', () => expect(fixQueue(issues)).toEqual(['loss', 'x', 'minus', 'noprice', 'nocost']));
    it('starts at the one that was tapped', () => {
        expect(fixQueue(issues, 'nocost')[0]).toBe('nocost');
        expect(fixQueue(issues, 'y').filter(id => id === 'x' || id === 'y')).toEqual(['y']);
    });
    it('leaves what was skipped until last', () =>
        expect(fixQueue(issues, undefined, new Set([issueKey(issues.get('loss')!)])).at(-1)).toBe('loss'));
    it('remembers "it is right" for a loss until a figure changes', () => {
        const sale = item({ id: 's', name: 'Sale', price: 8 });
        const ok = new Set([okKey('loss', sale)]);
        expect(productIssues([sale], settings, ok).size).toBe(0);
        expect(productIssues([{ ...sale, price: 7 }], settings, ok).size).toBe(1);
    });
    it('does not count a dish', () =>
        expect(productIssues([item({ id: 'd', stock: -2, trackStock: false } as any)], settings).size).toBe(0));
});

describe('an import file', () => {
    const rows = (...r: Record<string, string>[]) => checkImportRows(r, settings, [item({ barcode: '600123' })]).map(w => `${w.row}: ${w.text}`);
    it('passes clean rows', () => expect(rows({ name: 'Bread', price: '20', costPrice: '15', stock: '10' })).toEqual([]));
    it('reads thousands the way the server does', () => expect(rows({ name: 'Fridge', price: '12,000', costPrice: '9,500' })).toEqual([]));
    it('names the row and the trouble', () => {
        const out = rows({ name: 'Bread', price: '20', costPrice: '150' }, { name: 'bread', price: '20' }, { name: 'Beer', price: '20', barcode: '600123' }, { name: 'Lager Mosi 375 ml', price: '15' });
        expect(out[0]).toMatch(/^1: You pay/);
        expect(out.slice(1)).toEqual(['2: Same name as row 1.', '3: Its barcode is already on “Mosi Lager 375ml”.', '4: You already have “Mosi Lager 375ml”.']);
    });
});
