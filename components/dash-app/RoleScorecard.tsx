import React, { useEffect, useMemo, useState } from 'react';
import { StoreSettings, User } from '../../types';
import { api } from '../../services/api';
import { Icon } from '../crm/CrmBits';
import { formatMoney } from '../crm/crmModel';
import { DashRange, rangeDates, rangeLabel } from './dashboardModel';
import { QuickActions } from './DashBits';
import { StatCard, StatGrid } from '../ui/StatCard';
import PeriodPicker from './PeriodPicker';
import { CARD_META, ReportCardKey, Scorecard } from '../../utils/reportCards';

interface RoleScorecardProps {
    user: User;
    storeSettings?: StoreSettings | null;
    range: DashRange;
    onRange: (r: DashRange) => void;
    onNewSale: () => void;
    onInventory: () => void;
}

const greeting = () => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning';
    if (h >= 12 && h < 17) return 'Good afternoon';
    return 'Good evening';
};

/** Title case a payment-method id like `mobile_money`. */
const methodLabel = (m: string) =>
    (m || 'Other').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/**
 * What a cashier sees on the Reports app.
 *
 * Before this they saw nothing: the web hid /dash from `staff` outright, and
 * the Android app offered a Reports tab that answered 403 with a red "Failed to
 * load". /reports/dashboard carries the shop's margins and books, so the answer
 * was never to hand them that — it was to give them their own figures.
 *
 * EVERY number here comes from GET /reports/scorecard, which decides what this
 * role may be shown and what the owner has switched on. Nothing is computed
 * here and nothing is filtered here: a card absent from `cards` is a card the
 * server did not grant, so there is no version of this component that can leak
 * a figure by rendering the wrong branch. That is deliberate — the previous
 * design drew the line in the UI, which is exactly how a staff token ended up
 * able to read per-product margins.
 */
