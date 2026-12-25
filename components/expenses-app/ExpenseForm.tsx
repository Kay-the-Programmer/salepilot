import React, { useEffect, useMemo, useState } from 'react';
import type { RecurringExpense, StoreSettings } from '../../types';
import { api } from '../../services/api';
import { toDateInputValue } from '../../utils/date';
import { paymentMethodsOf } from '../../utils/currency';
import { useGuardedAction } from '../../hooks/useGuardedAction';
import ManagerOverrideModal from '../sales/ManagerOverrideModal';
import { overrideRequestFrom } from '../../services/overrides';
import { Banner, Field, MoneyInput, Sheet } from '../standalone/AppKit';
import {
    ON_ACCOUNT, QUICK_CATEGORY_NAMES, accountForCategory, accountForMethod, buildExpensePayload,
    lastPaymentMethod, rememberPaymentMethod, validateExpenseDraft,
    type ExpenseAccountChoice,
} from '../accounting/expenseModel';
import { FREQUENCIES, categoryOf, frequencyName, isOnAccount, type ExpenseRow, type Frequency } from './expenseReport';

export interface ExpenseAccounts { expenseAccounts: ExpenseAccountChoice[]; paymentAccounts: ExpenseAccountChoice[] }

/** What the form opened on: nothing yet, one expense, or one that repeats. */
export type ExpenseFormTarget =
    | { kind: 'new'; repeating?: boolean }
    | { kind: 'expense'; expense: ExpenseRow }
    | { kind: 'repeating'; expense: RecurringExpense };

const STATUSES: { id: RecurringExpense['status']; label: string }[] = [
    { id: 'active', label: 'On' },
    { id: 'paused', label: 'Paused' },
    { id: 'cancelled', label: 'Stopped' },
];

/**
 * The one form every expense is recorded on — a taxi from the till, a corrected
 * amount, or the rent that posts itself each month.
 *
 * An amount and a tap on what it was for is enough to save; the rest is filled
 * in with what is nearly always right.
 */
