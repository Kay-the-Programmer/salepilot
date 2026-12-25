import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sale, StoreSettings } from '../../types';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/currency';
import { niceDate } from '../../utils/date';
import { dial } from '../contacts/ContactBits';
import ReceiveCustomerPaymentModal from '../accounting/ReceiveCustomerPaymentModal';
import { dueLabel, Owing, OwingCustomer, owingTotals, searchOwing } from './collectModel';
import PosIcon from './PosIcon';

/**
 * Collect: who owes the shop, whoever should have paid first on top, and
 * taking their money without leaving the till.
 */
export const CollectView: React.FC<{
    storeSettings: StoreSettings;
    /** Owners can turn on automatic messages to customers. */
    canManageReminders: boolean;
    onPaid?: () => void;
    onStartSelling: () => void;
}> = ({ storeSettings, canManageReminders, onPaid, onStartSelling }) => {
    const navigate = useNavigate();
    const [data, setData] = useState<Owing | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [term, setTerm] = useState('');
    const [paying, setPaying] = useState<OwingCustomer | null>(null);
    const latest = useRef(0);

    const load = useCallback(async () => {
        const mine = ++latest.current;
        setLoading(true);
        try {
            const next = await api.get<Owing>('/customers/owing');
            if (mine !== latest.current) return;
            setData(next);
            setError('');
        } catch (e: any) {
            if (mine === latest.current) setError(e?.message || 'Could not load who owes.');
        } finally {
            if (mine === latest.current) setLoading(false);
        }
    }, []);
    useEffect(() => { void load(); return () => { latest.current++; }; }, [load, storeSettings?.storeId]);

    const money = (n: number) => formatCurrency(n, storeSettings);
    const customers = data?.customers ?? [];
    const shown = useMemo(() => searchOwing(data?.customers ?? [], term), [data, term]);
    const totals = data ? owingTotals(data) : { owed: 0, overdue: 0, late: 0 };

    // The payment sheet works from sales; what is owed is already net of
    // part payments and returns.
    const invoices = useMemo(() => (paying?.invoices ?? []).map(i => ({
        transactionId: i.saleId, customerId: paying!.customerId, timestamp: i.soldAt, dueDate: i.dueDate ?? undefined,
        total: i.owed, amountPaid: 0, paymentStatus: 'unpaid',
    }) as unknown as Sale), [paying]);

    return (
        <div className="tabs-view">
            <div className="tabs-view__head">
                <div>
                    <h2 className="tabs-view__title">{data ? `${money(totals.owed)} to collect` : 'Collect'}</h2>
                    {customers.length > 0 && (
                        <p className="tabs-view__sub">
                            {customers.length} {customers.length === 1 ? 'customer' : 'customers'}
                            {totals.late > 0 && <> · <strong className="collect__late">{money(totals.overdue)} overdue</strong></>}
                        </p>
                    )}
                </div>
                <button type="button" className="tabs-view__refresh" onClick={load} disabled={loading}>
                    <PosIcon name="refresh" size={18} /> {loading ? 'Loading…' : 'Refresh'}
                </button>
            </div>

            {error && (
                <div className="tabs-view__error" role="alert">
                    <PosIcon name="cloud_off" size={20} />
                    <p>{error}{data ? ' Showing the last list loaded.' : ''}</p>
                </div>
            )}

            {data && !data.remindersOn && canManageReminders && customers.length > 0 && (
                <p className="collect__tip">
                    Customers are not being reminded automatically.{' '}
                    <button type="button" onClick={() => navigate('/crm/followups')}>Set up reminders</button>
                </p>
            )}

            {data && customers.length === 0 && (
                <div className="tabs-view__empty">
                    <PosIcon name="check_circle" size={40} />
                    <p style={{ fontWeight: 700 }}>Nobody owes you anything</p>
                    <p style={{ marginTop: 4 }}>When you sell with “Pay later”, the customer shows here until they have paid.</p>
                    <button type="button" className="v2-btn v2-btn--primary" style={{ marginTop: 16, minHeight: 48 }} onClick={onStartSelling}>
                        <PosIcon name="point_of_sale" size={20} /> Back to the till
                    </button>
                </div>
            )}

            {customers.length > 0 && (
                <input
                    type="search"
                    className="cart__input collect__search"
                    value={term}
                    onChange={e => setTerm(e.target.value)}
                    placeholder="Name, phone or receipt number"
                    aria-label="Find a customer who owes"
                />
            )}
            {customers.length > 0 && shown.length === 0 && <p className="tabs-view__sub">Nobody who owes matches “{term.trim()}”.</p>}

            <ul className="tabs-view__list">
                {shown.map(c => {
                    const due = dueLabel(c.dueOn, data!.today);
                    return (
                        <li key={c.customerId} className="tabcard">
                            <button type="button" className="tabcard__main" onClick={() => setPaying(c)} aria-label={`Take a payment from ${c.name}`}>
                                <span className="tabcard__label">{c.name}</span>
                                <span className="tabcard__meta">
                                    <span className={due.late ? 'collect__late' : undefined}>{due.text}</span>
                                    {' · '}{niceDate(c.dueOn)}
                                    {c.invoices.length > 1 ? ` · ${c.invoices.length} sales` : ''}
                                </span>
                            </button>
                            <span className="tabcard__total">{money(c.owed)}</span>
                            <span className="tabcard__actions">
                                {c.phone && (
                                    <a href={dial(c.phone)} className="collect__call" aria-label={`Call ${c.name}`} title={c.phone}>
                                        <PosIcon name="call" size={20} />
                                    </a>
                                )}
                            </span>
                            <button type="button" className="v2-btn v2-btn--primary" onClick={() => setPaying(c)}>Collect</button>
                        </li>
                    );
                })}
            </ul>

            {paying && (
                <ReceiveCustomerPaymentModal
                    isOpen
                    onClose={() => setPaying(null)}
                    customers={[{ id: paying.customerId, name: paying.name }]}
                    sales={invoices}
                    storeSettings={storeSettings}
                    customerId={paying.customerId}
                    onPaid={() => { void load(); onPaid?.(); }}
                />
            )}
        </div>
    );
};

export default CollectView;
