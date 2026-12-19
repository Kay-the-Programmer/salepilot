import React from 'react';
import { Field, Picker } from '../standalone/AppKit';
import {
    PERIODS, makePeriod, type ExpenseFilters, type ExpenseGroup, type Period, type PeriodId,
} from './expenseReport';
import './expenses.css';

const CATEGORY_ICON: Record<string, string> = {
    Rent: 'apartment', Utilities: 'bolt', Supplies: 'shopping_bag', Salaries: 'groups',
    Transport: 'local_shipping', Marketing: 'campaign', Taxes: 'account_balance',
    Kitchen: 'restaurant', Other: 'receipt_long',
};
export const categoryIcon = (name: string) => CATEGORY_ICON[name] ?? 'receipt_long';

/** Switches period, keeping the dates on screen when someone goes to choose their own. */
export const pickPeriod = (id: PeriodId, current: Period): Period =>
    id === 'custom' ? { ...(current.from ? current : makePeriod('this_month')), id } : makePeriod(id);

/** The From and To boxes behind "Choose dates". */
export const PeriodDates: React.FC<{ value: Period; onChange: (p: Period) => void }> = ({ value, onChange }) => (
    <div className="exp-dates">
        <Field label="From">
            <input type="date" className="ak-input" value={value.from} max={value.to || undefined}
                onChange={e => onChange({ ...value, id: 'custom', from: e.target.value })} />
        </Field>
        <Field label="To">
            <input type="date" className="ak-input" value={value.to} min={value.from || undefined}
                onChange={e => onChange({ ...value, id: 'custom', to: e.target.value })} />
        </Field>
    </div>
);

export const PeriodSelect: React.FC<{ value: Period; onChange: (p: Period) => void }> = ({ value, onChange }) => (
    <select className="ak-input" aria-label="Period" value={value.id}
        onChange={e => onChange(pickPeriod(e.target.value as PeriodId, value))}>
        {PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
    </select>
);

export interface FilterChoices { category: string[]; paidBy: string[]; recordedBy: string[] }

/** Category, paid by, recorded by. A picker with nothing to choose between is left out. */
export const FilterPickers: React.FC<{
    value: ExpenseFilters;
    choices: FilterChoices;
    onChange: (f: ExpenseFilters) => void;
}> = ({ value, choices, onChange }) => {
    const pick = (key: keyof FilterChoices, all: string) => {
        // The chosen one stays listed even when the period holds none of it.
        const options = [...new Set([...choices[key], value[key]].filter(Boolean))].sort((a, b) => a.localeCompare(b));
        if (options.length < 2 && !value[key]) return null;
        return (
            <Picker<string>
                value={value[key]}
                onChange={v => onChange({ ...value, [key]: v })}
                ariaLabel={all}
                options={[{ id: '', label: all }, ...options.map(o => ({ id: o, label: o }))]}
            />
        );
    };
    return <>{pick('category', 'All categories')}{pick('paidBy', 'Paid any way')}{pick('recordedBy', 'Recorded by anyone')}</>;
};

/**
 * Where the money went, biggest first. One colour, because the length already
 * says how much and the name says what; the figures are printed on every row.
 * Given `onPick`, a row is the filter for what it counts.
 */
export const SpendBars: React.FC<{
    groups: ExpenseGroup[];
    money: (n: number) => string;
    ariaLabel: string;
    picked?: string;
    onPick?: (key: string) => void;
    name?: (key: string) => string;
}> = ({ groups, money, ariaLabel, picked, onPick, name = k => k }) => {
    const most = Math.max(...groups.map(g => g.total), 0) || 1;
    return (
        <ul className="exp-bars" aria-label={ariaLabel}>
            {groups.map(g => {
                const body = (
                    <>
                        <span className="exp-bar__name">{name(g.key)}</span>
                        <span className="exp-bar__share">{Math.round(g.share * 100)}%</span>
                        <span className="exp-bar__value">{money(g.total)}</span>
                        <span className="exp-bar__track" aria-hidden="true">
                            <span style={{ width: `${Math.max(1, (g.total / most) * 100)}%` }} />
                        </span>
                    </>
                );
                return (
                    <li key={g.key}>
                        {onPick ? (
                            <button type="button" className={`exp-bar${picked === g.key ? ' is-on' : ''}`}
                                aria-pressed={picked === g.key} onClick={() => onPick(g.key)}>{body}</button>
                        ) : <div className="exp-bar">{body}</div>}
                    </li>
                );
            })}
        </ul>
    );
};
