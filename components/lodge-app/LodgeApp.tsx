import React, { useCallback, useEffect, useMemo, useState } from 'react';
import MetricStrip from '../ui/MetricStrip';
import { useNavigate } from 'react-router-dom';
import { StoreSettings, User } from '../../types';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../ui/useConfirm';
import { Icon } from '../crm/CrmBits';
import { can } from '../../utils/rbac';
import { Banner, Chip, Sheet } from '../standalone/AppKit';
import {
    addRoomPhotos,
    cancelBooking as apiCancelBooking,
    checkOutBooking,
    confirmBooking,
    createBooking,
    createRoom,
    getBooking,
    isLodgeConflict,
    listBookings,
    listRooms,
    lodgeErrorMessage,
    removeRoomPhoto,
    updateRoom,
    type BookingInput,
    type BookingQuery,
    type RoomInput,
} from '../../services/lodge';
import LodgeShell, { LodgeSection } from './LodgeShell';
import LodgeCodes from './LodgeCodes';
import LodgeRooms from './LodgeRooms';
import LodgeBookings from './LodgeBookings';
import LodgeRevenue from './LodgeRevenue';
import ChargeSheet, { type ChargeMoment } from './ChargeSheet';
import {
    BOOKING_STATUS_LABEL,
    chargeForStay,
    describeDay,
    describeStay,
    lodgeMoney,
    today,
    type LodgeBooking,
    type LodgeRoom,
} from './lodgeModel';
import '../crm/crm.css';
import '../standalone/appkit.css';
import './lodge.css';

interface LodgeAppProps {
    section: LodgeSection;
    user: User;
    storeSettings: StoreSettings | null;
    /** Refetches the Dashboard's shared data — a stay's sale changes it. */
    onRefresh?: () => void;
    onNavigate: (section: LodgeSection) => void;
    onExit: () => void;
    onLogout: () => void;
}

const STAY_TONE: Record<LodgeBooking['status'], 'neutral' | 'info' | 'good' | 'warn' | 'bad'> = {
    reserved: 'warn',
    checked_in: 'info',
    checked_out: 'good',
    cancelled: 'neutral',
    no_show: 'bad',
};

/**
 * The Rooms app: a lodge's rooms, who is in them, and what they earned.
 *
 * The shape of this feature is deliberate and worth stating once. Rooms and
 * bookings are their own tables because a night is a dated, perishable unit that
 * must never be sold twice — but a room NIGHT is an ordinary product with stock
 * tracking switched off, and a stay is settled through the ordinary `POST /sales`
 * path. So the whole of SalePilot's money machinery — tax, COGS, the journal,
 * the VAT return, the dashboard, the product report — counts a room exactly as
 * it counts a crate of drinks, with nothing rebuilt and nothing to drift.
 *
 * The guest pays on ARRIVAL. Check-in is the paying moment and check-out is a
 * status flip, so a lodge holds the money for the nights its rooms are occupied
 * and nobody can sleep a week and walk out.
 *
 * Which is why this file holds no arithmetic on money. It fetches, it routes,
 * and it hands the one paying moment to `ChargeSheet`.
 */
