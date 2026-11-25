import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, docTaxLabel, dueState, nextStep, shareMessage } from './docModel';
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
