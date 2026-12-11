import { describe, expect, it } from 'vitest';
import {
    addDays, asDuplicate, daysBetween, docTaxLabel, dueState, nextStep, shareMessage,
    sortDocs, summariseDocs,
} from './docModel';
import type { SalesDocument } from './types';

const doc = (over: Partial<SalesDocument>): SalesDocument => ({
    id: 'd1',
    docType: 'quotation',
    number: 'QT-0001',
    status: 'draft',
    customerName: 'Jane Mwale',
    issueDate: '2026-03-01',
    subtotal: 1000,
    discount: 0,
    tax: 160,
    taxRate: 16,
    total: 1160,
    ...over,
});

describe('nextStep — the one move a document is waiting for', () => {
    it('walks a quotation through send, accept, bill', () => {
        expect(nextStep(doc({ status: 'draft' })).action).toBe('send');
        expect(nextStep(doc({ status: 'sent' })).action).toBe('accept');
        expect(nextStep(doc({ status: 'accepted' })).action).toBe('convert-to-invoice');
    });

    it('offers a declined or expired quotation one way back: send it again', () => {
        expect(nextStep(doc({ status: 'declined' })).action).toBe('send');
        expect(nextStep(doc({ status: 'expired' })).action).toBe('send');
    });

    it('has exactly one move for an invoice, whatever its status', () => {
        for (const status of ['draft', 'sent', 'expired'] as const) {
            expect(nextStep(doc({ docType: 'invoice', status })).action).toBe('issue');
        }
    });

    it('asks nothing of a converted or cancelled document', () => {
        const converted = nextStep(doc({ status: 'converted' }));
        expect(converted.action).toBeNull();
        expect(converted.done).toBe(true);

        const cancelled = nextStep(doc({ docType: 'invoice', status: 'cancelled' }));
        expect(cancelled.action).toBeNull();
        expect(cancelled.done).toBe(true);
    });

    it('always says something, so the banner is never blank', () => {
        for (const status of ['draft', 'sent', 'accepted', 'declined', 'expired', 'converted', 'cancelled'] as const) {
            expect(nextStep(doc({ status })).says.length).toBeGreaterThan(0);
            expect(nextStep(doc({ docType: 'invoice', status })).says.length).toBeGreaterThan(0);
        }
    });

    it('never offers an issued invoice a second issuing', () => {
        expect(nextStep(doc({ docType: 'invoice', status: 'converted' })).action).toBeNull();
    });
});

describe('dueState', () => {
    it('calls a quotation past its date expired and an invoice overdue', () => {
        const d = { validUntil: '2026-03-10', status: 'sent' } as const;
        expect(dueState({ ...d, docType: 'quotation' }, '2026-03-11')?.text).toBe('Expired');
        expect(dueState({ ...d, docType: 'invoice' }, '2026-03-11')?.text).toBe('Overdue');
    });

    it('says nothing on the due date itself — that day is still in time', () => {
        expect(dueState({ docType: 'invoice', status: 'sent', validUntil: '2026-03-10' }, '2026-03-10')).toBeNull();
    });

    it('says nothing without a date, or once the document is finished', () => {
        expect(dueState({ docType: 'invoice', status: 'sent', validUntil: null }, '2026-03-11')).toBeNull();
        expect(dueState({ docType: 'invoice', status: 'converted', validUntil: '2026-01-01' }, '2026-03-11')).toBeNull();
        expect(dueState({ docType: 'quotation', status: 'cancelled', validUntil: '2026-01-01' }, '2026-03-11')).toBeNull();
    });
});

describe('docTaxLabel', () => {
    it('states the rate when every line carried it', () => {
        expect(docTaxLabel(16, { subtotal: 1000, discount: 0, tax: 160 })).toBe('Tax (16%)');
    });

    it('drops the rate on a mixed document, rather than claiming a false one', () => {
        // Half the document zero-rated: 16% of 1000 would be 160, not 80.
        expect(docTaxLabel(16, { subtotal: 1000, discount: 0, tax: 80 })).toBe('Tax');
    });

    it('accounts for the discount before comparing', () => {
        expect(docTaxLabel(16, { subtotal: 1000, discount: 500, tax: 80 })).toBe('Tax (16%)');
    });
});

describe('calendar days', () => {
    it('steps across a month and a year end', () => {
        expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    });

    it('leaves an unusable date alone rather than inventing one', () => {
        expect(addDays('', 7)).toBe('');
        expect(daysBetween('', '2026-03-01')).toBeNull();
    });

    it('counts the days a validity preset means', () => {
        expect(daysBetween('2026-03-01', addDays('2026-03-01', 14))).toBe(14);
    });
});

describe('shareMessage', () => {
    const money = (n: number | string | undefined) => `K${Number(n).toFixed(2)}`;
    const date = (d: string) => d;

    it('names the document, the total and the date', () => {
        const text = shareMessage(doc({}), { name: 'Lusaka Hardware' } as any, money, date);
        expect(text).toContain('QT-0001');
        expect(text).toContain('K1160.00');
        expect(text).toContain('Lusaka Hardware');
    });

    it('puts bank details on an invoice and not on a quotation', () => {
        const settings = {
            name: 'Lusaka Hardware',
            bankAccounts: [{ id: 'b1', bankName: 'Zanaco', accountName: 'LH Ltd', accountNumber: '0123' }],
        } as any;
        expect(shareMessage(doc({ docType: 'invoice', number: 'INV-1' }), settings, money, date)).toContain('Zanaco');
        expect(shareMessage(doc({}), settings, money, date)).not.toContain('Zanaco');
    });

    it('leaves out a bank the store hides from invoices', () => {
        const settings = {
            bankAccounts: [{ id: 'b1', bankName: 'Zanaco', showOnInvoices: false }],
        } as any;
        expect(shareMessage(doc({ docType: 'invoice' }), settings, money, date)).not.toContain('Zanaco');
    });
});

