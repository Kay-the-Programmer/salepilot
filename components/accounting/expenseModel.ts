import { moneySubTypeFor } from '../../utils/paymentMethods';
import { toDateInputValue } from '../../utils/date';

/**
 * What recording an expense means, in one place.
 *
 * Expenses are recorded in the Expenses app and only reported on in Books.
 * What the POST body looks like, which ledger account the money leaves and
 * what the quick categories are live here, so both read an expense the same.
 */

/** Not a tender: the expense is unpaid and posts to Accounts Payable. */
export const ON_ACCOUNT = 'On account (pay later)';

/** The categories offered as one-tap choices, in the order they are shown. */
export const QUICK_CATEGORY_NAMES = [
    'Rent', 'Utilities', 'Supplies', 'Salaries',
    'Transport', 'Marketing', 'Taxes', 'Kitchen', 'Other',
] as const;

export interface ExpenseAccountChoice {
    id: string;
    name: string;
    number?: string;
    type?: string;
    subType?: string;
}

/**
 * Which account each quick category posts to — by the account number the
 * server seeds for every store (accounting.service ensureCoreAccounts), then by
 * name for a store that renumbered its chart. Before this, a category only
 * found an account whose NAME contained the word, and only "Rent" ever did,
 * so "Utilities" or "Salaries" left the cashier picking from Rent and Cost of
 * Goods Sold.
 */
const CATEGORY_ACCOUNT: Record<(typeof QUICK_CATEGORY_NAMES)[number], { number: string; words: string[] }> = {
    Rent: { number: '6010', words: ['rent'] },
    Utilities: { number: '6030', words: ['utilit', 'electric', 'water'] },
    Supplies: { number: '6080', words: ['suppl'] },
    Salaries: { number: '6040', words: ['salar', 'wage'] },
    Transport: { number: '6050', words: ['transport', 'fuel'] },
    Marketing: { number: '6060', words: ['marketing', 'advert'] },
    Taxes: { number: '6070', words: ['licen', 'levy'] },
    // Food bought for the kitchen at the market: Kitchen Cost, a COST OF
    // SALES account, so a restaurant's gross margin is food cost against food
    // sales rather than every plate looking like pure profit.
    Kitchen: { number: '5030', words: ['kitchen'] },
    Other: { number: '6090', words: ['other', 'miscellaneous', 'sundry'] },
};

/** System-posted expense accounts — never a home for a typed-in expense. */
const SYSTEM_EXPENSE_SUB_TYPES = ['cogs', 'inventory_adjustment'];

/** The account a quick category posts to, or undefined when the store has none. */
export const accountForCategory = <T extends ExpenseAccountChoice>(accounts: T[], category: string): T | undefined => {
    const rule = CATEGORY_ACCOUNT[category as keyof typeof CATEGORY_ACCOUNT];
    if (!rule) return undefined;
    const usable = expenseAccountsOf(accounts);
    return usable.find(a => a.number === rule.number)
        ?? usable.find(a => rule.words.some(w => a.name.toLowerCase().includes(w)));
};

/** The quick category an account belongs to, for showing an existing expense. */
export const categoryForAccount = (account: ExpenseAccountChoice | undefined): string | undefined => {
    if (!account) return undefined;
    return (Object.keys(CATEGORY_ACCOUNT) as (keyof typeof CATEGORY_ACCOUNT)[]).find(c =>
        CATEGORY_ACCOUNT[c].number === account.number
        || CATEGORY_ACCOUNT[c].words.some(w => account.name.toLowerCase().includes(w)));
};

/** The accounts an expense can be charged to. */
export const expenseAccountsOf = <T extends ExpenseAccountChoice>(accounts: T[]): T[] =>
    accounts.filter(a => a.type === 'expense' && !(a.subType && SYSTEM_EXPENSE_SUB_TYPES.includes(a.subType)));

/** Per-device memory of how expenses are usually paid, so it is not re-picked every time. */
const LAST_METHOD_KEY = 'salepilot.expense.lastPaymentMethod';
export const rememberPaymentMethod = (name: string) => {
    try { if (name) localStorage.setItem(LAST_METHOD_KEY, name); } catch { /* storage off — fine */ }
};
export const lastPaymentMethod = (): string | null => {
    try { return localStorage.getItem(LAST_METHOD_KEY); } catch { return null; }
};

/** Which payment account a chosen tender posts against. */
export const accountForMethod = (accounts: ExpenseAccountChoice[], method: string): string => {
    if (accounts.length === 0) return '';
    // Same rule as the server (accounting.service moneySubTypeFor): notes and
    // coins are Cash, MTN/Airtel/mobile money is Mobile Money, card/bank is
    // Bank, and 'on account' is a bill to pay later.
    const want = method === ON_ACCOUNT ? 'accounts_payable' : moneySubTypeFor(method);
    const match = accounts.find(a => a.subType === want) || accounts.find(a => a.subType === 'cash');
    return (match || accounts[0]).id;
};

export interface ExpenseDraft {
    date?: string;
    description: string;
    /** Already parsed — the surfaces own their own input masking. */
    amount: number;
    expenseAccountId: string;
    paymentAccountId: string;
    /** The tender the shopkeeper actually used, e.g. "MTN Mobile Money". */
    paymentMethod?: string;
    reference?: string;
    category?: string;
}

export interface ExpensePayload {
    date: string;
    description: string;
    amount: number;
    expenseAccountId: string;
    expenseAccountName?: string;
    paymentAccountId: string;
    paymentAccountName?: string;
    paymentMethod?: string;
    category?: string;
    reference?: string;
}

/**
 * The body `POST /expenses` expects.
 *
 * Account *names* go along with the ids because the expense row denormalises
 * them for display, and "on account" is sent as no payment method at all —
 * it is the absence of a tender, not a tender called "on account".
 */
export const buildExpensePayload = (
    draft: ExpenseDraft,
    accounts: ExpenseAccountChoice[],
): ExpensePayload => {
    const expenseAccount = accounts.find(a => a.id === draft.expenseAccountId);
    const paymentAccount = accounts.find(a => a.id === draft.paymentAccountId);
    const method = draft.paymentMethod;
    return {
        date: draft.date || toDateInputValue(new Date()),
        description: draft.description.trim(),
        amount: draft.amount,
        expenseAccountId: draft.expenseAccountId,
        expenseAccountName: expenseAccount?.name,
        paymentAccountId: draft.paymentAccountId,
        paymentAccountName: paymentAccount?.name,
        paymentMethod: method === ON_ACCOUNT ? undefined : method,
        category: draft.category ?? expenseAccount?.name,
        reference: draft.reference?.trim() || undefined,
    };
};

/** Everything a draft needs before it can be posted; null when it is ready. */
export const validateExpenseDraft = (draft: Partial<ExpenseDraft>): string | null => {
    if (!draft.amount || draft.amount <= 0) return 'Please enter a valid amount';
    if (!draft.description?.trim()) return 'Please describe what the money was spent on';
    if (!draft.expenseAccountId || !draft.paymentAccountId) {
        return 'Please select both expense and payment accounts';
    }
    return null;
};
