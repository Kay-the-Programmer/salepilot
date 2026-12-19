import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { cleanPacks, cleanTiers, priceLine } from './wholesalePricing';
import { packForCode, priceCart } from '../components/sales/till/priceCart';
import type { CartItem, Product } from '../types';

/**
 * Mirrors `s-back/tests/wholesale-rules.test.mjs`, number for number. The till
 * quotes a price and the server decides whether it needed a manager; if the two
 * rules drift, an honest sale is refused at the counter.
 */

// K20 on the shelf, K18 wholesale, K17.50 from 12, a carton of 24 at K400.
const SOAP = { wholesalePrice: 18, priceTiers: [{ minQty: 12, price: 17.5 }], sellPacks: [{ name: 'Carton', units: 24, price: 400, barcode: 'CTN1' }] };
const at = (qty: number, buyer: boolean, p: any = SOAP) => priceLine(20, p, qty, buyer);

describe('priceLine', () => {
    it('is the same file as the server', () => {
        const server = '../s-back/src/services/wholesale-pricing.ts';
        if (!existsSync(server)) return; // the backend is not checked out beside this repo
        const read = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
        expect(read('utils/wholesalePricing.ts')).toBe(read(server));
    });
    it('charges the shelf price, or the wholesale price to a wholesale buyer', () => {
        expect(at(5, false)).toEqual({ unitPrice: 20, total: 100, soldAs: null, reason: null });
        expect(at(5, true)).toEqual({ unitPrice: 18, total: 90, soldAs: null, reason: 'wholesale' });
    });
    it('opens a quantity break from its exact quantity', () => {
        expect(at(11, false).unitPrice).toBe(20);
        expect(at(12, false)).toEqual({ unitPrice: 17.5, total: 210, soldAs: null, reason: 'break' });
    });
    it('prices three cartons and five loose', () => {
        const r = at(77, true);
        expect(r.total).toBe(1287.5);
        expect(r.soldAs).toBe('3 × Carton (24) + 5');
        expect(Math.round(r.unitPrice * 77 * 100) / 100).toBe(1287.5);
    });
    it('never costs more than the shelf price', () => {
        const p = { wholesalePrice: 25, priceTiers: [{ minQty: 2, price: 22 }], sellPacks: [{ name: 'Carton', units: 10, price: 250 }] };
        expect(at(10, true, p)).toEqual({ unitPrice: 20, total: 200, soldAs: null, reason: null });
    });
    it('drops half-filled rows', () => {
        expect(cleanTiers([{ minQty: 12, price: '' }, { minQty: '48', price: '16.2' }])).toEqual([{ minQty: 48, price: 16.2 }]);
        expect(cleanPacks([{ units: 1, price: 5 }, null])).toEqual([]);
    });
});

describe('priceCart', () => {
    const products = [{ id: 'a', status: 'active', price: 20, ...SOAP } as unknown as Product];
    const line = (over: Partial<CartItem> = {}): CartItem =>
        ({ productId: 'a', name: 'Soap', sku: '', price: 20, listPrice: 20, quantity: 24, stock: 100, ...over });

    it('follows the customer and the quantity', () => {
        const [l] = priceCart([line()], products, true, false);
        expect(l.price * l.quantity).toBeCloseTo(400, 2);
        expect(l.soldAs).toBe('1 × Carton (24)');
        expect(priceCart([line({ quantity: 5 })], products, true, true)[0].price).toBe(18);
    });
    it('goes back to the shelf price when the reason for a lower one goes', () => {
        const priced = priceCart([line()], products, true, true);
        expect(priceCart([{ ...priced[0], quantity: 2 }], products, true, false)[0]).toMatchObject({ price: 20, soldAs: null, priceReason: null });
        expect(priceCart(priced, products, false, true)[0].price).toBe(20);
    });
    it('leaves a retail shop, and a price already agreed on a bill, alone', () => {
        const cart = [line(), line({ listPrice: undefined, price: 9 })];
        expect(priceCart(cart, products, false, false)).toBe(cart);
        expect(priceCart(cart, products, true, true)[1].price).toBe(9);
    });
    it('finds a pack by its barcode', () => {
        expect(packForCode(products, ' ctn1 ')?.pack.units).toBe(24);
        expect(packForCode(products, 'nope')).toBeNull();
    });
});
