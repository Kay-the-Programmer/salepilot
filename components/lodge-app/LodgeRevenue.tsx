import React, { useEffect, useState } from 'react';
import { StoreSettings } from '../../types';
import { EmptyState, Field, Segmented } from '../standalone/AppKit';
import { getRoomRevenue, lodgeErrorMessage, type RoomRevenueResult } from '../../services/lodge';
import { addDays, lodgeMoney, today } from './lodgeModel';

interface LodgeRevenueProps {
    storeSettings: StoreSettings | null;
}

type Period = '7' | '30' | 'month' | 'custom';

const startOfMonth = (day: string) => `${day.slice(0, 7)}-01`;

/**
 * What the rooms earned.
 *
 * Two kinds of number live on this screen and they are dated differently, so
 * each says which it is rather than leaving an owner to reconcile them:
 *
 *   - **Room revenue, ADR, RevPAR** are dated by the SALE, using the platform's
 *     one definition of revenue — accrual, before tax, after any discount,
 *     excluding cancelled sales. That is the same figure the dashboard and the
 *     books show, so the rooms' share of the day adds up.
 *   - **Occupancy** is dated by the nights STAYED. A stay earns its money on one
 *     day but occupies a room across several, and a stay spanning a month end
 *     belongs partly to each month.
 *
 * Collapsing the two would give a tidier screen and a wrong one.
 */
export const LodgeRevenue: React.FC<LodgeRevenueProps> = ({ storeSettings }) => {
    const [period, setPeriod] = useState<Period>('30');
    const [from, setFrom] = useState(addDays(today(), -29));
    const [to, setTo] = useState(today());
    const [data, setData] = useState<RoomRevenueResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const pick = (next: Period) => {
        setPeriod(next);
        const day = today();
        if (next === '7') { setFrom(addDays(day, -6)); setTo(day); }
        else if (next === '30') { setFrom(addDays(day, -29)); setTo(day); }
        else if (next === 'month') { setFrom(startOfMonth(day)); setTo(day); }
    };

    useEffect(() => {
        let live = true;
        setLoading(true);
        setError(null);
        getRoomRevenue(from, to)
            .then(result => { if (live) setData(result); })
            .catch(err => { if (live) setError(lodgeErrorMessage(err, 'Could not work out what the rooms earned.')); })
            .finally(() => { if (live) setLoading(false); });
        return () => { live = false; };
    }, [from, to]);

    const money = (n: number) => lodgeMoney(n, storeSettings);

    const Metric: React.FC<{ label: string; value: string; note?: string }> = ({ label, value, note }) => (
        <div className="ak-card ak-metric">
            <div className="ak-label">{label}</div>
            <div className="ak-metric__value">{value}</div>
            {note && <div className="ak-metric__note">{note}</div>}
        </div>
    );

    return (
        <>
            <header className="ak-head">
                <div>
                    <h1 className="ak-head__title">What the rooms earn</h1>
                    <p className="ak-head__sub">
                        {from} to {to}
                        {data ? ` · ${data.rooms} room${data.rooms === 1 ? '' : 's'}` : ''}
                    </p>
                </div>
            </header>

            {/* Period as one row of chips rather than four navy buttons: a
                period is a choice between four things, not four actions. */}
            <div className="ak-wrap" style={{ alignItems: 'flex-end', marginBottom: 16 }}>
                <Segmented
                    ariaLabel="Period"
                    value={period}
                    onChange={pick}
                    options={[
                        { id: '7', label: 'Last 7 days' },
                        { id: '30', label: 'Last 30 days' },
                        { id: 'month', label: 'This month' },
                        { id: 'custom', label: 'Pick dates' },
                    ]}
                />
                {period === 'custom' && (
                    <>
                        <Field label="From" className="ak-grow">
                            <input className="ak-input" type="date" value={from} onChange={e => setFrom(e.target.value)} />
                        </Field>
                        <Field label="To" className="ak-grow">
                            <input className="ak-input" type="date" value={to} onChange={e => setTo(e.target.value)} />
                        </Field>
                    </>
                )}
            </div>

            {error && (
                <div style={{ marginBottom: 20 }}>
                    <EmptyState icon="error" title="Could not work that out" body={error} />
                </div>
            )}

            {loading && !data && <div className="ak-empty"><span>Working it out…</span></div>}

            {data && (
                <>
                    <div className="ak-metrics">
                        <Metric
                            label="Room revenue"
                            value={money(data.roomRevenue)}
                            note="before tax, after discounts"
                        />
                        <Metric
                            label="Occupancy"
                            value={`${data.occupancyPct}%`}
                            note={`${data.nightsStayed} of ${data.availableRoomNights} room-nights stayed`}
                        />
                        <Metric
                            label="Average rate"
                            value={money(data.adr)}
                            note={`over ${data.nightsCharged} night${data.nightsCharged === 1 ? '' : 's'} charged`}
                        />
                        <Metric
                            label="Per room a night"
                            value={money(data.revPar)}
                            note="revenue ÷ every room, let or not"
                        />
                    </div>

                    {data.byType.length === 0 ? (
                        <EmptyState
                            icon="payments"
                            title="Nothing charged yet"
                            body={'A stay turns up here once a guest has checked out and paid. Until then it is a '
                                + 'booking, not money — which is also why these figures agree with your dashboard '
                                + 'and your books.'}
                        />
                    ) : (
                        <>
                            <div className="ak-card" style={{ overflowX: 'auto', marginBottom: 16 }}>
                                <table className="ak-table">
                                    <caption className="ak-label" style={{ padding: '14px 12px 10px', textAlign: 'left' }}>
                                        By kind of room
                                    </caption>
                                    <thead>
                                        <tr>
                                            <th>Room</th>
                                            <th className="is-num">Stays</th>
                                            <th className="is-num">Nights</th>
                                            <th className="is-num">Revenue</th>
                                            <th className="is-num">Average rate</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.byType.map(row => (
                                            <tr key={row.roomType}>
                                                <td>{row.roomType}</td>
                                                <td className="is-num">{row.stays}</td>
                                                <td className="is-num">{row.nights}</td>
                                                <td className="is-num">{money(row.revenue)}</td>
                                                <td className="is-num">
                                                    {row.nights > 0 ? money(row.revenue / row.nights) : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="ak-card" style={{ overflowX: 'auto' }}>
                                <table className="ak-table">
                                    <caption className="ak-label" style={{ padding: '14px 12px 10px', textAlign: 'left' }}>
                                        By room
                                    </caption>
                                    <thead>
                                        <tr>
                                            <th>Room</th>
                                            <th className="is-num">Stays</th>
                                            <th className="is-num">Nights</th>
                                            <th className="is-num">Revenue</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.byRoom.map(row => (
                                            // Keyed on both: a room that was
                                            // retyped mid-period reports a row
                                            // per kind, with the same name.
                                            <tr key={`${row.roomName}-${row.roomType}`}>
                                                <td>{row.roomName}</td>
                                                <td className="is-num">{row.stays}</td>
                                                <td className="is-num">{row.nights}</td>
                                                <td className="is-num">{money(row.revenue)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}

                    <p className="ak-head__sub" style={{ marginTop: 16 }}>
                        Room revenue is counted when the stay is charged, before tax and after any discount —
                        the same way every other figure in SalePilot counts a sale, so this is the rooms' share
                        of your dashboard rather than a second set of books. Occupancy is counted by the nights
                        guests actually slept, so a stay over a month end belongs to both months.
                    </p>
                </>
            )}
        </>
    );
};

export default LodgeRevenue;