export const LodgeApp: React.FC<LodgeAppProps> = ({
    section, user, storeSettings, onRefresh, onNavigate, onExit, onLogout,
}) => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    const [rooms, setRooms] = useState<LodgeRoom[]>([]);
    const [bookings, setBookings] = useState<LodgeBooking[]>([]);
    const [loadingRooms, setLoadingRooms] = useState(true);
    const [loadingBookings, setLoadingBookings] = useState(true);
    const [openBookingId, setOpenBookingId] = useState<string | null>(null);
    /** The stay whose money is being taken, and which move is taking it. */
    const [charging, setCharging] = useState<{ booking: LodgeBooking; moment: ChargeMoment } | null>(null);
    const [busy, setBusy] = useState(false);

    /**
     * Whether this store's tier includes Rooms — decided by the SERVER, not
     * guessed here.
     *
     * The client cannot mirror this reliably: `/settings` does not carry the
     * store's tier, and a store on TRIAL has every capability server-side while
     * any tier-based guess would read as locked. So the app asks, and `'asking'`
     * renders neither the app nor the paywall — a lodge must not see an upsell
     * for something it is already paying for, not even for one frame.
     */
    const [gate, setGate] = useState<'asking' | 'open' | 'locked'>('asking');
    const [requiredPlan, setRequiredPlan] = useState<string | null>(null);

    /**
     * The night the floor is shown for.
     *
     * The desk works in tonight, which is the default — but this used to be
     * computed once and frozen, so a lodge could not look at tomorrow even
     * though `listRooms` has always accepted a day. One value, so the room grid
     * and its counts can never be looking at different nights.
     */
    const [date, setDate] = useState<string>(() => today());

    // Bookings are fetched for a window around today by default: a desk needs
    // the people here now and the ones due, not a year of history.
    const [query, setQuery] = useState<BookingQuery>({});

    const canManageRooms = can(user?.role, 'rooms:manage');
    const canVoid = can(user?.role, 'bookings:void');

    const fail = (err: any, fallback: string) =>
        showToast(lodgeErrorMessage(err, fallback), isLodgeConflict(err) ? 'warning' : 'error');

    /** Did the server say this shop's plan does not include Rooms? */
    const isTierRefusal = (err: any): boolean =>
        err?.status === 402 && err?.body?.code === 'FEATURE_NOT_IN_PLAN';

    const refreshRooms = useCallback(async (on: string) => {
        setLoadingRooms(true);
        try {
            setRooms(await listRooms(on));
            setGate('open');
        } catch (err: any) {
            if (isTierRefusal(err)) {
                setRequiredPlan(err?.body?.requiredPlanName ?? null);
                setGate('locked');
                return;
            }
            // A network blip is not a paywall: show the app and say what went
            // wrong, rather than telling a paying lodge to upgrade.
            setGate('open');
            fail(err, 'Could not load your rooms.');
        } finally {
            setLoadingRooms(false);
        }
    }, []);

    const refreshBookings = useCallback(async (q: BookingQuery) => {
        setLoadingBookings(true);
        try {
            setBookings(await listBookings(q));
        } catch (err) {
            // The rooms call owns the gate; this one stays quiet about it so a
            // single refusal is not reported twice.
            if (!isTierRefusal(err)) fail(err, 'Could not load the bookings.');
        } finally {
            setLoadingBookings(false);
        }
    }, []);

    /** Rooms and bookings move together: a check-in changes both screens. */
    const refreshAll = useCallback(async () => {
        await Promise.all([refreshRooms(date), refreshBookings(query)]);
    }, [refreshRooms, refreshBookings, date, query]);

    useEffect(() => { refreshRooms(date); }, [refreshRooms, date]);

    useEffect(() => {
        if (gate === 'locked') return;
        refreshBookings(query);
    }, [gate, query, refreshBookings]);

    const openBooking = useMemo(
        () => bookings.find(b => b.id === openBookingId) ?? null,
        [bookings, openBookingId],
    );
    const openRoom = useMemo(
        () => (openBooking ? rooms.find(r => r.id === openBooking.roomId) : undefined),
        [rooms, openBooking],
    );

    /**
     * A stay by id, from the list if it is there and from the server if not.
     *
     * The tiles on the floor carry a `currentBookingId`, and the bookings list
     * is only a window around today — so a stay that started last month is on a
     * tile but not in the list. Acting straight off a tile has to work anyway.
     */
    const stayById = useCallback(async (id: string): Promise<LodgeBooking | null> => {
        const known = bookings.find(b => b.id === id);
        if (known) return known;
        try {
            return await getBooking(id);
        } catch (err) {
            fail(err, 'Could not open that stay.');
            return null;
        }
    }, [bookings]);

    // --- actions ----------------------------------------------------------

    const addRoom = async (input: RoomInput) => {
        try {
            await createRoom(input);
            showToast(`Room ${input.name} added.`, 'success');
            await refreshRooms(date);
            // The room-night product is new to the catalogue, so the rest of the
            // app needs to hear about it.
            onRefresh?.();
        } catch (err) {
            fail(err, 'Could not add the room.');
            throw err;
        }
    };

    const saveRoom = async (id: string, input: Partial<RoomInput>) => {
        try {
            await updateRoom(id, input);
            await refreshRooms(date);
            onRefresh?.();
        } catch (err) {
            fail(err, 'Could not save the room.');
            throw err;
        }
    };

    /**
     * Pictures save the moment they are picked, so they are their own call
     * rather than part of saving the room. The room as it now stands comes
     * back, which is what the sheet redraws from — no second fetch, and no
     * guessing at what the server kept.
     */
    const addPhotos = async (id: string, files: File[]) => {
        try {
            const saved = await addRoomPhotos(id, files);
            await refreshRooms(date);
            return saved;
        } catch (err) {
            fail(err, 'Could not add those pictures.');
            throw err;
        }
    };

    const dropPhoto = async (id: string, url: string) => {
        try {
            const saved = await removeRoomPhoto(id, url);
            await refreshRooms(date);
            return saved;
        } catch (err) {
            fail(err, 'Could not remove that picture.');
            throw err;
        }
    };

    /**
     * The desk acknowledging a booking that came off a phone. The room was
     * already held; this is what lets the lodge tell the guest so.
     */
    const acknowledge = async (id: string) => {
        try {
            await confirmBooking(id);
            await refreshBookings(query);
            showToast('Confirmed. The guest can see it on their phone.', 'success');
        } catch (err) {
            fail(err, 'Could not confirm that booking.');
        }
    };

    const book = async (input: BookingInput) => {
        try {
            const created = await createBooking(input);
            showToast(`${created.guestName} booked into ${created.roomName}.`, 'success');
            await refreshAll();
        } catch (err) {
            // A clash is the expected answer, not a fault: somebody else sold
            // the room while this form was open. The server's message names the
            // dates and the guest, so it is shown as it stands.
            fail(err, 'Could not take the booking.');
            throw err;
        }
    };

    /**
     * Check in — which is where the guest pays, so it opens the charge sheet
     * rather than calling the server. The sheet posts the sale and then checks
     * them in against it.
     */
    const doCheckIn = (booking: LodgeBooking) => {
        setOpenBookingId(booking.id);
        setCharging({ booking, moment: 'check-in' });
    };

    /**
     * Check out — which takes no money, because it was taken on arrival. So
     * this is one call and no sheet.
     *
     * The exception is a stay that was checked in BEFORE the lodge charged on
     * arrival: it is in the room with nothing paid, and the server rightly
     * refuses to let it leave that way. That one opens the sheet.
     */
    const doCheckOut = async (booking: LodgeBooking) => {
        if (!booking.saleId) {
            setOpenBookingId(booking.id);
            setCharging({ booking, moment: 'check-out' });
            return;
        }
        setBusy(true);
        try {
            await checkOutBooking(booking.id);
            showToast(`${booking.guestName} checked out of ${booking.roomName}.`, 'success');
            setOpenBookingId(null);
            await refreshAll();
        } catch (err) {
            fail(err, 'Could not check the guest out.');
            await refreshAll();
        } finally {
            setBusy(false);
        }
    };

    /** Check in straight off a tile or a desk row. */
    const quickCheckIn = async (bookingId: string) => {
        const stay = await stayById(bookingId);
        if (!stay) return;
        if (stay.status !== 'reserved') {
            // Already in, or long gone: open the stay rather than charge it
            // again.
            setOpenBookingId(stay.id);
            return;
        }
        doCheckIn(stay);
    };

    /** Check out straight off a tile or a desk row. */
    const quickCheckOut = async (bookingId: string) => {
        const stay = await stayById(bookingId);
        if (!stay) return;
        if (stay.status !== 'checked_in') {
            // A reservation cannot be checked out: the guest has not arrived,
            // so the stay is opened instead.
            setOpenBookingId(stay.id);
            return;
        }
        await doCheckOut(stay);
    };

    const doCancel = async (booking: LodgeBooking, noShow: boolean) => {
        const ok = await confirm({
            title: noShow ? `Mark ${booking.guestName} a no-show?` : `Cancel ${booking.guestName}'s booking?`,
            message: `Room ${booking.roomName} will be free again for ${booking.checkIn} to ${booking.checkOut}. `
                + 'Nothing is charged or refunded.',
            confirmLabel: noShow ? 'Mark no-show' : 'Cancel booking',
            danger: true,
        });
        if (!ok) return;
        setBusy(true);
        try {
            await apiCancelBooking(booking.id, noShow ? 'Did not arrive' : 'Cancelled at the desk', noShow);
            showToast(noShow ? 'Marked as a no-show.' : 'Booking cancelled.', 'success');
            setOpenBookingId(null);
            await refreshAll();
        } catch (err) {
            fail(err, 'Could not cancel the booking.');
            await refreshAll();
        } finally {
            setBusy(false);
        }
    };

    // --- asking the server whether this shop has Rooms --------------------

    if (gate === 'asking') {
        return (
            <LodgeShell active={section} user={user} onNavigate={onNavigate} onExit={onExit} onLogout={onLogout}>
                <div className="ak-page lodge-locked">
                    <span className="ak-head__sub">Loading your rooms…</span>
                </div>
            </LodgeShell>
        );
    }

    // --- the paywall ------------------------------------------------------

    if (gate === 'locked') {
        return (
            <LodgeShell active={section} user={user} onNavigate={onNavigate} onExit={onExit} onLogout={onLogout}>
                <div className="ak-page lodge-locked">
                    <Icon name="hotel" size={52} />
                    <h1 className="ak-empty__title" style={{ fontSize: 'var(--fs-xl)' }}>Rooms and bookings</h1>
                    <p className="ak-empty__body" style={{ maxWidth: 430 }}>
                        Let rooms by the night without ever double-booking one: your rooms and their rates,
                        who is arriving and who is leaving, check a guest in and out, and what the rooms earned
                        alongside everything else you sell.
                    </p>
                    <button
                        type="button"
                        className="ak-btn"
                        style={{ marginTop: 20, minWidth: 220 }}
                        onClick={() => navigate('/subscription')}
                    >
                        {/* The server names the cheapest qualifying tier, so this
                            copy stays right if Rooms ever moves tier. */}
                        {requiredPlan ? `Included on ${requiredPlan} — upgrade` : 'See the plan that includes it'}
                    </button>
                    <button type="button" className="ak-btn-ghost" style={{ marginTop: 8, minWidth: 220 }} onClick={onExit}>
                        Back to app
                    </button>
                </div>
            </LodgeShell>
        );
    }

    // --- render -----------------------------------------------------------

    const charge = openBooking ? chargeForStay(openBooking, storeSettings) : null;

    return (
        <LodgeShell active={section} user={user} onNavigate={onNavigate} onExit={onExit} onLogout={onLogout}>
            <div className="ak-page">
                {/* The desk's numbers — who is in, who is due, who has not
                    paid — from GET /metrics, the same figures the home screen
                    and the Android and Windows apps show. */}
                {(section === 'rooms' || section === 'bookings') && (
                    <MetricStrip scope="lodge" storeSettings={storeSettings} compact />
                )}
                {section === 'rooms' && (
                    <LodgeRooms
                        rooms={rooms}
                        loading={loadingRooms}
                        storeSettings={storeSettings}
                        date={date}
                        onDateChange={setDate}
                        canManageRooms={canManageRooms}
                        busy={busy}
                        onAddRoom={addRoom}
                        onUpdateRoom={saveRoom}
                        onAddPhotos={addPhotos}
                        onRemovePhoto={dropPhoto}
                        onBook={book}
                        onOpenBooking={setOpenBookingId}
                        onCheckIn={id => { void quickCheckIn(id); }}
                        onCheckOut={id => { void quickCheckOut(id); }}
                    />
                )}

                {section === 'bookings' && (
                    <LodgeBookings
                        bookings={bookings}
                        loading={loadingBookings}
                        storeSettings={storeSettings}
                        date={today()}
                        busy={busy}
                        onOpenBooking={setOpenBookingId}
                        onCheckIn={id => { void quickCheckIn(id); }}
                        onCheckOut={id => { void quickCheckOut(id); }}
                        onConfirm={id => { void acknowledge(id); }}
                        onQueryChange={setQuery}
                    />
                )}

                {/* The code a guest scans to see the rooms and book one.
                    Rooms codes only — the ones that open the restaurant menu
                    are the Menu app's, and keeping the two lists apart is the
                    only way an owner can tell one poster from the other. */}
                {section === 'codes' && (
                    <LodgeCodes storeSettings={storeSettings} canManage={canManageRooms} />
                )}

                {section === 'revenue' && <LodgeRevenue storeSettings={storeSettings} />}
            </div>

            {/* --- the stay --- */}
            {openBooking && !charging && (
                <Sheet
                    title={`${openBooking.guestName} · ${openBooking.roomName}`}
                    subtitle={(
                        <span className="ak-wrap" style={{ alignItems: 'center', gap: 6 }}>
                            <Chip tone={STAY_TONE[openBooking.status]}>
                                {BOOKING_STATUS_LABEL[openBooking.status]}
                            </Chip>
                            {/* "today → Sat 14 Dec · 3 nights" rather than two
                                ISO dates a receptionist has to date-arithmetic
                                in their head while the guest waits. */}
                            <span>
                                {describeDay(openBooking.checkIn)} → {describeDay(openBooking.checkOut)}
                                {' · '}{describeStay(openBooking)}
                            </span>
                        </span>
                    )}
                    onClose={() => setOpenBookingId(null)}
                    footer={(
                        <>
            {/* Arriving is the paying moment, so it wears the pay button and
                                names the figure. */}
                            {openBooking.status === 'reserved' && (
                                <button
                                    type="button"
                                    className="ak-btn-pay"
                                    onClick={() => doCheckIn(openBooking)}
                                    disabled={busy}
                                >
                                    <Icon name="login" size={18} /> Check in &amp; charge
                                    {charge ? ` · ${lodgeMoney(charge.total, storeSettings)}` : ''}
                                </button>
                            )}

                            {openBooking.status === 'checked_in' && (
                                <button
                                    type="button"
                                    className={openBooking.saleId ? 'ak-btn' : 'ak-btn-pay'}
                                    onClick={() => doCheckOut(openBooking)}
                                    disabled={busy}
                                >
                                    <Icon name="logout" size={18} />
                                    {openBooking.saleId
                                        ? ' Check out'
                                        : ` Check out & charge${charge ? ` · ${lodgeMoney(charge.total, storeSettings)}` : ''}`}
                                </button>
                            )}

                            {/* Not once it is paid: the server refuses to cancel a
                                stay with a sale against it, and rightly — the
                                money goes back through a refund. */}
                            {canVoid && !openBooking.saleId
                                && (openBooking.status === 'reserved' || openBooking.status === 'checked_in') && (
                                <div className="ak-wrap" style={{ justifyContent: 'center' }}>
                                    <button
                                        type="button"
                                        className="ak-btn-ghost ak-btn-sm"
                                        onClick={() => doCancel(openBooking, false)}
                                        disabled={busy}
                                    >
                                        Cancel the booking
                                    </button>
                                    {openBooking.status === 'reserved' && (
                                        <button
                                            type="button"
                                            className="ak-btn-ghost ak-btn-sm"
                                            onClick={() => doCancel(openBooking, true)}
                                            disabled={busy}
                                        >
                                            Did not arrive
                                        </button>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                >
                    <div className="ak-bill">
                        <div className="ak-bill__line">
                            <span>Rate a night</span>
                            <span>{lodgeMoney(openBooking.rate, storeSettings)}</span>
                        </div>
                        <div className="ak-bill__line is-total">
                            <span>{openBooking.saleId ? 'Paid' : 'Will come to'}</span>
                            <span>{lodgeMoney(charge?.total, storeSettings)}</span>
                        </div>
                    </div>

                    <div className="ak-stack ak-stack--sm" style={{ marginTop: 14 }}>
                        {openBooking.guestPhone && (
                            <p className="ak-note">
                                <Icon name="call" size={14} /> {openBooking.guestPhone}
                            </p>
                        )}
                        {openBooking.note && <p className="ak-note">{openBooking.note}</p>}
                        {openBooking.createdByName && (
                            <p className="ak-note">Booked by {openBooking.createdByName}</p>
                        )}
                    </div>

                    {openBooking.saleId && (
                        <div style={{ marginTop: 14 }}>
                            <Banner tone="good" icon="check_circle">
                                Paid{openBooking.status === 'checked_in' ? ' on arrival' : ''} by sale{' '}
                                {openBooking.saleId}. To correct it, refund the sale from the till&rsquo;s sales
                                history.
                            </Banner>
                        </div>
                    )}

                    {/* A stay from before the lodge charged on arrival. It owes
                        the whole bill, and the desk should know before the guest
                        is at the door. */}
                    {openBooking.status === 'checked_in' && !openBooking.saleId && (
                        <div style={{ marginTop: 14 }}>
                            <Banner tone="bad" icon="payments">
                                Nothing has been paid for this stay. Checking out will take{' '}
                                {lodgeMoney(charge?.total, storeSettings)}.
                            </Banner>
                        </div>
                    )}
                </Sheet>
            )}

            {/* --- the one paying moment --- */}
            {charging && (
                <ChargeSheet
                    booking={charging.booking}
                    moment={charging.moment}
                    room={openRoom}
                    user={user}
                    storeSettings={storeSettings}
                    onClose={() => setCharging(null)}
                    onDone={async () => {
                        setCharging(null);
                        setOpenBookingId(null);
                        await refreshAll();
                        // A sale was posted: the dashboard, the sales history and
                        // the books all have something new to show.
                        onRefresh?.();
                    }}
                />
            )}
        </LodgeShell>
    );
};

export default LodgeApp;
