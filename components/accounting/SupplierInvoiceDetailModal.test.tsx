import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SupplierInvoiceDetailModal from './SupplierInvoiceDetailModal';
import type { SupplierInvoice, StoreSettings } from '../../types';

/**
 * The bill screen reads "paid" from the server (derived from the payment rows
 * the books were posted from). A bill paid twice by the old race must read as
 * OVERPAID, not as "Paid" with a negative balance, and each payment must
 * offer a Void.
 */
const settings = { currency: { symbol: 'K', code: 'ZMW', position: 'before' } } as unknown as StoreSettings;
const pay = (id: string) => ({ id, date: '2026-11-21', amount: 1350, method: 'Cash' });
const bill = (amountPaid: number, payments: any[]): SupplierInvoice => ({
    id: 'inv-1', invoiceNumber: 'INV-PO-030850', supplierId: '', supplierName: 'Unassigned supplier',
    purchaseOrderId: 'po-1', poNumber: 'PO-030850', invoiceDate: '2026-11-16', dueDate: '2026-12-16',
    amount: 1350, amountPaid, status: 'paid', payments,
} as unknown as SupplierInvoice);
const render = (inv: SupplierInvoice, withVoid = true) => renderToStaticMarkup(
    <SupplierInvoiceDetailModal isOpen onClose={() => {}} invoice={inv} onRecordPayment={() => {}}
        onVoidPayment={withVoid ? async () => {} : undefined} storeSettings={settings} />,
);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('SupplierInvoiceDetailModal', () => {
    it('shows a bill paid twice as overpaid, with the excess and a void per payment', () => {
        const t = text(render(bill(2700, [pay('a'), pay('b')])));
        expect(t).toContain('Overpaid');
        expect(t).toMatch(/Overpaid K1,350\.00/);
        expect(t).not.toMatch(/-K1,350/);
        expect(t).toContain('void the extra one');
        expect(t.match(/\bVoid\b/g)?.length).toBe(2);
        expect(t).not.toContain('Record Payment');
    });

    it('a bill paid once reads Paid, balance zero', () => {
        const t = text(render(bill(1350, [pay('a')])));
        expect(t).toContain('Paid');
        expect(t).not.toContain('Overpaid');
        expect(t).toMatch(/Balance K0\.00/);
    });

    it('trusts the server figure over the rows it was sent', () => {
        // Rows say 2,700 but the server says 1,350: the server wins.
        const t = text(render(bill(1350, [pay('a'), pay('b')])));
        expect(t).not.toContain('Overpaid');
    });

    it('an unpaid bill offers Record Payment, and no Void without a handler', () => {
        const t = text(render(bill(0, []), false));
        expect(t).toContain('Record Payment');
        expect(t).toContain('No payments yet');
        expect(t).not.toMatch(/\bVoid\b/);
    });
});
