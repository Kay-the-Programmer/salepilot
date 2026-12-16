/**
 * Which money account a payment method lands in — the web's copy of the
 * server's rule (s-back/src/services/payment-methods.ts). Keep the two
 * identical: the till's "is this cash?" and the books' "which account?" used
 * to be separate guesses here and on the server, so "Mobile Cash" was cash on
 * the till and mobile money in the books, and an unknown tender (a cheque)
 * posted to Cash from the Expenses app but to Bank from a sale.
 */
export type MoneySubType = 'cash' | 'mobile_money' | 'bank';

export const moneySubTypeFor = (method?: string | null): MoneySubType => {
    const m = String(method ?? '').trim().toLowerCase();
    if (!m) return 'cash';
    if (/mtn|airtel|zamtel|mobile|momo|lenco|wallet/.test(m)) return 'mobile_money';
    if (/cash|notes|coins/.test(m)) return 'cash';
    return 'bank';
};

/** Methods that settle out of a balance the customer already holds. */
export const NON_MONEY_METHODS = ['store_credit', 'accounts_receivable', 'on_account'];
export const isMoneyMethod = (method?: string | null): boolean =>
    !NON_MONEY_METHODS.includes(String(method ?? '').trim().toLowerCase());
