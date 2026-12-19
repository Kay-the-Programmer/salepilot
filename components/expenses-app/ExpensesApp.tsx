import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { RecurringExpense, StoreSettings, User } from '../../types';
import { api } from '../../services/api';
import { can } from '../../utils/rbac';
import { formatCurrency } from '../../utils/currency';
import { useToast } from '../../contexts/ToastContext';
import useConfirm from '../ui/useConfirm';
import AppShell from '../standalone/AppShell';
import {
    Banner, EmptyState, Figures, Picker, SearchBox, Segmented, Sheet, SkeletonRows, type FigureProps,
} from '../standalone/AppKit';
import { Icon } from '../crm/CrmBits';
import '../crm/crm.css';
import { niceDate } from '../accounting/booksApi';
import { ON_ACCOUNT } from '../accounting/expenseModel';
import ExpenseForm, { type ExpenseAccounts, type ExpenseFormTarget } from './ExpenseForm';
import MonthlyExpenses from './MonthlyExpenses';
import PaySheet from './PaySheet';
import ReportSheet from './ReportSheet';
import { FilterPickers, PeriodDates, SpendBars, categoryIcon, pickPeriod } from './ExpenseBits';
import {
    NO_FILTERS, PERIODS, byDay, categoryOf, dayHeading, filterExpenses, groupExpenses, isOnAccount, makePeriod,
    paidByOf, periodDates, previousPeriod, sumOf,
    type ExpenseFilters, type ExpenseNames, type ExpenseRow, type Period, type PeriodId,
} from './expenseReport';
import { useExpenses } from './useExpenses';

interface ExpensesAppProps {
    user: User;
    /** The store's people, to name who recorded what. Empty for staff, who may not list them. */
    users?: User[];
    storeSettings: StoreSettings | null;
    /** Expenses moved money: the rest of the app's copy of the books is out of date. */
    onDataChanged?: () => void;
    onExit: () => void;
    onLogout: () => void;
}

type Section = 'expenses' | 'monthly';
type Sort = 'newest' | 'biggest';

/** The everyday periods, as chips. Quarters and last year are in the report's longer list. */
const CHIPS: PeriodId[] = ['today', 'this_week', 'this_month', 'last_month', 'this_year', 'all', 'custom'];
const CHIP_OPTIONS = PERIODS.filter(p => CHIPS.includes(p.id));
/** How many rows to draw at a time: a year of expenses would stall a cheap phone. */
const PAGE = 60;
/** No dates: what is owed is owed, whichever month it was taken in. */
const EVER = { from: '', to: '' };
/** The categories that matter; the long tail opens on request. */
const TOP_CATEGORIES = 5;

/**
 * Every expense the shop records, and the one place it is recorded.
 *
 * A cashier holds `expenses:record`: they may record spending and see what they
 * recorded (the server scopes every read to them). Whoever holds
 * `expenses:manage` sees the whole shop's, and may correct, delete and repeat
 * them. Books reads the same expenses as a report and records nothing.
 */
