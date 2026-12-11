import React, { useMemo, useState } from 'react';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { Chip, Disclosure, Field, SearchBox } from '../standalone/AppKit';
import {
    BOOKING_STATUS_LABEL,
    chargeForStay,
    deskLists,
    describeDay,
    describeStay,
    lodgeMoney,
    needsConfirming,
    type LodgeBooking,
} from './lodgeModel';

interface LodgeBookingsProps {
    bookings: LodgeBooking[];
    loading: boolean;
    storeSettings: StoreSettings | null;
    date: string;
    busy: boolean;
    onOpenBooking: (bookingId: string) => void;
    onCheckIn: (bookingId: string) => void;
    onCheckOut: (bookingId: string) => void;
    /** Acknowledge a booking a guest sent from their phone. */
    onConfirm: (bookingId: string) => void;
    /** Changing any filter refetches; the app owns the query. */
    onQueryChange: (query: { status?: LodgeBooking['status']; from?: string; to?: string; q?: string }) => void;
}

const STATUSES: LodgeBooking['status'][] = ['reserved', 'checked_in', 'checked_out', 'cancelled', 'no_show'];

const STATUS_TONE: Record<LodgeBooking['status'], 'neutral' | 'info' | 'good' | 'warn' | 'bad'> = {
    reserved: 'warn',
    checked_in: 'info',
    checked_out: 'good',
    cancelled: 'neutral',
    no_show: 'bad',
};

/**
 * Today's desk, then everything else.
 *
 * The three lists at the top — arriving, in house, leaving — are what a
 * receptionist works from on a shift, and they are first because they are the
 * only part of this screen anybody looks at before lunch. Each row now carries
 * the move it is waiting for, so a morning's arrivals are one tap each instead
 * of row → sheet → button → close, three times over.
 *
 * "Never arrived" earns its own list rather than being folded into arrivals: a
 * reservation whose day came and went is still holding a sellable room, and
 * nobody finds out unless something says so.
 *
 * The search and the date filters are folded away, because finding "the Mwale
 * booking, some time in March" is a different job from working a shift, and
 * four date boxes above the lists made the shift work look optional.
 */
