import { describe, expect, it } from 'vitest';
import { dueLabel, Owing, owingTotals, searchOwing } from './collectModel';
import { isPastDue } from '../accounting/settlement';

const inv = (saleId: string, dueOn: string, owed: number) => ({ saleId, soldAt: '2027-01-01T08:00:00Z', dueOn, dueDate: dueOn, total: owed, owed });
const data: Owing = {
    today: '2027-01-10', remindersOn: false, customers: [
        { customerId: 'a', name: 'Mary Banda', phone: '+260 977 123456', owed: 150.3, dueOn: '2027-01-08', invoices: [inv('INV-1', '2027-01-08', 100.1), inv('INV-2', '2027-01-20', 50.2)] },
        { customerId: 'b', name: 'John Phiri', phone: '', owed: 20, dueOn: '2027-01-10', invoices: [inv('INV-3', '2027-01-10', 20)] },
    ],
};

describe('collecting', () => {
    it('says how late or how soon', () => {
        expect(dueLabel('2027-01-09', data.today)).toEqual({ text: '1 day overdue', late: true });
        expect(dueLabel('2027-01-10', data.today)).toEqual({ text: 'Due today', late: false });
        expect(dueLabel('2027-01-11', data.today).text).toBe('Due tomorrow');
        expect(dueLabel('2027-01-15', data.today).text).toBe('Due in 5 days');
    });
    it('counts only the late invoices as overdue', () => {
        expect(owingTotals(data)).toEqual({ owed: 170.3, overdue: 100.1, late: 1 });
    });
    it('finds people by name, receipt, or phone however it is typed', () => {
        const ids = (t: string) => searchOwing(data.customers, t).map(c => c.customerId);
        expect(ids('mary')).toEqual(['a']);
        expect(ids('0977 123')).toEqual(['a']);
        expect(ids('inv-3')).toEqual(['b']);
        expect(ids(' ')).toEqual(['a', 'b']);
        expect(ids('nobody')).toEqual([]);
    });
    it('is late only once the due day is over', () => {
        expect(isPastDue('2027-01-10', '2027-01-10')).toBe(false);
        expect(isPastDue('2027-01-09T22:00:00Z', '2027-01-10')).toBe(true);
        expect(isPastDue(null, '2027-01-10')).toBe(false);
    });
});
