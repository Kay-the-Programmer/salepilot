import { daysBetween } from '../sales-docs/docModel';

export interface OwingInvoice { saleId: string; soldAt: string; dueOn: string; dueDate: string | null; total: number; owed: number }
export interface OwingCustomer { customerId: string; name: string; phone: string; owed: number; dueOn: string; invoices: OwingInvoice[] }
/** GET /customers/owing. `today` is the shop's day, not this device's. */
export interface Owing { today: string; remindersOn: boolean; customers: OwingCustomer[] }

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "3 days overdue", "Due today", "Due in 5 days". */
export const dueLabel = (dueOn: string, today: string): { text: string; late: boolean } => {
    const days = daysBetween(today, dueOn) ?? 0;
    const count = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
    if (days < 0) return { text: `${count(-days)} overdue`, late: true };
    return { text: days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${count(days)}`, late: false };
};

export const owingTotals = ({ customers, today }: Owing) => {
    const lateInvoices = customers.flatMap(c => c.invoices).filter(i => i.dueOn < today);
    return {
        owed: round2(customers.reduce((a, c) => a + c.owed, 0)),
        overdue: round2(lateInvoices.reduce((a, i) => a + i.owed, 0)),
        late: lateInvoices.length,
    };
};

/** By name, receipt number, or any part of the phone however it is written. */
export const searchOwing = (customers: OwingCustomer[], term: string): OwingCustomer[] => {
    const t = term.trim().toLowerCase();
    if (!t) return customers;
    // 0977… and +260 977… are one number.
    const digits = /^[\d\s+()-]+$/.test(t) ? t.replace(/\D/g, '').replace(/^(260|0)/, '') : '';
    return customers.filter(c => c.name.toLowerCase().includes(t)
        || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits))
        || c.invoices.some(i => i.saleId.toLowerCase().includes(t)));
};