export const LodgeBookings: React.FC<LodgeBookingsProps> = ({
    bookings, loading, storeSettings, date, busy,
    onOpenBooking, onCheckIn, onCheckOut, onConfirm, onQueryChange,
}) => {
    const [status, setStatus] = useState<LodgeBooking['status'] | ''>('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [search, setSearch] = useState('');
    const [showFind, setShowFind] = useState(false);

    const lists = useMemo(() => deskLists(bookings, date), [bookings, date]);

    const apply = (patch: Partial<{ status: LodgeBooking['status'] | ''; from: string; to: string; q: string }>) => {
        const next = {
            status: patch.status !== undefined ? patch.status : status,
            from: patch.from !== undefined ? patch.from : from,
            to: patch.to !== undefined ? patch.to : to,
            q: patch.q !== undefined ? patch.q : search,
        };
        if (patch.status !== undefined) setStatus(patch.status);
        if (patch.from !== undefined) setFrom(patch.from);
        if (patch.to !== undefined) setTo(patch.to);
        if (patch.q !== undefined) setSearch(patch.q);
        onQueryChange({
            status: next.status || undefined,
            from: next.from || undefined,
            to: next.to || undefined,
            q: next.q || undefined,
        });
    };

    const amountOf = (booking: LodgeBooking) => chargeForStay(booking, storeSettings).total;

    /** A stay as a row, with the one action it is waiting for, if any. */
    const Row: React.FC<{
        booking: LodgeBooking;
        meta: string;
        act?: 'in' | 'out';
        chip?: boolean;
    }> = ({ booking, meta, act, chip }) => (
        // A class rather than inline flex: on a phone the row and its buttons
        // have to become two lines, and a style attribute cannot carry a media
        // query. They used to sit side by side at every width, which on a
        // 360px screen left the guest's name as "Daniel Mulen…" and the chip
        // saying a guest was waiting clipped in half.
        <div className="lodge-stay">
            <button
                type="button"
                className="ak-row"
                onClick={() => onOpenBooking(booking.id)}
            >
                <div className="ak-row__main">
                    <div className="ak-row__name">{booking.guestName}</div>
                    <div className="ak-row__meta">{meta}</div>
                </div>
                {/* A booking off a phone that nobody has looked at. The
                    guest's screen says "we will confirm shortly", so this is
                    the thing on the list with somebody actually waiting. */}
                {needsConfirming(booking) && <Chip tone="warn">New · from a scan</Chip>}
                {chip && <Chip tone={STATUS_TONE[booking.status]}>{BOOKING_STATUS_LABEL[booking.status]}</Chip>}
                <span className="ak-row__amount">{lodgeMoney(amountOf(booking), storeSettings)}</span>
                {!act && <Icon name="chevron_right" size={18} className="ak-row__chev" />}
            </button>
            {(needsConfirming(booking) || act) && (
                <div className="lodge-stay__acts">
                    {needsConfirming(booking) && (
                        <button
                            type="button"
                            className="ak-btn ak-btn-sm"
                            disabled={busy}
                            onClick={() => onConfirm(booking.id)}
                        >
                            <Icon name="check" size={16} />
                            Confirm
                        </button>
                    )}
                    {act && (
                        // Arriving takes the money, so that is the button that
                        // looks like it. Leaving takes nothing.
                        <button
                            type="button"
                            className={act === 'in' ? 'ak-btn-pay ak-btn-sm' : 'ak-btn ak-btn-sm'}
                            style={act === 'in' ? { width: 'auto' } : undefined}
                            disabled={busy}
                            onClick={() => (act === 'in' ? onCheckIn(booking.id) : onCheckOut(booking.id))}
                        >
                            <Icon name={act === 'in' ? 'login' : 'logout'} size={16} />
                            {act === 'in' ? 'Check in' : 'Check out'}
                        </button>
                    )}
                </div>
            )}
        </div>
    );

    const Column: React.FC<{
        title: string;
        icon: string;
        items: LodgeBooking[];
        empty: string;
        meta: (b: LodgeBooking) => string;
        act?: 'in' | 'out';
    }> = ({ title, icon, items, empty, meta, act }) => (
        <div className="ak-card lodge-desk__col">
            <div className="lodge-desk__head">
                <span><Icon name={icon} size={16} /> {title}</span>
                <span className="lodge-desk__count">{items.length}</span>
            </div>
            {items.length === 0
                ? <div className="lodge-desk__none">{empty}</div>
                : (
                    <div className="ak-rows">
                        {items.map(b => <Row key={b.id} booking={b} meta={meta(b)} act={act} />)}
                    </div>
                )}
        </div>
    );

    return (
        <>
            <header className="ak-head">
                <div className="ak-head__text">
                    <h1 className="ak-head__title">Today</h1>
                    <p className="ak-head__sub">
                        {lists.arrivals.length} arriving · {lists.inHouse.length} in house ·{' '}
                        {lists.departures.length} leaving
                    </p>
                </div>
            </header>

            <div className="lodge-desk">
                <Column
                    title="Arriving"
                    icon="login"
                    items={lists.arrivals}
                    empty="Nobody is due in today."
                    meta={b => `${b.roomName} · ${describeStay(b)}`}
                    act="in"
                />
                <Column
                    title="In house"
                    icon="bed"
                    items={lists.inHouse}
                    empty="No guests staying."
                    meta={b => `${b.roomName} · leaves ${describeDay(b.checkOut, date)}`}
                />
                <Column
                    title="Leaving"
                    icon="logout"
                    items={lists.departures}
                    empty="Nobody is due out today."
                    meta={b => `${b.roomName} · ${describeStay(b)}`}
                    act="out"
                />
            </div>

            {lists.overdue.length > 0 && (
                <div className="ak-card lodge-desk__col" style={{ marginTop: 10 }}>
                    <div className="lodge-desk__head">
                        <span><Icon name="running_with_errors" size={16} /> Never arrived</span>
                        <span className="lodge-desk__count">{lists.overdue.length}</span>
                    </div>
                    <div className="ak-rows">
                        {lists.overdue.map(b => (
                            <Row key={b.id} booking={b} meta={`${b.roomName} · was due ${describeDay(b.checkIn, date)}`} act="in" />
                        ))}
                    </div>
                    <div className="lodge-desk__none">
                        These rooms are still held and nothing has been paid. Check the guest in, or open the stay
                        and cancel it to free the room.
                    </div>
                </div>
            )}

            {/* --- the other question: a stay some time last March --- */}
            <div style={{ marginTop: 20 }}>
                <Disclosure
                    label={showFind ? 'Close' : 'Find a past or future stay'}
                    open={showFind}
                    onToggle={() => setShowFind(v => !v)}
                >
                    <div className="ak-form" style={{ marginTop: 10, marginBottom: 12 }}>
                        <Field label="Guest, phone or room" wide>
                            <SearchBox
                                value={search}
                                onChange={setSearch}
                                placeholder="Name, phone or room"
                            />
                        </Field>
                        <Field label="Status">
                            <select
                                className="ak-input"
                                value={status}
                                onChange={e => apply({ status: e.target.value as LodgeBooking['status'] | '' })}
                            >
                                <option value="">Any</option>
                                {STATUSES.map(s => <option key={s} value={s}>{BOOKING_STATUS_LABEL[s]}</option>)}
                            </select>
                        </Field>
                        <Field label="From">
                            <input className="ak-input" type="date" value={from} onChange={e => apply({ from: e.target.value })} />
                        </Field>
                        <Field label="To">
                            <input className="ak-input" type="date" value={to} onChange={e => apply({ to: e.target.value })} />
                        </Field>
                        <div className="ak-field">
                            <span>&nbsp;</span>
                            <button type="button" className="ak-btn" onClick={() => apply({ q: search })}>
                                <Icon name="search" size={18} /> Search
                            </button>
                        </div>
                    </div>

                    <div className="ak-card" style={{ overflow: 'hidden' }}>
                        {loading && bookings.length === 0 && (
                            <div className="lodge-desk__none">Loading bookings…</div>
                        )}
                        {!loading && bookings.length === 0 && (
                            <div className="lodge-desk__none">
                                No bookings match. Book a room from the Rooms screen.
                            </div>
                        )}
                        <div className="ak-rows">
                            {bookings.map(b => (
                                <Row
                                    key={b.id}
                                    booking={b}
                                    chip
                                    meta={`${b.roomName} · ${describeDay(b.checkIn, date)} → ${describeDay(b.checkOut, date)}`}
                                />
                            ))}
                        </div>
                    </div>
                </Disclosure>
            </div>
        </>
    );
};

export default LodgeBookings;
