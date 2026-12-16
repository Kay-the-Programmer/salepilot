import { describe, expect, it } from 'vitest';
import { moneySubTypeFor } from './paymentMethods';
import { isCashMethod, isMobileMoneyMethod } from './currency';
import { accountForMethod } from '../components/accounting/expenseModel';

// The same table the server's ledger-integrity suite (G21) checks.
const TABLE: [string, 'cash' | 'mobile_money' | 'bank'][] = [
    ['Cash', 'cash'], ['Notes & coins', 'cash'], ['Mobile Cash', 'mobile_money'],
    ['MTN MoMo', 'mobile_money'], ['Airtel Money', 'mobile_money'], ['Zamtel Kwacha', 'mobile_money'],
    ['Lenco', 'mobile_money'], ['Card', 'bank'], ['Bank transfer', 'bank'], ['Cheque', 'bank'],
];

describe('one payment-method rule, web = server', () => {
    it.each(TABLE)('%s → %s', (name, want) => expect(moneySubTypeFor(name)).toBe(want));

    it('the till agrees on what is cash and what is mobile money', () => {
        for (const [name, want] of TABLE) {
            expect(isCashMethod(name)).toBe(want === 'cash');
            expect(isMobileMoneyMethod(name)).toBe(want === 'mobile_money');
        }
    });

    it('the Expenses app posts each tender to the same account as a sale', () => {
        const accounts = [
            { id: 'c', subType: 'cash' }, { id: 'm', subType: 'mobile_money' }, { id: 'b', subType: 'bank' },
        ] as any;
        const ids = { cash: 'c', mobile_money: 'm', bank: 'b' };
        for (const [name, want] of TABLE) expect(accountForMethod(accounts, name)).toBe(ids[want]);
    });
});