export const ExpensesApp: React.FC<ExpensesAppProps> = ({ user, users = [], storeSettings, onDataChanged, onExit, onLogout }) => {
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const navigate = useNavigate();
    const location = useLocation();
    const canManage = can(user.role, 'expenses:manage');
    const section: Section = canManage && location.pathname.split('/')[2] === 'monthly' ? 'monthly' : 'expenses';
    const money = useCallback((n: number) => formatCurrency(n, storeSettings), [storeSettings]);

    const [accounts, setAccounts] = useState<ExpenseAccounts>({ expenseAccounts: [], paymentAccounts: [] });
    const [repeating, setRepeating] = useState<RecurringExpense[] | null>(null);
    const [repeatingError, setRepeatingError] = useState<string | null>(null);

    const [period, setPeriod] = useState<Period>(() => makePeriod('this_month'));
    const [filters, setFilters] = useState<ExpenseFilters>(NO_FILTERS);
    const [sort, setSort] = useState<Sort>('newest');
    const [shown, setShown] = useState(PAGE);
    const [allCategories, setAllCategories] = useState(false);
    /** Phones only: a desktop always shows the breakdown beside the list. */
    const [breakdownOpen, setBreakdownOpen] = useState(false);

    const [form, setForm] = useState<ExpenseFormTarget | null>(null);
    const [viewing, setViewing] = useState<ExpenseRow | null>(null);
    const [paying, setPaying] = useState<ExpenseRow | null>(null);
    const [reporting, setReporting] = useState(false);

    const { rows: all, ready, error, reload } = useExpenses(period);
    const before = useMemo(() => previousPeriod(period), [period]);
    const { rows: beforeAll, ready: beforeReady, error: beforeError } = useExpenses(before);

    const { rows: maybeOwed, reload: reloadOwed } = useExpenses(EVER, true);

    const loadAccounts = useCallback(async () => {
        try {
            const data = await api.get<ExpenseAccounts>('/expenses/accounts');
            setAccounts({ expenseAccounts: data?.expenseAccounts || [], paymentAccounts: data?.paymentAccounts || [] });
        } catch { /* the form says so, and opening it tries again */ }
    }, []);
    useEffect(() => { loadAccounts(); }, [loadAccounts]);

    const loadRepeating = useCallback(async () => {
        setRepeatingError(null);
        try { setRepeating(await api.get<RecurringExpense[]>('/recurring-expenses') || []); }
        catch (e: any) { setRepeatingError(e?.message || 'Could not load the monthly expenses.'); }
    }, []);
    useEffect(() => { if (canManage && section === 'monthly') loadRepeating(); }, [canManage, section, loadRepeating]);

    // The app's shared copy of the books is refreshed once, on the way out,
    // not after each of ten receipts being typed in.
    const changed = useRef(false);
    const tellApp = useRef(onDataChanged);
    tellApp.current = onDataChanged;
    useEffect(() => () => { if (changed.current) tellApp.current?.(); }, []);

    const openForm = useCallback((target: ExpenseFormTarget) => {
        if (!accounts.expenseAccounts.length) loadAccounts();
        setForm(target);
    }, [accounts.expenseAccounts.length, loadAccounts]);

    // /expenses?new opens straight on the form, for links from elsewhere.
    useEffect(() => {
        if (!new URLSearchParams(location.search).has('new')) return;
        setForm({ kind: 'new' });
        navigate(location.pathname, { replace: true });
    }, [location.search, location.pathname, navigate]);

    /* ------------------------------------------------------- what is on show */

    const names = useMemo<ExpenseNames>(() => {
        const people = new Map(users.map(u => [u.id, u.name]));
        return {
            category: r => categoryOf(r, accounts.expenseAccounts),
            paidBy: r => paidByOf(r, accounts.paymentAccounts),
            person: r => people.get(r.createdBy || '') || (r.createdBy === user.id ? user.name : 'Someone who has left'),
        };
    }, [users, user.id, user.name, accounts]);

    const rows = useMemo(() => filterExpenses(all, filters, names), [all, filters, names]);
    const total = sumOf(rows);
    const choices = useMemo(() => {
        const of = (by: (r: ExpenseRow) => string) => [...new Set(all.map(by))];
        return { category: of(names.category), paidBy: of(names.paidBy), recordedBy: canManage ? of(names.person) : [] };
    }, [all, names, canManage]);

    // The breakdown ignores its own filter, or picking a category would leave
    // a chart of that one category and no way to see what to pick next.
    const categories = useMemo(
        () => groupExpenses(filterExpenses(all, { ...filters, category: '' }, names), names.category),
        [all, filters, names],
    );
    const owed = useMemo(() => maybeOwed.filter(r => isOnAccount(r, accounts.paymentAccounts)), [maybeOwed, accounts]);

    const filtering = !!(filters.search || filters.category || filters.paidBy || filters.recordedBy);
    const setFilter = (patch: Partial<ExpenseFilters>) => setFilters(f => ({ ...f, ...patch }));
    useEffect(() => { setShown(PAGE); }, [period, filters, sort]);

    const compared = ((): string => {
        if (!before || !beforeReady || beforeError) return '';
        const then = sumOf(filterExpenses(beforeAll, filters, names));
        if (!then) return '';
        const change = Math.round(((total - then) / then) * 100);
        if (!change) return `About the same as ${before.label}`;
        return `${Math.abs(change)}% ${change > 0 ? 'more than' : 'less than'} ${before.label}`;
    })();

    const figures: FigureProps[] = [
        {
            label: canManage ? 'Spent' : 'You recorded', value: money(total),
            note: [`${rows.length} expense${rows.length === 1 ? '' : 's'}`, compared || periodDates(period)].join(' · '),
        },
    ];
    const showingOwed = filters.paidBy === ON_ACCOUNT;
    if (owed.length || showingOwed) {
        figures.push({
            label: 'Still to pay', value: money(sumOf(owed)),
            note: showingOwed ? 'Tap to go back to this month' : `${owed.length} on account. Tap to see ${owed.length === 1 ? 'it' : 'them'}`,
            active: showingOwed,
            // Whatever month each was taken in: an old one is the one to notice.
            onClick: () => {
                setPeriod(makePeriod(showingOwed ? 'this_month' : 'all'));
                setFilters(showingOwed ? NO_FILTERS : { ...NO_FILTERS, paidBy: ON_ACCOUNT });
            },
        });
    }

    const ordered = sort === 'biggest' ? [...rows].sort((a, b) => b.amount - a.amount) : rows;
    const visible = ordered.slice(0, shown);
    // A day's total is of the whole day, even when the page stops halfway through it.
    const dayTotals = useMemo(() => new Map(byDay(rows).map(g => [g.key, g.total])), [rows]);

    /* --------------------------------------------------------------- actions */

    const saved = (message: string, offline: boolean) => {
        const wasRepeating = form?.kind === 'repeating' || (form?.kind === 'new' && form.repeating);
        setForm(null);
        setPaying(null);
        setViewing(null);
        changed.current = true;
        showToast(message, offline ? 'info' : 'success');
        if (offline) return;
        reload();
        reloadOwed();
        if (wasRepeating || section === 'monthly') loadRepeating();
    };

    const remove = async (kind: 'expense' | 'repeating', item: { id: string; description: string; amount: number }) => {
        const ok = await confirm({
            title: kind === 'expense' ? 'Delete this expense?' : 'Delete this monthly expense?',
            message: kind === 'expense'
                ? `${item.description}, ${money(item.amount)}. It also comes out of your books.`
                : `${item.description} will not be recorded again. Expenses it already recorded stay.`,
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!ok) return;
        try {
            const result: any = await api.delete(`/${kind === 'expense' ? 'expenses' : 'recurring-expenses'}/${item.id}`);
            setForm(null);
            setViewing(null);
            changed.current = true;
            showToast(result?.offline ? 'No internet. It will be deleted when you are back online.' : 'Deleted', result?.offline ? 'info' : 'success');
            if (result?.offline) return;
            if (kind === 'expense') { reload(); reloadOwed(); } else loadRepeating();
        } catch (e: any) {
            showToast(e?.body?.message || e?.message || 'Could not delete it.', 'error');
        }
    };

    const undoPayment = async (expense: ExpenseRow) => {
        const ok = await confirm({
            title: 'Not paid after all?',
            message: `${expense.description}, ${money(expense.amount)}, goes back to still to pay, and the payment comes out of your books.`,
            confirmLabel: 'Not paid',
        });
        if (!ok) return;
        try {
            const result: any = await api.delete(`/expenses/${expense.id}/payment`);
            saved(result?.offline ? 'No internet. It will be changed when you are back online.' : 'Back to still to pay', !!result?.offline);
        } catch (e: any) {
            showToast(e?.body?.message || e?.message || 'Could not change it.', 'error');
        }
    };

    const renderRow = (r: ExpenseRow, withDate = false) => (
        <button key={r.id} type="button" className="ak-row exp-row" onClick={() => setViewing(r)}>
            <span className="exp-row__icon"><Icon name={categoryIcon(names.category(r))} size={20} /></span>
            <span className="ak-row__main">
                <span className="ak-row__name" style={{ display: 'block' }}>{r.description}</span>
                <span className="ak-row__meta" style={{ display: 'block' }}>
                    {[withDate && niceDate(r.date.slice(0, 10)), names.category(r), names.paidBy(r), canManage && users.length > 1 && names.person(r)]
                        .filter(Boolean).join(' · ')}
                </span>
            </span>
            <span className="ak-row__amount">{money(r.amount)}</span>
        </button>
    );

    const list = () => {
        if (error) return <Banner tone="bad">{error} <button type="button" className="exp-link" onClick={reload}>Try again</button></Banner>;
        if (!ready) return <SkeletonRows count={6} />;
        if (!rows.length) {
            return filtering
                ? <EmptyState icon="search_off" title="Nothing matches" body="No expense in this period fits those filters."
                    action={<button type="button" className="ak-btn-ghost" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>} />
                : <EmptyState icon="receipt_long" title={period.id === 'all' ? 'No expenses yet' : 'Nothing spent in this period'}
                    body="Rent, transport, airtime, wages: record them here and your profit is the real one."
                    action={<button type="button" className="ak-btn" onClick={() => openForm({ kind: 'new' })}><Icon name="add" size={18} /> Record expense</button>} />;
        }
        return (
            <>
                {sort === 'biggest'
                    ? <div className="ak-card ak-rows" style={{ overflow: 'hidden' }}>{visible.map(r => renderRow(r, true))}</div>
                    : byDay(visible).map(day => (
                        <section className="exp-day" key={day.key}>
                            <h3 className="exp-day__head"><span>{dayHeading(day.key)}</span><span>{money(dayTotals.get(day.key) ?? day.total)}</span></h3>
                            <div className="ak-card ak-rows" style={{ overflow: 'hidden' }}>{day.rows.map(r => renderRow(r))}</div>
                        </section>
                    ))}
                {ordered.length > shown && (
                    <button type="button" className="ak-btn-ghost exp-more" onClick={() => setShown(n => n + PAGE)}>
                        Show more ({ordered.length - shown} left)
                    </button>
                )}
            </>
        );
    };

    const viewingOwed = !!viewing && isOnAccount(viewing, accounts.paymentAccounts);
    const topCategories = allCategories ? categories : categories.slice(0, TOP_CATEGORIES);

    return (
        <AppShell
            user={user}
            route="expenses"
            brandLabel="Expenses"
            navLabel="Expenses navigation"
            nav={[
                { id: 'expenses', label: 'Expenses', icon: 'receipt_long' },
                ...(canManage ? [{ id: 'monthly' as const, label: 'Monthly', icon: 'repeat' }] : []),
            ]}
            active={section}
            onNavigate={(id: Section) => navigate(id === 'monthly' ? '/expenses/monthly' : '/expenses')}
            onExit={onExit}
            onLogout={onLogout}
            assistant={false}
        >
            <main className="ak-page exp-page">
                <header className="ak-head">
                    <div className="ak-head__text">
                        <h1 className="ak-head__title">{section === 'monthly' ? 'Monthly expenses' : 'Expenses'}</h1>
                        <p className="ak-head__sub">
                            {section === 'monthly' ? 'Costs that record themselves when they are due.'
                                : canManage ? 'Everything the shop spends, in one place.' : 'What you have spent for the shop.'}
                        </p>
                    </div>
                    <div className="ak-head__actions">
                        {section === 'monthly' ? (
                            <button type="button" className="ak-btn" onClick={() => openForm({ kind: 'new', repeating: true })}>
                                <Icon name="add" size={18} /> Add
                            </button>
                        ) : (
                            <>
                                <button type="button" className="ak-btn-ghost" onClick={() => setReporting(true)}>
                                    <Icon name="picture_as_pdf" size={18} /> PDF report
                                </button>
                                <button type="button" className="ak-btn" onClick={() => openForm({ kind: 'new' })}>
                                    <Icon name="add" size={18} /> Record expense
                                </button>
                            </>
                        )}
                    </div>
                </header>

                {section === 'monthly' ? (
                    <MonthlyExpenses
                        list={repeating} error={repeatingError} accounts={accounts.expenseAccounts} money={money}
                        onAdd={() => openForm({ kind: 'new', repeating: true })}
                        onOpen={expense => openForm({ kind: 'repeating', expense })}
                        onRetry={loadRepeating}
                    />
                ) : (
                    <>
                        <div className="exp-period">
                            <Segmented<PeriodId> options={CHIP_OPTIONS} value={period.id} ariaLabel="Period"
                                onChange={id => setPeriod(p => pickPeriod(id, p))} />
                            {period.id === 'custom' && <PeriodDates value={period} onChange={setPeriod} />}
                        </div>

                        {ready && !error && <Figures items={figures} />}

                        <div className={categories.length > 1 ? 'exp-cols' : undefined}>
                            {ready && categories.length > 1 && (
                                <aside className={`exp-side ak-card${breakdownOpen ? ' is-open' : ''}`}>
                                    <button type="button" className="exp-foldbtn" aria-expanded={breakdownOpen} onClick={() => setBreakdownOpen(v => !v)}>
                                        <span className="ak-label">Where it went</span>
                                        <span>{filters.category || `Most on ${categories[0].key}, ${Math.round(categories[0].share * 100)}%`}</span>
                                        <Icon name="expand_more" size={20} />
                                    </button>
                                    <div className="exp-cardhead">
                                        <h2 className="ak-label">Where it went</h2>
                                        {filters.category && <button type="button" className="exp-link ak-note" onClick={() => setFilter({ category: '' })}>Show all</button>}
                                    </div>
                                    <div className="exp-cardbody">
                                        <SpendBars groups={topCategories} money={money} ariaLabel="Spending by category"
                                            picked={filters.category}
                                            onPick={key => setFilter({ category: filters.category === key ? '' : key })} />
                                        {categories.length > TOP_CATEGORIES && (
                                            <button type="button" className={`ak-more${allCategories ? ' is-open' : ''}`} style={{ paddingLeft: 10 }}
                                                aria-expanded={allCategories} onClick={() => setAllCategories(v => !v)}>
                                                {allCategories ? 'Fewer' : `${categories.length - TOP_CATEGORIES} more`} <Icon name="expand_more" size={18} />
                                            </button>
                                        )}
                                    </div>
                                </aside>
                            )}

                            <section className="exp-main" aria-label="Expenses">
                                {(all.length > 0 || filtering) && (
                                    <div className="exp-tools">
                                        <SearchBox value={filters.search} onChange={search => setFilter({ search })} placeholder="Search expenses" />
                                        <div className="exp-pickers">
                                            <FilterPickers value={filters} choices={choices} onChange={setFilters} />
                                            <Picker<Sort> value={sort} onChange={setSort} ariaLabel="Sort"
                                                options={[{ id: 'newest', label: 'Newest first' }, { id: 'biggest', label: 'Biggest first' }]} />
                                            {filtering && <button type="button" className="exp-link ak-note" onClick={() => setFilters(NO_FILTERS)}>Clear</button>}
                                        </div>
                                    </div>
                                )}
                                {list()}
                            </section>
                        </div>
                    </>
                )}
            </main>

            {viewing && !form && !paying && (
                <Sheet
                    title={viewing.description}
                    onClose={() => setViewing(null)}
                    footerRow
                    footer={canManage ? (
                        <>
                            <button type="button" className="ak-btn-danger" onClick={() => remove('expense', viewing)}>Delete</button>
                            <button type="button" className={viewingOwed ? 'ak-btn-ghost' : 'ak-btn'} onClick={() => openForm({ kind: 'expense', expense: viewing })}>Edit</button>
                            {viewingOwed && <button type="button" className="ak-btn" onClick={() => setPaying(viewing)}>Mark as paid</button>}
                        </>
                    ) : undefined}
                >
                    <div className="exp-total">{money(viewing.amount)}</div>
                    <dl className="exp-facts">
                        <dt>Date</dt><dd>{niceDate(viewing.date.slice(0, 10))}</dd>
                        <dt>Category</dt><dd>{names.category(viewing)}</dd>
                        <dt>Paid by</dt><dd>{names.paidBy(viewing)}</dd>
                        {viewing.settledOn && (
                            <>
                                <dt>Paid on</dt>
                                <dd>
                                    {niceDate(viewing.settledOn.slice(0, 10))}
                                    {canManage && <> <button type="button" className="exp-link" onClick={() => undoPayment(viewing)}>Undo</button></>}
                                </dd>
                            </>
                        )}
                        <dt>Recorded by</dt><dd>{names.person(viewing)}</dd>
                        {viewing.reference && <><dt>Receipt number</dt><dd>{viewing.reference}</dd></>}
                        {canManage && viewing.expenseAccountName && <><dt>In your books</dt><dd>{viewing.expenseAccountName}</dd></>}
                    </dl>
                    {!canManage && <p className="ak-note" style={{ marginTop: 16 }}>Something wrong? Ask the owner to correct it.</p>}
                </Sheet>
            )}

            {paying && (
                <PaySheet expense={paying} amount={money(paying.amount)} paymentAccounts={accounts.paymentAccounts}
                    settings={storeSettings} onClose={() => setPaying(null)} onPaid={saved} />
            )}

            {form && (
                <ExpenseForm
                    target={form} accounts={accounts} settings={storeSettings} canRepeat={canManage}
                    onClose={() => setForm(null)} onSaved={saved}
                    onDelete={form.kind === 'repeating' ? () => remove('repeating', form.expense) : undefined}
                />
            )}

            {reporting && (
                <ReportSheet period={period} filters={filters} choices={choices} names={names} settings={storeSettings}
                    onClose={() => setReporting(false)} />
            )}
        </AppShell>
    );
};

export default ExpensesApp;