describe('summariseDocs — the figures across the top of a shelf', () => {
    const today = '2026-03-15';

    it('counts what is still live and what it comes to', () => {
        const s = summariseDocs([
            doc({ id: 'a', status: 'draft', total: 100 }),
            doc({ id: 'b', status: 'sent', total: 200 }),
            doc({ id: 'c', status: 'accepted', total: 300 }),
            doc({ id: 'd', status: 'converted', total: 900 }),
            doc({ id: 'e', status: 'cancelled', total: 900 }),
            doc({ id: 'f', status: 'declined', total: 900 }),
        ], today);
        expect(s.open).toBe(3);
        expect(s.openValue).toBe(600);
        expect(s.done).toBe(3);
    });

    it('counts a live document past its date as late, whatever its status says', () => {
        // The point of the figure: nobody got round to marking it expired, and
        // it is still the one that needs chasing.
        const s = summariseDocs([
            doc({ id: 'a', status: 'sent', validUntil: '2026-03-01', total: 500 }),
            doc({ id: 'b', status: 'sent', validUntil: '2026-04-01', total: 500 }),
        ], today);
        expect(s.late).toBe(1);
        expect(s.lateValue).toBe(500);
    });

    it('leaves a finished document out of late, even one long past its date', () => {
        const s = summariseDocs([
            doc({ status: 'converted', validUntil: '2026-01-01' }),
        ], today);
        expect(s.late).toBe(0);
    });

    it('counts this calendar month by issue date, not by status', () => {
        const s = summariseDocs([
            doc({ id: 'a', issueDate: '2026-03-02', total: 100 }),
            doc({ id: 'b', issueDate: '2026-03-31', total: 200, status: 'cancelled' }),
            doc({ id: 'c', issueDate: '2026-02-28', total: 400 }),
        ], today);
        expect(s.month).toBe(2);
        expect(s.monthValue).toBe(300);
    });

    it('adds an empty shelf up to zeroes rather than NaN', () => {
        expect(summariseDocs([], today)).toEqual({
            open: 0, openValue: 0, late: 0, lateValue: 0, done: 0, month: 0, monthValue: 0,
        });
    });
});

describe('sortDocs', () => {
    const a = doc({ id: 'a', number: 'QT-0001', issueDate: '2026-03-01', total: 300, customerName: 'Zebra Ltd' });
    const b = doc({ id: 'b', number: 'QT-0002', issueDate: '2026-03-05', total: 100, customerName: 'Acme Ltd' });
    const c = doc({ id: 'c', number: 'QT-0003', issueDate: '2026-03-05', total: 200, customerName: 'Mwale' });

    it('never reorders the caller\'s array', () => {
        const list = [a, b, c];
        sortDocs(list, 'largest');
        expect(list.map(d => d.id)).toEqual(['a', 'b', 'c']);
    });

    it('puts the newest, the oldest, the largest and the customer first in turn', () => {
        expect(sortDocs([a, b, c], 'newest')[0].issueDate).toBe('2026-03-05');
        expect(sortDocs([a, b, c], 'oldest')[0].id).toBe('a');
        expect(sortDocs([a, b, c], 'largest')[0].id).toBe('a');
        expect(sortDocs([a, b, c], 'customer')[0].customerName).toBe('Acme Ltd');
    });

    it('breaks a tie by number, so the order cannot wobble between renders', () => {
        // b and c are the same day. Whichever way round they arrive, the result
        // is the same — which is what stops rows swapping places as you type.
        expect(sortDocs([b, c], 'newest').map(d => d.id))
            .toEqual(sortDocs([c, b], 'newest').map(d => d.id));
    });
});

describe('asDuplicate', () => {
    const source = doc({
        id: 'd9',
        number: 'QT-0042',
        status: 'converted',
        issueDate: '2026-01-10',
        validUntil: '2026-01-24',
        convertedSaleId: 'sale-1',
        createdByName: 'Chanda',
        items: [{ id: 'line-1', name: 'Cement', quantity: 2, unitPrice: 120, lineTotal: 240 }],
    });
    const copy = asDuplicate(source, '2026-03-15');

    it('comes back as an unsaved draft, so the server mints the next number', () => {
        expect(copy.id).toBeUndefined();
        expect(copy.number).toBe('');
        expect(copy.status).toBe('draft');
    });

    it('carries nothing that claimed something already happened', () => {
        expect(copy.convertedSaleId).toBeNull();
        expect(copy.createdByName).toBeNull();
        expect(copy.createdAt).toBeUndefined();
    });

    it('keeps the lines but not their ids — they belong to the original', () => {
        expect(copy.items).toHaveLength(1);
        expect(copy.items?.[0].name).toBe('Cement');
        expect(copy.items?.[0].id).toBeUndefined();
        expect(copy.items?.[0].lineTotal).toBeUndefined();
    });

    it('dates it today and keeps the same validity window', () => {
        expect(copy.issueDate).toBe('2026-03-15');
        // 14 days on the original, so 14 days on the copy.
        expect(copy.validUntil).toBe('2026-03-29');
    });

    it('leaves a document with no validity date without one', () => {
        expect(asDuplicate(doc({ validUntil: null }), '2026-03-15').validUntil).toBeNull();
    });
});
