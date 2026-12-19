import { describe, expect, it } from 'vitest';
import { ON_ACCOUNT } from '../accounting/expenseModel';
import {
    NO_FILTERS, byDay, byMonth, categoryOf, filterExpenses, groupExpenses, isOnAccount, makePeriod, monthlyCost,
    paidByOf, periodRange, previousPeriod, sumOf, type ExpenseNames, type ExpenseRow,
} from './expenseReport';

const NOW = new Date(2026, 11, 19, 1, 30); // Sat 19 Dec 2026, 01:30 — still the 18th in UTC
const row = (over: Partial<ExpenseRow>): ExpenseRow => ({
    id: 'e', date: '2026-12-10', description: 'Taxi', amount: 10,
    expenseAccountId: 'transport', paymentAccountId: 'cash', ...over,
});
const accounts = [
    { id: 'rent', name: 'Rent Expense', number: '6010', type: 'expense' },
    { id: 'insurance', name: 'Insurance', number: '6200', type: 'expense' },
    { id: 'cash', name: 'Cash', subType: 'cash' },
    { id: 'ap', name: 'Accounts Payable', subType: 'accounts_payable' },
];
const names: ExpenseNames = {
    category: r => categoryOf(r, accounts), paidBy: r => paidByOf(r, accounts), person: r => r.createdBy || '',
};

describe('periods', () => {
    it('uses the shop’s own day, not UTC', () => {
        expect(periodRange('today', NOW)).toEqual({ from: '2026-12-19', to: '2026-12-19' });
        expect(periodRange('this_week', NOW)).toEqual({ from: '2026-12-14', to: '2026-12-19' });
        expect(periodRange('last_month', NOW)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
        expect(periodRange('last_quarter', NOW)).toEqual({ from: '2026-07-01', to: '2026-09-30' });
        expect(periodRange('last_year', NOW)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    });

    it('starts a week on Monday, on a Sunday too', () => {
        expect(periodRange('this_week', new Date(2026, 11, 20, 12))!.from).toBe('2026-12-14');
    });

    it('compares like with like', () => {
        const before = (id: Parameters<typeof makePeriod>[0], now = NOW) => {
            const { from, to } = previousPeriod(makePeriod(id, now), now)!;
            return [from, to];
        };
        expect(before('this_month')).toEqual(['2026-11-01', '2026-11-19']);
        expect(before('last_month')).toEqual(['2026-10-01', '2026-10-31']);
        expect(before('last_quarter')).toEqual(['2026-04-01', '2026-06-30']);
        expect(before('this_year')).toEqual(['2025-01-01', '2025-12-19']);
        // 31 March has no 31 February to compare with.
        expect(before('this_month', new Date(2026, 2, 31, 12))).toEqual(['2026-02-01', '2026-02-28']);
        expect(previousPeriod(makePeriod('all', NOW), NOW)).toBeNull();
        expect(previousPeriod({ id: 'custom', from: '2026-12-08', to: '2026-12-14' })).toMatchObject({ from: '2026-12-01', to: '2026-12-07' });
        expect(previousPeriod({ id: 'custom', from: '2026-12-14', to: '2026-12-08' })).toBeNull();
    });
});

describe('what a row is called', () => {
    it('reads old Books rows and new ones as the same category', () => {
        expect(names.category(row({ expenseAccountId: 'rent', category: 'Rent' }))).toBe('Rent');
        expect(names.category(row({ expenseAccountId: 'rent', category: 'Rent Expense' }))).toBe('Rent');
        expect(names.category(row({ expenseAccountId: 'insurance', category: 'Insurance' }))).toBe('Insurance');
    });

    it('says how it was paid', () => {
        expect(names.paidBy(row({ paymentMethod: 'MTN' }))).toBe('MTN');
        expect(names.paidBy(row({ paymentMethod: 'CASH' }))).toBe('Cash');
        expect(names.paidBy(row({ paymentAccountId: 'ap' }))).toBe(ON_ACCOUNT);
        // Paid since: how it was paid in the end, and no longer owed.
        const since = row({ paymentAccountId: 'ap', settledOn: '2026-12-19', settledMethod: 'MTN', settledAccountName: 'Mobile Money' });
        expect(names.paidBy(since)).toBe('MTN');
        expect(isOnAccount(since, accounts)).toBe(false);
        expect(names.paidBy({ ...since, settledMethod: null })).toBe('Mobile Money');
        expect(names.paidBy(row({ paymentAccountName: 'Cash' }))).toBe('Cash');
    });
});

describe('adding up', () => {
    const rows = [
        row({ id: '1', date: '2026-11-30', amount: 0.1, category: 'Transport' }),
        row({ id: '2', date: '2026-12-01', amount: 0.2, category: 'Transport' }),
        row({ id: '3', date: '2026-12-01', amount: 500, category: 'Rent', expenseAccountId: 'rent', description: 'December rent', reference: 'INV-77' }),
    ];

    it('is exact to the cent and agrees with its groups', () => {
        expect(sumOf(rows)).toBe(500.3);
        const groups = groupExpenses(rows, names.category);
        expect(groups.map(g => [g.key, g.total, g.count])).toEqual([['Rent', 500, 1], ['Transport', 0.3, 2]]);
        expect(sumOf(groups.map(g => ({ amount: g.total })))).toBe(500.3);
    });

    it('puts days newest first and months oldest first', () => {
        expect(byDay(rows).map(g => g.key)).toEqual(['2026-12-01', '2026-11-30']);
        expect(byMonth(rows).map(g => g.key)).toEqual(['2026-11', '2026-12']);
    });

    it('filters together, and searches the reference too', () => {
        const ids = (f: Partial<typeof NO_FILTERS>) => filterExpenses(rows, { ...NO_FILTERS, ...f }, names).map(r => r.id);
        expect(ids({ category: 'Transport' })).toEqual(['1', '2']);
        expect(ids({ search: 'inv-77' })).toEqual(['3']);
        expect(ids({ category: 'Transport', search: 'rent' })).toEqual([]);
    });
});

it('puts repeating costs on one monthly footing and ignores the ones switched off', () => {
    expect(monthlyCost([
        { amount: 1200, frequency: 'yearly', status: 'active' },
        { amount: 120, frequency: 'weekly', status: 'active' },
        { amount: 900, frequency: 'monthly', status: 'paused' },
    ])).toBe(620);
});
