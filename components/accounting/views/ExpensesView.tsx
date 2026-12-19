import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Account, RecurringExpense, StoreSettings, User } from '../../../types';
import { formatCurrency } from '../../../utils/currency';
import { useGuardedAction } from '../../../hooks/useGuardedAction';
import { useToast } from '../../../contexts/ToastContext';
import { Banner, EmptyState, Figures, Fold, SkeletonRows } from '../../standalone/AppKit';
import { Icon } from '../../crm/CrmBits';
import { niceDate } from '../booksApi';
import { SpendBars } from '../../expenses-app/ExpenseBits';
import {
    byMonth, categoryOf, groupExpenses, isOnAccount, monthName, monthlyCost, paidByOf, periodDates, sumOf,
    type ExpenseNames, type ExpenseRow,
} from '../../expenses-app/expenseReport';
import { useExpenses } from '../../expenses-app/useExpenses';
import { Card, PeriodPicker, usePeriod } from './booksUi';

/**
 * Expenses as the books see them: by ledger account, by where the money came
 * from, month by month. Read only. Recording, correcting and repeating an
 * expense all happen in the Expenses app, so there is one place to look.
 */
const ExpensesView: React.FC<{
    accounts: Account[];
    recurringExpenses: RecurringExpense[];
    users: User[];
    storeSettings: StoreSettings;
}> = ({ accounts, recurringExpenses, users, storeSettings }) => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const money = (n: number) => formatCurrency(n, storeSettings);
    const period = usePeriod('this_month');
    const { rows, ready, error, reload } = useExpenses(period);
    const [open, setOpen] = useState<string | null>(null);

    // Keyed by the account's id, so two accounts sharing a name stay apart.
    const accountName = useMemo(() => {
        const known = new Map(accounts.map(a => [a.id, a.number ? `${a.number} · ${a.name}` : a.name]));
        return (r: ExpenseRow) => known.get(r.expenseAccountId) || r.expenseAccountName || 'Unknown account';
    }, [accounts]);
    const byAccount = useMemo(() => groupExpenses(rows, accountName), [rows, accountName]);
    const paidFrom = useMemo(() => groupExpenses(rows, r =>
        accounts.find(a => a.id === (r.settledAccountId || r.paymentAccountId))?.name || r.settledAccountName || r.paymentAccountName || 'Unknown account'), [rows, accounts]);
    const months = useMemo(() => byMonth(rows), [rows]);
    const unpaid = sumOf(rows.filter(r => isOnAccount(r, accounts)));
    const total = sumOf(rows);
    const repeatingOn = recurringExpenses.filter(e => e.status === 'active').length;

    const names = useMemo<ExpenseNames>(() => {
        const people = new Map(users.map(u => [u.id, u.name]));
        return {
            category: r => categoryOf(r, accounts),
            paidBy: r => paidByOf(r, accounts),
            person: r => people.get(r.createdBy || '') || '—',
        };
    }, [accounts, users]);

    const [download, making] = useGuardedAction(async () => {
        try {
            const { downloadExpenseReport } = await import('../../expenses-app/expenseReportPdf');
            await downloadExpenseReport({
                rows, range: period, settings: storeSettings, names, groupBy: { title: 'Account', of: accountName },
            });
        } catch (e) {
            console.error('Expense report failed', e);
            showToast('The PDF could not be made. Check your connection and try again.', 'error');
        }
    });

    return (
        <div className="space-y-4 pb-10">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold m3-text-on-surface tracking-tight">Expenses</h2>
                    <p className="text-sm m3-text-on-surface-variant mt-1">
                        {periodDates(period)} · Recorded in{' '}
                        <button type="button" className="exp-link" onClick={() => navigate('/expenses')}>Expenses</button>
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <PeriodPicker period={period} />
                    <button type="button" className="ak-btn-ghost ak-btn-sm" disabled={!ready || making || !rows.length} onClick={() => download()}>
                        <Icon name="picture_as_pdf" size={18} /> {making ? 'Making the PDF…' : 'PDF report'}
                    </button>
                </div>
            </div>

            {error ? (
                <Banner tone="bad">{error} <button type="button" className="exp-link" onClick={reload}>Try again</button></Banner>
            ) : !ready ? <SkeletonRows count={5} /> : !rows.length ? (
                <EmptyState icon="receipt_long" title="No expenses in this period"
                    body="Expenses are recorded in the Expenses app and reported here."
                    action={<button type="button" className="ak-btn-ghost" onClick={() => navigate('/expenses')}>Open Expenses</button>} />
            ) : (
                <>
                    <Figures items={[
                        { label: 'Total', value: money(total), note: `${rows.length} expense${rows.length === 1 ? '' : 's'}` },
                        { label: 'On account', value: money(unpaid), note: 'Owed, not paid yet' },
                        { label: 'Monthly', value: money(monthlyCost(recurringExpenses)), note: `Set to record themselves, ${repeatingOn} switched on` },
                    ]} />

                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
                        <div className="ak-stack ak-stack--sm">
                            <h3 className="ak-label">By account</h3>
                            {byAccount.map(g => (
                                <Fold
                                    key={g.key}
                                    title={(
                                        <>
                                            <span className="ak-row__name" style={{ display: 'block' }}>{g.key}</span>
                                            <span className="ak-row__meta" style={{ display: 'block' }}>
                                                {g.count} expense{g.count === 1 ? '' : 's'} · {Math.round(g.share * 100)}%
                                            </span>
                                        </>
                                    )}
                                    aside={<span className="ak-row__amount">{money(g.total)}</span>}
                                    open={open === g.key}
                                    onToggle={() => setOpen(open === g.key ? null : g.key)}
                                >
                                    <div className="ak-tablewrap">
                                        <table className="ak-table">
                                            <thead><tr><th>Date</th><th>Description</th><th>Paid by</th><th className="is-num">Amount</th></tr></thead>
                                            <tbody>
                                                {g.rows.map(r => (
                                                    <tr key={r.id}>
                                                        <td style={{ whiteSpace: 'nowrap' }}>{niceDate(r.date.slice(0, 10))}</td>
                                                        <td>{r.description}{r.reference && <span className="ak-note" style={{ display: 'block' }}>{r.reference}</span>}</td>
                                                        <td>{names.paidBy(r)}</td>
                                                        <td className="is-num" style={{ whiteSpace: 'nowrap' }}>{money(r.amount)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </Fold>
                            ))}
                        </div>

                        <div className="space-y-4">
                            <Card title="Paid from"><div className="py-2 px-1.5"><SpendBars groups={paidFrom} money={money} ariaLabel="Spending by money account" /></div></Card>
                            {months.length > 1 && (
                                <Card title="By month"><div className="py-2 px-1.5"><SpendBars groups={months} money={money} name={monthName} ariaLabel="Spending by month" /></div></Card>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ExpensesView;
