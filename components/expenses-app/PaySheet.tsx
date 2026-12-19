import React, { useState } from 'react';
import type { StoreSettings } from '../../types';
import { api } from '../../services/api';
import { toDateInputValue } from '../../utils/date';
import { paymentMethodsOf } from '../../utils/currency';
import { useGuardedAction } from '../../hooks/useGuardedAction';
import { Banner, Field, Sheet } from '../standalone/AppKit';
import { accountForMethod, lastPaymentMethod, type ExpenseAccountChoice } from '../accounting/expenseModel';
import type { ExpenseRow } from './expenseReport';

/** An expense taken on account has now been paid: how, and on what day. */
const PaySheet: React.FC<{
    expense: ExpenseRow;
    amount: string;
    paymentAccounts: ExpenseAccountChoice[];
    settings: StoreSettings | null;
    onClose: () => void;
    onPaid: (message: string, offline: boolean) => void;
}> = ({ expense, amount, paymentAccounts, settings, onClose, onPaid }) => {
    const tenders = paymentMethodsOf(settings).map(m => m.name);
    const today = toDateInputValue(new Date());
    const [method, setMethod] = useState(() => {
        const last = lastPaymentMethod();
        return last && tenders.includes(last) ? last : tenders[0];
    });
    const [date, setDate] = useState(today);
    const [error, setError] = useState<string | null>(null);

    const [pay, paying] = useGuardedAction(async () => {
        setError(null);
        try {
            const result: any = await api.post(`/expenses/${expense.id}/payment`, {
                date, paymentMethod: method, paymentAccountId: accountForMethod(paymentAccounts, method),
            });
            onPaid(result?.offline ? 'No internet. It will be marked as paid when you are back online.' : 'Marked as paid', !!result?.offline);
        } catch (e: any) {
            setError(e?.body?.message || e?.message || 'Could not mark it as paid.');
        }
    });

    return (
        <Sheet
            title="Mark as paid"
            subtitle={`${expense.description}, ${amount}`}
            onClose={onClose}
            footer={(
                <>
                    {error && <Banner tone="bad" icon="error">{error}</Banner>}
                    <button type="submit" form="expense-pay" className="ak-btn" disabled={paying}>{paying ? 'Saving…' : 'Mark as paid'}</button>
                </>
            )}
        >
            <form id="expense-pay" className="ak-form exp-fields" noValidate onSubmit={e => { e.preventDefault(); pay(); }}>
                <Field label="Paid by">
                    <select className="ak-input" value={method} onChange={e => { setMethod(e.target.value); setError(null); }}>
                        {tenders.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                </Field>
                <Field label="Paid on">
                    <input type="date" className="ak-input" value={date} min={expense.date.slice(0, 10)} max={today}
                        onChange={e => { setDate(e.target.value); setError(null); }} />
                </Field>
            </form>
        </Sheet>
    );
};

export default PaySheet;
