import { describe, it, expect } from 'vitest';
import {
    allocatePayment,
    billIsLate,
    byDueThenIssued,
    isOpen,
    outstanding,
    owedOnBill,
    owedOnSale,
    settlementInvalid,
    totalOutstanding,
} from './settlement';

interface Bill {
    id: string;
    amount: number | string;
    amountPaid?: number | string;
    dueDate?: string | null;
    issuedAt: string;
}

const bill = (id: string, amount: number, paid = 0, dueDate: string | null = null, issuedAt = '2026-01-01'): Bill =>
    ({ id, amount, amountPaid: paid, dueDate, issuedAt });

const dueOf = (b: Bill) => outstanding(b.amount, b.amountPaid);

describe('outstanding', () => {
    it('is the gap between billed and paid', () => {
        expect(outstanding(100, 30)).toBe(70);
    });

    it('reads the strings the API sends for decimals', () => {
        expect(outstanding('100.50', '0.50')).toBe(100);
    });

    it('never goes negative — an overpayment is not a debt the shop owes', () => {
        expect(outstanding(100, 150)).toBe(0);
    });

    it('treats missing figures as zero rather than NaN', () => {
        expect(outstanding(undefined, null)).toBe(0);
        expect(outstanding(80, undefined)).toBe(80);
    });

    it('rounds to the cent, so float noise does not leave a balance', () => {
        expect(outstanding(0.3, 0.1 + 0.2)).toBe(0);
    });
});

describe('isOpen', () => {
    it('treats a fraction of a cent as settled', () => {
        // Proportional allocation and tax rounding both leave these behind;
        // without the epsilon the invoice sits in the list forever.
        expect(isOpen(0.003)).toBe(false);
        expect(isOpen(0.01)).toBe(true);
        expect(isOpen(0)).toBe(false);
    });
});

describe('byDueThenIssued', () => {
    const sort = (bills: Bill[]) =>
        [...bills].sort(byDueThenIssued<Bill>(b => b.dueDate, b => b.issuedAt)).map(b => b.id);

    it('puts the soonest due date first', () => {
        expect(sort([
            bill('late', 100, 0, '2026-03-01'),
            bill('soon', 100, 0, '2026-02-01'),
        ])).toEqual(['soon', 'late']);
    });

    it('falls back to the document date when due dates match', () => {
        expect(sort([
            bill('newer', 100, 0, '2026-02-01', '2026-01-20'),
            bill('older', 100, 0, '2026-02-01', '2026-01-05'),
        ])).toEqual(['older', 'newer']);
    });

    it('sorts undated bills last — nothing is overdue that was never due', () => {
        expect(sort([
            bill('undated', 100, 0, null),
            bill('dated', 100, 0, '2026-05-01'),
        ])).toEqual(['dated', 'undated']);
    });
});

describe('allocatePayment', () => {
    it('clears the oldest first and stops when the money runs out', () => {
        const bills = [bill('a', 100), bill('b', 100), bill('c', 100)];
        const applied = allocatePayment(bills, 250, dueOf);
        expect(applied.map(a => a.take)).toEqual([100, 100, 50]);
    });

    it('puts nothing against anything once it is spent', () => {
        const applied = allocatePayment([bill('a', 100), bill('b', 100)], 40, dueOf);
        expect(applied.map(a => a.take)).toEqual([40, 0]);
    });

    it('never puts more against a bill than it is owed', () => {
        const applied = allocatePayment([bill('a', 30)], 500, dueOf);
        expect(applied[0].take).toBe(30);
    });

    it('accounts for what is already paid', () => {
        const applied = allocatePayment([bill('a', 100, 70)], 100, dueOf);
        expect(applied[0]).toMatchObject({ due: 30, take: 30 });
    });

    it('does not let float noise accumulate across many bills', () => {
        const bills = Array.from({ length: 10 }, (_, i) => bill(String(i), 0.1));
        const applied = allocatePayment(bills, 1, dueOf);
        expect(applied.every(a => a.take === 0.1)).toBe(true);
    });

    it('treats a nonsense amount as nothing paid', () => {
        const applied = allocatePayment([bill('a', 100)], NaN, dueOf);
        expect(applied[0].take).toBe(0);
    });
});

describe('totalOutstanding', () => {
    it('adds the balances to the cent', () => {
        expect(totalOutstanding([bill('a', 10.1), bill('b', 20.2)], dueOf)).toBe(30.3);
    });

    it('is zero for nothing owed', () => {
        expect(totalOutstanding([], dueOf)).toBe(0);
    });
});

describe('settlementInvalid', () => {
    it('needs somebody to pay and something to pay', () => {
        expect(settlementInvalid('', 50, 100)).toBe(true);
        expect(settlementInvalid('sup_1', 0, 100)).toBe(true);
        expect(settlementInvalid('sup_1', -5, 100)).toBe(true);
        expect(settlementInvalid('sup_1', 50, 100)).toBe(false);
    });

    it('refuses more than is owed', () => {
        expect(settlementInvalid('sup_1', 150, 100)).toBe(true);
    });

    it('allows the half-cent of rounding slack, so a balance can be cleared exactly', () => {
        expect(settlementInvalid('sup_1', 100.004, 100)).toBe(false);
        expect(settlementInvalid('sup_1', 100.02, 100)).toBe(true);
    });
});

describe('owedOnSale', () => {
    it('takes goods returned on account off the debt', () => {
        expect(owedOnSale({ total: 200, amountPaid: 40, returnedOnAccount: '50.00' })).toBe(110);
    });
    it('owes nothing once everything came back, and never less than nothing', () => {
        expect(owedOnSale({ total: 90, amountPaid: 0, returnedOnAccount: 90 })).toBe(0);
        expect(owedOnSale({ total: 90, amountPaid: 90, returnedOnAccount: 30 })).toBe(0);
    });
    it('reads a sale from an older server, which does not send it', () => {
        expect(owedOnSale({ total: 90, amountPaid: 20 })).toBe(70);
    });
});

describe('a supplier bill', () => {
    const day = (offset: number) => {
        const d = new Date(Date.now() + offset * 864e5);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    it('owes what has not been paid, never less than nothing', () => {
        expect(owedOnBill({ amount: '500', amountPaid: '120.50' })).toBe(379.5);
        expect(owedOnBill({ amount: 500, amountPaid: 600 })).toBe(0);
    });

    it('is late once its due day is over, and only while something is owed', () => {
        expect(billIsLate({ amount: 500, dueDate: day(-1) })).toBe(true);
        expect(billIsLate({ amount: 500, dueDate: day(0) })).toBe(false);
        expect(billIsLate({ amount: 500, amountPaid: 500, dueDate: day(-1), status: 'overdue' })).toBe(false);
        expect(billIsLate({ amount: 500, status: 'overdue' })).toBe(true);
    });
});
