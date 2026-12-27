/**
 * Settling up — paying a supplier, or taking a payment from a customer.
 *
 * The two screens are mirror images and deliberately stay separate: they
 * speak of bills and invoices, they post to different endpoints, and they
 * say different things when they succeed. What they must *not* differ on is
 * the arithmetic, because all of it is a claim about what the server will do
 * with the money. The allocation preview says "this K400 clears these three
 * bills"; if the client spreads it differently from the server, the preview
 * is a lie told at the moment someone hands over cash.
 *
 * So the four decisions live here once — what is still owed, which documents
 * are open, the order the server settles them in, and how an amount spreads
 * across them — and each screen keeps its own wording.
 */

import { toDateInputValue } from '../../utils/date';
import { num as toNumber, round2 } from '../../utils/money';

/**
 * What is still owed on one document. Never negative: an overpayment is a
 * credit to be handled elsewhere, not a bill that owes the shop money.
 */
export const outstanding = (total: unknown, amountPaid: unknown): number =>
    Math.max(0, round2(toNumber(total) - toNumber(amountPaid)));

/**
 * What a customer still owes on one sale. Goods returned on account were never
 * paid for, so they come off it; the sale itself keeps its original total.
 */
export const owedOnSale = (s: { total: unknown; amountPaid?: unknown; returnedOnAccount?: unknown }): number =>
    outstanding(s.total, toNumber(s.amountPaid) + toNumber(s.returnedOnAccount));

/** What the shop still owes on one supplier bill. */
export const owedOnBill = (b: { amount: unknown; amountPaid?: unknown }): number => outstanding(b.amount, b.amountPaid);

/**
 * Is a supplier bill late? The server marks one late too; a bill with nothing
 * left to pay never is.
 */
export const billIsLate = (b: { amount: unknown; amountPaid?: unknown; dueDate?: string | null; status?: string }): boolean =>
    isOpen(owedOnBill(b)) && (b.status === 'overdue' || isPastDue(b.dueDate));

/**
 * Is it late? Only once the due day is over: somebody who pays on the day they
 * promised is on time.
 */
export const isPastDue = (dueDate: string | null | undefined, today = toDateInputValue(new Date())): boolean =>
    !!dueDate && dueDate.slice(0, 10) < today;

/**
 * Anything under half a cent is settled.
 *
 * Proportional allocation and tax rounding both leave fractions of a cent
 * behind, and without this an invoice sits in the open list forever showing
 * "K0.00 due" that no payment can clear.
 */
export const SETTLED_EPSILON = 0.004;

/** Is there still a real balance on this document? */
export const isOpen = (due: number): boolean => due > SETTLED_EPSILON;

/**
 * The order the server settles documents in: by due date, then by the date
 * the document itself was raised. Undated documents sort last — they are not
 * overdue, so they are not urgent.
 */
export const byDueThenIssued = <T>(
    dueDate: (doc: T) => string | null | undefined,
    issuedAt: (doc: T) => string | null | undefined,
) => (a: T, b: T): number => {
    const ad = dueDate(a) ? new Date(dueDate(a) as string).getTime() : Infinity;
    const bd = dueDate(b) ? new Date(dueDate(b) as string).getTime() : Infinity;
    return ad - bd || new Date(issuedAt(a) ?? 0).getTime() - new Date(issuedAt(b) ?? 0).getTime();
};

export interface Allocation<T> {
    doc: T;
    /** What was owed on it before this payment. */
    due: number;
    /** What this payment puts against it. */
    take: number;
}

/**
 * Spread an amount across open documents, oldest first — exactly what the
 * server does, so the screen can show which ones it clears before it sends.
 */
export const allocatePayment = <T>(
    docs: T[],
    amount: number,
    dueOf: (doc: T) => number,
): Allocation<T>[] => {
    let left = round2(toNumber(amount));
    return docs.map(doc => {
        const due = dueOf(doc);
        const take = Math.min(due, Math.max(0, left));
        left = round2(left - take);
        return { doc, due, take };
    });
};

/** The total still owed across a set of documents. */
export const totalOutstanding = <T>(docs: T[], dueOf: (doc: T) => number): number =>
    round2(docs.reduce((sum, doc) => sum + dueOf(doc), 0));

/**
 * Can this settle-up be sent?
 *
 * The half-cent of slack on the upper bound is the same rounding tolerance
 * as `SETTLED_EPSILON`: a customer paying off a balance of 400.005 must not
 * be told 400.01 is too much.
 */
export const settlementInvalid = (
    who: string | null | undefined,
    amount: number,
    owed: number,
): boolean => !who || !(amount > 0) || amount > owed + 0.005;
