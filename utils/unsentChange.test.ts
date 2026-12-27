import { describe, expect, it } from 'vitest';
import { describeUnsentChange } from './unsentChange';
import type { StoreSettings } from '../types';

const settings = { currency: { symbol: 'K', code: 'ZMW', position: 'before' } } as StoreSettings;
const names = (id: string) => (id === 'p1' ? 'Mealie meal' : undefined);
const say = (method: string, endpoint: string, body?: unknown) =>
    describeUnsentChange({ endpoint, options: { method, body: typeof body === 'object' ? JSON.stringify(body) : body } }, settings, names);

describe('a change that has not been sent', () => {
    it('is recognisable by its amount, items and customer', () => {
        expect(say('POST', '/sales', { total: 232, customerName: 'Mary', cart: [{ quantity: 1.5 }, { quantity: 1 }] }))
            .toEqual({ title: 'Sale', detail: 'K232.00 · 2.5 items · Mary' });
        expect(say('POST', '/returns', { refundAmount: 50 })).toEqual({ title: 'Return', detail: 'K50.00' });
        expect(say('POST', '/sales/s1/payments', { amount: 20 })).toEqual({ title: 'Payment', detail: 'K20.00' });
        expect(say('POST', '/expenses', { amount: 80, description: 'Transport' })).toEqual({ title: 'Expense', detail: 'K80.00 · Transport' });
    });

    it('says whether a record was added, changed or deleted, and which one', () => {
        expect(say('POST', '/customers', { name: 'Mary' })).toEqual({ title: 'New customer', detail: 'Mary' });
        expect(say('PUT', '/products/p1?x=1', { price: 5 })).toEqual({ title: 'Product changed', detail: 'Mealie meal' });
        expect(say('DELETE', '/products/p1')).toEqual({ title: 'Product deleted', detail: 'Mealie meal' });
        expect(say('PATCH', '/products/p1/stock', { newQuantity: 0 })).toEqual({ title: 'Stock change', detail: 'Mealie meal · now 0' });
    });

    it('reads a form, and leaves the picture out', () => {
        const form = { _form: true, entries: [{ k: 'name', t: 'string', v: 'Salt' }, { k: 'image', t: 'blob', v: {} }] };
        expect(describeUnsentChange({ endpoint: '/products', options: { method: 'POST', body: form } }, settings)).toEqual({ title: 'New product', detail: 'Salt' });
    });

    it('is not mistaken for something else, and never breaks the list', () => {
        expect(say('POST', '/notifications/low-stock', {}).title).toBe('Alert');
        expect(say('POST', '/sales-documents', { total: 5 }).title).toBe('Quote or invoice');
        expect(say('POST', '/lodge/bookings', '{broken')).toEqual({ title: 'POST /lodge/bookings', detail: '' });
        expect(describeUnsentChange({ endpoint: '/sales', options: undefined })).toEqual({ title: 'Sale', detail: '' });
    });
});
