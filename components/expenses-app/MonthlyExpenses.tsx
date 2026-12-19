import React from 'react';
import type { RecurringExpense } from '../../types';
import { Banner, Chip, EmptyState, Figures, SkeletonRows } from '../standalone/AppKit';
import { Icon } from '../crm/CrmBits';
import { niceDate } from '../accounting/booksApi';
import type { ExpenseAccountChoice } from '../accounting/expenseModel';
import { categoryIcon } from './ExpenseBits';
import { categoryOf, frequencyLabel, monthlyCost, type ExpenseRow } from './expenseReport';

/** Rent, wages, the internet: entered once, recorded each time it comes round. */
const MonthlyExpenses: React.FC<{
    list: RecurringExpense[] | null;
    error: string | null;
    accounts: ExpenseAccountChoice[];
    money: (n: number) => string;
    onAdd: () => void;
    onOpen: (expense: RecurringExpense) => void;
    onRetry: () => void;
}> = ({ list, error, accounts, money, onAdd, onOpen, onRetry }) => {
    if (error) return <Banner tone="bad">{error} <button type="button" className="exp-link" onClick={onRetry}>Try again</button></Banner>;
    if (!list) return <SkeletonRows count={4} />;
    if (!list.length) {
        return (
            <EmptyState icon="repeat" title="No monthly expenses yet"
                body="Set up rent, wages or internet once, and SalePilot records it each time it is due."
                action={<button type="button" className="ak-btn" onClick={onAdd}><Icon name="add" size={18} /> Add monthly expense</button>} />
        );
    }

    const on = list.filter(e => e.status === 'active');
    const next = [...on].sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate))[0];
    // What is running first, soonest due first.
    const sorted = [...list].sort((a, b) =>
        Number(b.status === 'active') - Number(a.status === 'active') || a.nextRunDate.localeCompare(b.nextRunDate));

    return (
        <>
            <Figures items={[
                { label: 'About each month', value: money(monthlyCost(list)), note: `${on.length} switched on` },
                ...(next ? [{ label: 'Next', value: niceDate(next.nextRunDate.slice(0, 10)), note: `${next.description}, ${money(next.amount)}` }] : []),
            ]} />
            <div className="ak-card ak-rows" style={{ overflow: 'hidden' }}>
                {sorted.map(e => (
                    <button key={e.id} type="button" className="ak-row exp-row" onClick={() => onOpen(e)}>
                        <span className="exp-row__icon"><Icon name={categoryIcon(categoryOf(e as unknown as ExpenseRow, accounts))} size={20} /></span>
                        <span className="ak-row__main">
                            <span className="ak-row__name" style={{ display: 'block' }}>{e.description}</span>
                            <span className="ak-row__meta" style={{ display: 'block' }}>
                                {frequencyLabel(e.frequency)}{e.status === 'active' ? ` · next ${niceDate(e.nextRunDate.slice(0, 10))}` : ''}
                            </span>
                        </span>
                        <span className="exp-row__end">
                            <span className="ak-row__amount">{money(e.amount)}</span>
                            {e.status !== 'active' && <Chip tone={e.status === 'paused' ? 'warn' : 'neutral'}>{e.status === 'paused' ? 'Paused' : 'Stopped'}</Chip>}
                        </span>
                    </button>
                ))}
            </div>
        </>
    );
};

export default MonthlyExpenses;