export const RoleScorecard: React.FC<RoleScorecardProps> = ({
    user, storeSettings, range, onRange, onNewSale, onInventory,
}) => {
    const firstName = user?.name?.split(' ')[0] || 'there';

    // The period's "now" is PINNED, the same way DashboardApp pins it: an
    // open-ended preset ("This Week" runs to the current instant) otherwise
    // resolves to a slightly different end on every render, so each render
    // builds a new request URL and the fetch loops.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { setNow(Date.now()); }, [range]);

    const { startDate, endDate } = useMemo(() => rangeDates(range, now), [range, now]);

    const [data, setData] = useState<Scorecard | null>(null);
    const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

    useEffect(() => {
        let cancelled = false;
        setState('loading');
        (async () => {
            try {
                const res = await api.get<Scorecard>(
                    `/reports/scorecard?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
                );
                if (cancelled) return;
                setData(res);
                setState('ready');
            } catch {
                if (cancelled) return;
                setState('error');
            }
        })();
        return () => { cancelled = true; };
    }, [startDate, endDate]);

    const cards: ReportCardKey[] = data?.cards || [];
    const has = (k: ReportCardKey) => cards.includes(k);
    const m = data?.metrics || {};
    const label = rangeLabel(range);

    const header = (
        <div className="dash-welcome">
            <div>
                <h2 className="dash-welcome__title">{greeting()}, {firstName}</h2>
                {/* The label is a noun phrase ("This Week", "Last Month", "All
                    Time"), so it is set off rather than slotted into a sentence
                    — "How your this week is going" is what that produced. */}
                <p className="dash-welcome__sub">How you're doing &middot; {label}</p>
            </div>
            <PeriodPicker range={range} onRange={onRange} />
        </div>
    );

    if (state === 'loading') {
        return (
            <main className="crm-main crm-section-fade">
                {header}
                <div className="dash-empty"><Icon name="hourglass_top" size={32} /><p>Adding up your sales…</p></div>
            </main>
        );
    }

    if (state === 'error') {
        return (
            <main className="crm-main crm-section-fade">
                {header}
                <div className="dash-empty">
                    <Icon name="cloud_off" size={32} />
                    <p>Your figures could not be loaded just now. They will be here when the connection is back.</p>
                </div>
            </main>
        );
    }

    // A shop owner may switch every card off. Say so plainly rather than
    // showing an empty page that reads as a fault.
    if (cards.length === 0) {
        return (
            <main className="crm-main crm-section-fade">
                {header}
                <div className="dash-empty">
                    <Icon name="visibility_off" size={32} />
                    <p>Your shop has not switched any figures on for your role yet. Ask the owner.</p>
                </div>
            </main>
        );
    }

    // Left out when there is nothing to compare with, rather than claiming a
    // 100% rise off a zero baseline.
    const trend = m.myTrend;
    const revenueDelta = trend && trend.previousRevenue > 0
        ? ((trend.revenue - trend.previousRevenue) / trend.previousRevenue) * 100
        : null;

    return (
        <main className="crm-main crm-section-fade">
            {header}

            {has('my_sales') && m.mySales && (
                <StatGrid cols={2}>
                    <StatCard big icon="payments" label={`${label}'s sales`} value={formatMoney(m.mySales.revenue, storeSettings)} delta={revenueDelta} note="Rung up by you" />
                    {has('store_takings') && m.storeTakings && (
                        <StatCard big icon="storefront" label="The shop's takings" value={formatMoney(m.storeTakings.revenue, storeSettings)}
                            note={`${m.storeTakings.transactions.toLocaleString()} transactions, whole shop`} />
                    )}
                </StatGrid>
            )}
            {!(has('my_sales') && m.mySales) && has('store_takings') && m.storeTakings && (
                <StatGrid cols={2}>
                    <StatCard big icon="storefront" label="The shop's takings" value={formatMoney(m.storeTakings.revenue, storeSettings)}
                        note={`${m.storeTakings.transactions.toLocaleString()} transactions, whole shop`} />
                </StatGrid>
            )}

            <StatGrid cols={4}>
                {has('my_basket') && m.myBasket && (
                    <StatCard icon="shopping_basket" label="My average sale" value={formatMoney(m.myBasket.averageBasket, storeSettings)} note="Per transaction" />
                )}
                {has('my_transactions') && m.myTransactions && (
                    <StatCard icon="receipt_long" label="My transactions" value={m.myTransactions.transactions.toLocaleString()}
                        note={`${m.myTransactions.units.toLocaleString()} ${m.myTransactions.units === 1 ? 'item' : 'items'} sold`} />
                )}
                {has('my_credit_given') && m.myCreditGiven && (
                    <StatCard icon="schedule" label="Credit I gave" value={formatMoney(m.myCreditGiven.outstanding, storeSettings)}
                        note={`${m.myCreditGiven.sales} ${m.myCreditGiven.sales === 1 ? 'sale' : 'sales'} still owing`} tone={m.myCreditGiven.sales > 0 ? 'warn' : 'neutral'} />
                )}
                {has('my_returns') && m.myReturns && (
                    <StatCard icon="assignment_return" label="Returns I processed" value={m.myReturns.returns.toLocaleString()}
                        note={`${formatMoney(m.myReturns.refunded, storeSettings)} refunded`} />
                )}
                {has('low_stock') && m.lowStock && (
                    <StatCard icon="inventory" label="Running low" value={`${m.lowStock.count.toLocaleString()} ${m.lowStock.count === 1 ? 'item' : 'items'}`}
                        tone={m.lowStock.count > 0 ? 'warn' : 'neutral'} onClick={onInventory} hint="Open stock"
                        note={m.lowStock.outOfStock > 0 ? `${m.lowStock.outOfStock} already out` : (m.lowStock.items[0]?.name || 'All stocked up')} />
                )}
            </StatGrid>

            <QuickActions actions={[
                { icon: 'add_shopping_cart', label: 'New Sale', run: onNewSale, primary: true },
                { icon: 'inventory_2', label: 'Stock', run: onInventory },
            ]} />

            <div className="dash-lower">
                {has('my_top_items') && (
                    <section className="dash-card">
                        <div className="dash-card__head">
                            <h3 className="dash-card__title">{CARD_META.my_top_items?.label}</h3>
                            <span className="dash-trend__hint">{label}</span>
                        </div>
                        {(m.myTopItems || []).length === 0 ? (
                            <div className="dash-empty"><Icon name="trending_up" size={32} /><p>Nothing sold yet in this period.</p></div>
                        ) : (
                            <div className="dash-activity__list">
                                {(m.myTopItems || []).map(item => (
                                    <div className="dash-activity__row" key={item.name}>
                                        <span className="dash-activity__icon"><Icon name="local_mall" size={20} /></span>
                                        <div className="dash-activity__main">
                                            <p className="dash-activity__name">{item.name}</p>
                                        </div>
                                        {/* Units, never value: what this card answers is
                                            "what am I getting through", not what it earns. */}
                                        <span className="dash-activity__amount">{item.units.toLocaleString()} sold</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {has('my_payment_mix') && (
                    <section className="dash-card">
                        <div className="dash-card__head">
                            <h3 className="dash-card__title">{CARD_META.my_payment_mix?.label}</h3>
                            <span className="dash-trend__hint">{label}</span>
                        </div>
                        {(m.myPaymentMix || []).length === 0 ? (
                            <div className="dash-empty"><Icon name="account_balance_wallet" size={32} /><p>No payments taken yet.</p></div>
                        ) : (
                            <div className="dash-activity__list">
                                {(m.myPaymentMix || []).map(row => (
                                    <div className="dash-activity__row" key={row.method}>
                                        <span className="dash-activity__icon"><Icon name="payments" size={20} /></span>
                                        <div className="dash-activity__main">
                                            <p className="dash-activity__name">{methodLabel(row.method)}</p>
                                            <p className="dash-activity__meta">{row.count} {row.count === 1 ? 'payment' : 'payments'}</p>
                                        </div>
                                        <span className="dash-activity__amount">{formatMoney(row.amount, storeSettings)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}
            </div>
        </main>
    );
};

export default RoleScorecard;
