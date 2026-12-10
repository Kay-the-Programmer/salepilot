import React, { useEffect, useState } from 'react';
import { StoreSettings } from '../../types';
import { api } from '../../services/api';
import { Icon } from '../crm/CrmBits';
import { formatMoney } from '../crm/crmModel';
import { CashierRow } from '../../utils/reportCards';

interface ByCashierPanelProps {
    storeSettings?: StoreSettings | null;
    startDate: string;
    endDate: string;
    rangeLabel: string;
}

/**
 * Who took the money — takings, baskets, discounts and refunds per person.
 *
 * `sales.attended_by_id` has been recorded on every sale for months and was
 * used for exactly one thing: printing a name on a receipt. The Shop tier's
 * own pricing promises "staff logins, each accountable on the till", and this
 * is where that is finally answered.
 *
 * It is also the other half of giving cashiers their own scorecard. An owner
 * will only move a trusted assistant off an admin account if they keep the
 * visibility that made the admin account tempting in the first place.
 *
 * No profit or margin, deliberately — and not because the viewer may not see
 * it (they can, on the dashboard above). Per-person profit invites a
 * conclusion the data does not support: a cashier does not choose the margin
 * on what a customer brings to the counter. Discounts given and refunds taken
 * ARE their decisions, so those are here.
 */
export const ByCashierPanel: React.FC<ByCashierPanelProps> = ({
    storeSettings, startDate, endDate, rangeLabel,
}) => {
    const [rows, setRows] = useState<CashierRow[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setFailed(false);
        (async () => {
            try {
                const res = await api.get<{ cashiers: CashierRow[] }>(
                    `/reports/by-cashier?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
                );
                if (!cancelled) setRows(res?.cashiers || []);
            } catch {
                if (!cancelled) { setRows([]); setFailed(true); }
            }
        })();
        return () => { cancelled = true; };
    }, [startDate, endDate]);

    if (rows === null || failed) return null;

    // A one-person shop learns nothing from a table of one. The owner sees
    // their own total on the cards above; this panel is about comparison.
    if (rows.length < 2) return null;

    const top = Math.max(...rows.map(r => r.revenue), 0);

    return (
        <section className="crm-panel" style={{ marginBottom: 16 }}>
            <div className="crm-panel__head">
                <div>
                    <h3 className="crm-panel__title">Who took the money</h3>
                    <p className="crm-panel__sub">
                        Per person in {rangeLabel.toLowerCase()} — takings, basket, discounts and refunds
                    </p>
                </div>
            </div>
            <div className="crm-activity">
                {rows.map(row => (
                    <div key={row.userId || 'unrecorded'} className="crm-activity__row" style={{ cursor: 'default' }}>
                        <span className="dash-product__art" style={{ width: 44, height: 44 }}>
                            <Icon name={row.userId ? 'person' : 'help' } size={20} />
                        </span>
                        <div className="crm-activity__body">
                            <p className="crm-activity__name">{row.name}</p>
                            <p className="crm-activity__meta">
                                {row.transactions.toLocaleString()} sale{row.transactions === 1 ? '' : 's'}
                                {' · '}{formatMoney(row.averageBasket, storeSettings)} basket
                                {row.discountGiven > 0 && <> · {formatMoney(row.discountGiven, storeSettings)} discounted</>}
                                {row.returns > 0 && <> · {row.returns} refund{row.returns === 1 ? '' : 's'}</>}
                                {row.creditSales > 0 && <> · {row.creditSales} on credit</>}
                            </p>
                            {/* A bar rather than a percentage: the useful question is
                                "who is carrying the counter", and that reads at a glance. */}
                            <div style={{
                                marginTop: 6, height: 4, borderRadius: 999,
                                background: 'var(--c-outline-variant)', overflow: 'hidden',
                            }}>
                                <div style={{
                                    width: `${top > 0 ? Math.max(2, (row.revenue / top) * 100) : 0}%`,
                                    height: '100%', background: 'var(--c-primary)',
                                }} />
                            </div>
                        </div>
                        <div className="crm-activity__right">
                            <p className="crm-activity__amount crm-activity__amount--pos">
                                {formatMoney(row.revenue, storeSettings)}
                            </p>
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
};

export default ByCashierPanel;
