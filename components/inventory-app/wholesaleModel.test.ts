import { describe, expect, it } from 'vitest';
import type { Product } from '@/types';
import { changeOf, draftOf, fillBlanks, warningOf } from './wholesaleModel';

const soap = (over: Partial<Product> = {}) => ({ id: 'a', name: 'Soap', price: 20, costPrice: 15, unitsPerCarton: 24, ...over } as Product);
const type = (p: Product, over: object) => ({ ...draftOf(p), ...over });

describe('the wholesale price list', () => {
    it('suggests the carton size it is bought in, and that alone is not a change', () => {
        expect(draftOf(soap())).toEqual({ wholesale: '', units: '24', pack: '' });
        expect(changeOf(soap(), draftOf(soap()))).toEqual({ change: null, problem: null });
    });
    it('sends only what changed', () => {
        expect(changeOf(soap(), type(soap(), { wholesale: '18' })).change).toEqual({ id: 'a', wholesalePrice: 18 });
        expect(changeOf(soap(), type(soap(), { pack: '400' })).change).toEqual({ id: 'a', sellPacks: [{ name: 'Carton', barcode: null, units: 24, price: 400 }] });
    });
    it('keeps the pack\'s name and barcode, and the other packs', () => {
        const dozen = { name: 'Dozen', units: 12, price: 210, barcode: null };
        const p = soap({ sellPacks: [{ name: 'Bale', units: 24, price: 400, barcode: 'X1' }, dozen] });
        expect(changeOf(p, type(p, { pack: '390' })).change?.sellPacks).toEqual([{ name: 'Bale', units: 24, price: 390, barcode: 'X1' }, dozen]);
        expect(changeOf(p, type(p, { units: '12' })).problem).toMatch(/already a pack of 12/);
        expect(changeOf(p, type(p, { pack: '' })).change?.sellPacks).toEqual([dozen]);
    });
    it('clears a price, and asks for the size of a carton', () => {
        const p = soap({ wholesalePrice: 18 });
        expect(changeOf(p, type(p, { wholesale: '' })).change).toEqual({ id: 'a', wholesalePrice: null });
        expect(changeOf(soap(), type(soap(), { units: '', pack: '400' })).problem).toMatch(/How many/);
    });
    it('fills only blanks, and never below cost', () => {
        const r = fillBlanks(soap(), draftOf(soap()), { wholesale: 10, pack: 15 });
        expect(r).toEqual({ draft: { wholesale: '18', units: '24', pack: '408' }, filled: 2, skipped: 0 });
        expect(fillBlanks(soap(), type(soap(), { wholesale: '19' }), { wholesale: 10, pack: 0 }).draft.wholesale).toBe('19');
        expect(fillBlanks(soap(), draftOf(soap()), { wholesale: 25, pack: 30 })).toMatchObject({ filled: 0, skipped: 2 });
    });
    it('warns about selling at a loss', () => {
        expect(warningOf(soap(), type(soap(), { wholesale: '14' }))).toMatch(/lose money/);
        expect(warningOf(soap(), type(soap(), { pack: '480' }))).toMatch(/not cheaper/);
        expect(warningOf(soap(), type(soap(), { wholesale: '18', pack: '400' }))).toBeNull();
    });
});
