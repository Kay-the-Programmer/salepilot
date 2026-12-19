import React, { useState } from 'react';
import type { StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { useGuardedAction } from '../../hooks/useGuardedAction';
import { Banner, Field, Sheet } from '../standalone/AppKit';
import { Icon } from '../crm/CrmBits';
import { FilterPickers, PeriodDates, PeriodSelect, type FilterChoices } from './ExpenseBits';
import { filterExpenses, periodDates, sumOf, type ExpenseFilters, type ExpenseNames, type Period } from './expenseReport';
import { useExpenses } from './useExpenses';

/** Pick a period, see what it comes to, save the PDF. Opens on what the page shows. */
const ReportSheet: React.FC<{
    period: Period;
    filters: ExpenseFilters;
    choices: FilterChoices;
    names: ExpenseNames;
    settings: StoreSettings | null;
    onClose: () => void;
}> = ({ period: startPeriod, filters: startFilters, choices, names, settings, onClose }) => {
    const [period, setPeriod] = useState(startPeriod);
    // The search box is for finding one expense, not for what a report covers.
    const [filters, setFilters] = useState<ExpenseFilters>({ ...startFilters, search: '' });
    const [list, setList] = useState(true);
    const [failed, setFailed] = useState(false);
    const { rows: all, ready, error, reload } = useExpenses(period);
    const rows = filterExpenses(all, filters, names);

    const [download, making] = useGuardedAction(async () => {
        setFailed(false);
        try {
            const { downloadExpenseReport } = await import('./expenseReportPdf');
            await downloadExpenseReport({
                rows, range: period, settings, names, list,
                filters: [
                    filters.category && `Category: ${filters.category}`,
                    filters.paidBy && `Paid by: ${filters.paidBy}`,
                    filters.recordedBy && `Recorded by: ${filters.recordedBy}`,
                ].filter(Boolean) as string[],
            });
            onClose();
        } catch (e) {
            console.error('Expense report failed', e);
            setFailed(true);
        }
    });

    return (
        <Sheet
            title="Expense report"
            subtitle="A PDF to print, send or file."
            onClose={onClose}
            footer={(
                <button type="button" className="ak-btn" disabled={!ready || making || !rows.length} onClick={() => download()}>
                    <Icon name="download" size={18} /> {making ? 'Making the PDF…' : 'Download PDF'}
                </button>
            )}
        >
            <div className="ak-stack">
                <Field label="Period"><PeriodSelect value={period} onChange={setPeriod} /></Field>
                {period.id === 'custom' && <PeriodDates value={period} onChange={setPeriod} />}
                <div className="exp-pickers exp-pickers--wrap">
                    <FilterPickers value={filters} choices={choices} onChange={setFilters} />
                </div>
                <label className="exp-check">
                    <input type="checkbox" checked={list} onChange={e => setList(e.target.checked)} />
                    <span>List every expense<small>Turn off for the totals only.</small></span>
                </label>
                {error
                    ? <Banner tone="bad">{error} <button type="button" className="exp-link" onClick={reload}>Try again</button></Banner>
                    : (
                        <div className="ak-bill" aria-live="polite">
                            <div className="ak-bill__line">
                                <span>{periodDates(period)}</span>
                                <span>{ready ? `${rows.length} expense${rows.length === 1 ? '' : 's'}` : '…'}</span>
                            </div>
                            <div className="ak-bill__line is-total">
                                <span>Total</span>
                                <span>{ready ? formatCurrency(sumOf(rows), settings) : '…'}</span>
                            </div>
                        </div>
                    )}
                {failed && <Banner tone="bad">The PDF could not be made. Check your connection and try again.</Banner>}
            </div>
        </Sheet>
    );
};

export default ReportSheet;