const ExpenseForm: React.FC<{
    target: ExpenseFormTarget;
    accounts: ExpenseAccounts;
    settings: StoreSettings | null;
    /** Managers may set an expense to repeat. */
    canRepeat: boolean;
    onClose: () => void;
    onSaved: (message: string, offline: boolean) => void;
    /** Only for a repeating expense, whose form is also its detail. */
    onDelete?: () => void;
}> = ({ target, accounts, settings, canRepeat, onClose, onSaved, onDelete }) => {
    const { expenseAccounts, paymentAccounts } = accounts;
    const editing = target.kind === 'new' ? null : target.expense;
    const recurring = target.kind === 'repeating' ? target.expense : null;
    const today = toDateInputValue(new Date());

    const tenders = useMemo(() => [...paymentMethodsOf(settings).map(m => m.name), ON_ACCOUNT], [settings]);

    /** How an existing expense was paid, as one of the choices on offer. */
    const openingMethod = (): string => {
        if (!editing) {
            const last = lastPaymentMethod();
            return last && last !== ON_ACCOUNT && tenders.includes(last) ? last : tenders[0];
        }
        const row = editing as ExpenseRow;
        // Paid since: it was still taken on account, and stays so here.
        if (row.settledOn) return ON_ACCOUNT;
        if (row.paymentMethod) return row.paymentMethod;
        if (isOnAccount(row, paymentAccounts)) return ON_ACCOUNT;
        return tenders.find(t => t !== ON_ACCOUNT && accountForMethod(paymentAccounts, t) === row.paymentAccountId)
            ?? row.paymentAccountName ?? tenders[0];
    };
    const settled = !!(editing as ExpenseRow | null)?.settledOn;
    const [opened] = useState(openingMethod);
    const methods = tenders.includes(opened) ? tenders : [opened, ...tenders];

    const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
    const [description, setDescription] = useState(editing?.description ?? '');
    const [category, setCategory] = useState(editing ? categoryOf(editing as ExpenseRow, expenseAccounts) : '');
    const [expenseAccountId, setExpenseAccountId] = useState(editing?.expenseAccountId ?? '');
    const [method, setMethod] = useState(opened);
    const [date, setDate] = useState(editing && !recurring ? (editing as ExpenseRow).date.slice(0, 10) : today);
    const [reference, setReference] = useState(editing?.reference ?? '');
    const [repeat, setRepeat] = useState<Frequency | ''>(recurring?.frequency ?? (target.kind === 'new' && target.repeating ? 'monthly' : ''));
    const [status, setStatus] = useState<RecurringExpense['status']>(recurring?.status ?? 'active');
    /** Picked a category this shop's books have no account for. */
    const [homeless, setHomeless] = useState(false);
    const [error, setError] = useState<string | null>(null);
    /** Over the shop's pay-out limit: a manager has to allow it. */
    const [approval, setApproval] = useState<ReturnType<typeof overrideRequestFrom>>(null);

    // Fixing what was wrong takes the complaint away.
    useEffect(() => { setError(null); }, [amount, expenseAccountId, date, method]);

    const account = expenseAccounts.find(a => a.id === expenseAccountId);

    /** The shop's own accounts that none of the everyday categories already covers. */
    const others = useMemo(() => {
        const covered = new Set(QUICK_CATEGORY_NAMES.map(name => accountForCategory(expenseAccounts, name)?.id));
        return expenseAccounts.filter(a => !covered.has(a.id));
    }, [expenseAccounts]);
    /** One list of both: "c:Rent" is a category, "a:<id>" an account. */
    const purpose = others.some(a => a.id === expenseAccountId) && !homeless ? `a:${expenseAccountId}` : category ? `c:${category}` : '';

    const choosePurpose = (value: string) => {
        const id = value.slice(2);
        if (value.startsWith('a:')) {
            setExpenseAccountId(id);
            setCategory(expenseAccounts.find(a => a.id === id)?.name ?? '');
            setHomeless(false);
            return;
        }
        const match = accountForCategory(expenseAccounts, id);
        setCategory(id);
        setExpenseAccountId(match?.id ?? '');
        // This shop's books have no home for it: ask, rather than guess.
        setHomeless(!!id && !match);
    };

    const [save, saving] = useGuardedAction(async (overrideId?: string) => {
        const draft = {
            date,
            amount: Number.parseFloat(amount),
            description: description.trim() || category || account?.name || '',
            expenseAccountId,
            // Left alone, the money stays in the account it was posted to.
            paymentAccountId: editing && method === opened ? editing.paymentAccountId : accountForMethod(paymentAccounts, method),
            paymentMethod: tenders.includes(method) || (editing as ExpenseRow | null)?.paymentMethod ? method : undefined,
            category: category || undefined,
            reference,
        };
        const complaint = !draft.amount ? 'Enter how much was spent.'
            : !expenseAccountId ? 'Pick what it was for.'
                : validateExpenseDraft(draft);
        if (complaint) { setError(complaint); return; }
        setError(null);
        const payload = buildExpensePayload(draft, [...expenseAccounts, ...paymentAccounts]);

        try {
            let result: any;
            if (repeat) {
                const body = { ...payload, frequency: repeat, startDate: date, status };
                result = recurring
                    ? await api.put(`/recurring-expenses/${recurring.id}`, body)
                    : await api.post('/recurring-expenses', body);
            } else if (editing) {
                // Null says "no tender", so moving it to on account clears the old one.
                result = await api.put(`/expenses/${editing.id}`, { ...payload, paymentMethod: payload.paymentMethod ?? null });
            } else {
                result = await api.post('/expenses', overrideId ? { ...payload, overrideId } : payload);
            }
            // Owing is the exception. Remembered, it would leave the next cash expense unpaid.
            if (!editing && method !== ON_ACCOUNT) rememberPaymentMethod(method);
            const offline = !!result?.offline;
            onSaved(offline ? 'No internet. Saved here, and it will be sent when you are back online.'
                : editing ? 'Changes saved' : repeat ? `${frequencyName(repeat)} expense set up` : 'Expense recorded', offline);
        } catch (e: any) {
            const needed = overrideRequestFrom(e);
            if (needed && settings) { setApproval(needed); return; }
            setError(e?.body?.message || e?.message || 'Could not save the expense.');
        }
    });

    const title = recurring ? `Edit ${frequencyName(recurring.frequency).toLowerCase()} expense` : editing ? 'Edit expense' : repeat ? `New ${frequencyName(repeat).toLowerCase()} expense` : 'Record expense';

    const common = QUICK_CATEGORY_NAMES.map(name => <option key={name} value={`c:${name}`}>{name}</option>);

    return (
        <Sheet
            title={title}
            onClose={onClose}
            footer={(
                <>
                    {/* Beside the button that raised it, not below the fold of the form. */}
                    {error && <Banner tone="bad" icon="error">{error}</Banner>}
                    <div className="exp-formfoot">
                        {onDelete && <button type="button" className="ak-btn-danger" disabled={saving} onClick={onDelete}>Delete</button>}
                        <button type="submit" form="expense-form" className="ak-btn" disabled={saving}>
                            {saving ? 'Saving…' : editing ? 'Save changes' : 'Save'}
                        </button>
                    </div>
                </>
            )}
        >
            {settings && (
                <ManagerOverrideModal
                    isOpen={!!approval}
                    action={approval?.action ?? null}
                    amount={approval?.amount ?? 0}
                    storeSettings={settings}
                    onCancel={() => setApproval(null)}
                    onApproved={(overrideId) => { setApproval(null); save(overrideId); }}
                />
            )}
            <form id="expense-form" className="ak-stack" style={{ gap: 16 }} noValidate onSubmit={e => { e.preventDefault(); save(); }}>
                {expenseAccounts.length === 0 && (
                    <Banner tone="bad">The expense categories did not load. Close this, check your connection and try again.</Banner>
                )}

                <Field label="How much?">
                    <MoneyInput className="exp-amount" value={amount} onChange={setAmount}
                        unit={settings?.currency?.symbol} ariaLabel="Amount" />
                </Field>

                <div className="ak-form exp-fields">
                    <Field label="What was it for?">
                        <select className="ak-input" value={purpose} onChange={e => choosePurpose(e.target.value)}>
                            <option value="" disabled>Choose…</option>
                            {others.length ? (
                                <>
                                    <optgroup label="Common">{common}</optgroup>
                                    <optgroup label="Others in your books">
                                        {others.map(a => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}
                                    </optgroup>
                                </>
                            ) : common}
                        </select>
                    </Field>
                    {homeless && (
                        <Field label={`No ${category} account yet. Closest one?`}>
                            <select className="ak-input" value={expenseAccountId} onChange={e => setExpenseAccountId(e.target.value)}>
                                <option value="">Choose…</option>
                                {expenseAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </select>
                        </Field>
                    )}
                    {!settled && (
                        <Field label="Paid by">
                            <select className="ak-input" value={method} onChange={e => setMethod(e.target.value)}>
                                {methods.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                        </Field>
                    )}
                    {!recurring && (
                        <Field label={repeat ? 'Starting' : 'Date'}>
                            <input type="date" className="ak-input" value={date} max={repeat ? undefined : today}
                                onChange={e => setDate(e.target.value)} />
                        </Field>
                    )}
                    {((canRepeat && target.kind === 'new') || recurring) && (
                        <Field label="How often">
                            <select className="ak-input" value={repeat}
                                onChange={e => setRepeat(e.target.value as Frequency | '')}>
                                {!recurring && <option value="">Just once</option>}
                                {FREQUENCIES.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
                            </select>
                        </Field>
                    )}
                    {recurring && (
                        <Field label="Status">
                            <select className="ak-input" value={status} onChange={e => setStatus(e.target.value as RecurringExpense['status'])}>
                                {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                            </select>
                        </Field>
                    )}
                    <Field label="Details (optional)">
                        <input className="ak-input" value={description} maxLength={200}
                            onChange={e => setDescription(e.target.value)} placeholder="e.g. Taxi to the supplier" />
                    </Field>
                    <Field label="Receipt number (optional)">
                        <input className="ak-input" value={reference} maxLength={100} onChange={e => setReference(e.target.value)} />
                    </Field>
                </div>

                {repeat && !recurring && <p className="ak-note">SalePilot records it for you on that day, and every time it comes round again.</p>}
            </form>
        </Sheet>
    );
};

export default ExpenseForm;
