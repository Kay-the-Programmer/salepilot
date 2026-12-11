/**
 * Lodge model — the pure logic behind the Rooms app.
 *
 * Kept free of React and of the API, because the awkward parts of letting rooms
 * are all arithmetic on calendar days, and that is exactly the kind of code that
 * is wrong in a way nobody notices until a guest is standing at the desk.
 *
 * Two rules decide almost everything here:
 *
 *   1. **check-out is exclusive.** A guest leaving on the 5th frees the room for
 *      somebody arriving on the 5th. Treating it as inclusive loses a lodge one
 *      sellable night at every changeover.
 *   2. **a date is a calendar day, never an instant.** `new Date('2026-03-05')`
 *      is midnight UTC, which is already the 4th in some of the places this app
 *      runs. Dates are handled as 'YYYY-MM-DD' strings and compared as strings
 *      or as whole days, never as local `Date` objects.
 */
import type { StoreSettings } from '../../types';
import { computeTax, toTaxClass } from '../../utils/tax';
import { formatCurrency, formatMoney } from '../../utils/currency';

/** A stay, as the API returns it. */
export interface LodgeBooking {
    id: string;
    roomId: string;
    productId: string;
    roomName: string;
    guestName: string;
    guestPhone?: string | null;
    customerId?: string | null;
    /** 'YYYY-MM-DD' */
    checkIn: string;
    /** 'YYYY-MM-DD', the day the guest leaves — exclusive. */
    checkOut: string;
    rate: number;
    status: 'reserved' | 'checked_in' | 'checked_out' | 'cancelled' | 'no_show';
    saleId?: string | null;
    note?: string | null;
    cancelReason?: string | null;
    createdByName?: string | null;
    /** 'staff' for one made at the desk, 'qr' for one a guest sent from a phone. */
    source?: string | null;
    /** When the desk acknowledged it. A phone booking arrives with this unset. */
    confirmedAt?: string | null;
    nights?: number;
    amount?: number;
}

/**
 * A booking nobody at the desk has looked at yet.
 *
 * It already HOLDS the room — it went in as `reserved` like any other, which
 * is what stops the same night being sold twice. This only says the lodge has
 * not told the guest yes, which is what their phone is waiting to hear.
 */
export const needsConfirming = (booking: LodgeBooking): boolean =>
    booking.source === 'qr'
    && !booking.confirmedAt
    && (booking.status === 'reserved' || booking.status === 'checked_in');

/** A room, as the API returns it on the rooms list. */
export interface LodgeRoom {
    id: string;
    name: string;
    roomType: string;
    productId: string;
    rate: number;
    capacity?: number | null;
    note?: string | null;
    /**
     * What a guest reads about the room on their phone — as opposed to `note`,
     * which is the desk's own reminder and is never shown outside.
     */
    description?: string | null;
    /** Photographs, first one is the cover. The same shape products use. */
    imageUrls?: string[];
    status: 'active' | 'out_of_service' | 'archived';
    currentBookingId?: string | null;
    currentGuestName?: string | null;
    currentGuestPhone?: string | null;
    currentCheckIn?: string | null;
    currentCheckOut?: string | null;
    currentStatus?: LodgeBooking['status'] | null;
}

/** What a room is doing on a given day, for the room grid. */
export type RoomState = 'free' | 'occupied' | 'arriving' | 'out_of_service';

/* ------------------------------- calendar ---------------------------------- */

const DAY_MS = 86400000;

/** Is this a usable 'YYYY-MM-DD'? */
export const isCalendarDate = (value: unknown): boolean =>
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());

/**
 * Today as a calendar day in the user's own timezone.
 *
 * Deliberately built from the local date parts rather than
 * `toISOString().slice(0,10)`: for a store east of UTC the ISO form is still
 * yesterday for the first hours of the morning, which would show a receptionist
 * yesterday's arrivals list at 7am.
 */
export const today = (now: Date = new Date()): string => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

/** A calendar day, shifted by whole days. Works across months and years. */
export const addDays = (date: string, days: number): string => {
    if (!isCalendarDate(date)) return date;
    const t = Date.parse(`${date}T00:00:00Z`) + days * DAY_MS;
    return new Date(t).toISOString().slice(0, 10);
};

/**
 * Nights between two calendar days, check-out exclusive.
 *
 * The 3rd to the 5th is two nights (the 3rd and the 4th), not three and not
 * one. Returns 0 rather than a negative number for a reversed pair, so a
 * half-typed form never shows a negative bill.
 */
export const nightsBetween = (checkIn: string, checkOut: string): number => {
    if (!isCalendarDate(checkIn) || !isCalendarDate(checkOut)) return 0;
    const a = Date.parse(`${checkIn}T00:00:00Z`);
    const b = Date.parse(`${checkOut}T00:00:00Z`);
    return Math.max(0, Math.round((b - a) / DAY_MS));
};

/**
 * Do two stays clash?
 *
 * Half-open ranges: `[checkIn, checkOut)`. So 3rd–5th and 5th–7th do NOT
 * overlap — that is the same-day turnover a lodge does every week, and the one
 * case worth writing a test for.
 */
export const rangesOverlap = (
    aIn: string, aOut: string,
    bIn: string, bOut: string,
): boolean => aIn < bOut && bIn < aOut;

/** Does a stay cover a given night? (A guest leaving today is not in tonight.) */
export const coversNight = (booking: Pick<LodgeBooking, 'checkIn' | 'checkOut'>, date: string): boolean =>
    booking.checkIn <= date && booking.checkOut > date;

/**
 * Nights of a stay that fall inside a reporting window, both bounds being
 * calendar days and the window inclusive of `to`.
 *
 * Used for occupancy, which is dated by the nights stayed rather than by when
 * the stay was paid for — a stay spanning a month end belongs partly to each.
 */
export const nightsInWindow = (
    booking: Pick<LodgeBooking, 'checkIn' | 'checkOut'>,
    from: string,
    to: string,
): number => {
    const start = booking.checkIn > from ? booking.checkIn : from;
    const endExclusive = addDays(to, 1);
    const end = booking.checkOut < endExclusive ? booking.checkOut : endExclusive;
    return nightsBetween(start, end);
};

/* --------------------------------- rooms ----------------------------------- */

/** The statuses that hold a room. Mirrors the server's list. */
export const LIVE_STATUSES: LodgeBooking['status'][] = ['reserved', 'checked_in'];

export const isLive = (booking: Pick<LodgeBooking, 'status'>): boolean =>
    LIVE_STATUSES.includes(booking.status);

/**
 * What a room is doing on a day.
 *
 * 'arriving' is its own state rather than being folded into 'occupied': a room
 * whose guest has not walked in yet still has to be cleaned and cannot be sold,
 * and the receptionist needs to tell the two apart at a glance.
 */
export const roomStateOn = (room: LodgeRoom, date: string): RoomState => {
    if (room.status !== 'active') return 'out_of_service';
    if (!room.currentBookingId) return 'free';
    if (room.currentStatus === 'checked_in') return 'occupied';
    if (room.currentCheckIn === date) return 'arriving';
    // A reservation that started before today but was never checked in: the
    // room is still committed to that guest, so it is not sellable.
    return 'arriving';
};

export const ROOM_STATE_LABEL: Record<RoomState, string> = {
    free: 'Free',
    occupied: 'Occupied',
    arriving: 'Arriving',
    out_of_service: 'Out of service',
};

/** Rooms grouped by what they are doing, in the order the grid shows them. */
export const summariseRooms = (rooms: LodgeRoom[], date: string) => {
    const counts: Record<RoomState, number> = { free: 0, occupied: 0, arriving: 0, out_of_service: 0 };
    for (const room of rooms) counts[roomStateOn(room, date)] += 1;
    return counts;
};

/* ------------------------------- the desk ---------------------------------- */

/**
 * Today's three lists, which is what a front desk actually works from.
 *
 * `departures` is driven by `checkOut === date` rather than by status, because
 * the whole point of the list is the guests who have NOT been checked out yet.
 */
export const deskLists = (bookings: LodgeBooking[], date: string) => {
    const arrivals = bookings.filter(b => b.status === 'reserved' && b.checkIn === date);
    const inHouse = bookings.filter(b => b.status === 'checked_in');
    const departures = bookings.filter(b => b.status === 'checked_in' && b.checkOut <= date);
    // A reservation whose arrival day has passed and nobody came.
    const overdue = bookings.filter(b => b.status === 'reserved' && b.checkIn < date);
    return { arrivals, inHouse, departures, overdue };
};

export const BOOKING_STATUS_LABEL: Record<LodgeBooking['status'], string> = {
    reserved: 'Booked',
    checked_in: 'In house',
    checked_out: 'Checked out',
    cancelled: 'Cancelled',
    no_show: 'No show',
};

/* -------------------------------- the money -------------------------------- */

export interface StayCharge {
    nights: number;
    /** rate × nights, before tax and before any discount. */
    subtotal: number;
    tax: number;
    total: number;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * What a stay costs, through the SAME tax engine the till uses.
 *
 * Deliberately not hand-rolled: `utils/tax.ts` is a mirror of the server's
 * engine, so the figure shown on the charge sheet is the figure `POST /sales`
 * will arrive at — including when the store prices tax-inclusive, where tax is
 * extracted from the rate rather than added to it.
 *
 * `nightsOverride` exists for the guest who wants a night more or less than
 * was booked: the desk charges the nights agreed, and the booking's dates are corrected to
 * match before it is settled.
 */
export const chargeForStay = (
    booking: Pick<LodgeBooking, 'checkIn' | 'checkOut' | 'rate'>,
    settings: Pick<StoreSettings, 'taxRate' | 'pricesIncludeTax'> | null | undefined,
    taxClass: string = 'standard',
    nightsOverride?: number,
): StayCharge => {
    const nights = nightsOverride ?? nightsBetween(booking.checkIn, booking.checkOut);
    const rate = Number(booking.rate) || 0;
    const result = computeTax(
        [{ price: rate, quantity: nights, taxClass: toTaxClass(taxClass) }],
        0,
        {
            standardRatePct: Number(settings?.taxRate) || 0,
            pricesIncludeTax: !!settings?.pricesIncludeTax,
        },
    );
    return {
        nights,
        subtotal: round2(result.subtotal),
        tax: round2(result.tax),
        total: round2(result.total),
    };
};

/**
 * The cart a stay settles as: one line, the room-night product, quantity =
 * nights.
 *
 * One line and not one per night, because that is what the guest agreed to and
 * what a receipt should read like — and because the per-product report then
 * shows room nights sold, which is the number an owner asks for.
 */
export const stayCartLine = (
    booking: Pick<LodgeBooking, 'productId' | 'roomName' | 'rate' | 'checkIn' | 'checkOut'>,
    roomType: string,
    nightsOverride?: number,
) => {
    const nights = nightsOverride ?? nightsBetween(booking.checkIn, booking.checkOut);
    return {
        productId: booking.productId,
        name: `${roomType} — ${booking.roomName}`,
        quantity: nights,
        price: Number(booking.rate) || 0,
    };
};

/** The label frozen onto the sale, so a receipt and the history still read right. */
export const stayLabel = (booking: Pick<LodgeBooking, 'roomName' | 'guestName'>): string =>
    `Room ${booking.roomName} · ${booking.guestName}`.slice(0, 60);

/* ------------------------------- the figures ------------------------------- */

export interface RoomMetrics {
    roomRevenue: number;
    nightsCharged: number;
    nightsStayed: number;
    availableRoomNights: number;
    occupancyPct: number;
    adr: number;
    revPar: number;
}

/**
 * Occupancy, ADR and RevPAR from the raw counts.
 *
 * The server computes these too; this exists so the numbers can be tested
 * without a database, and so a client-side period change does not have to wait
 * for a round trip to show something sensible.
 *
 * ADR is revenue over nights CHARGED, not over nights stayed: dividing money
 * from one period by nights from another is how a lodge ends up with an average
 * nightly rate that no room has ever been sold at.
 */
export const roomMetrics = (input: {
    roomRevenue: number;
    nightsCharged: number;
    nightsStayed: number;
    rooms: number;
    days: number;
}): RoomMetrics => {
    const availableRoomNights = Math.max(0, input.rooms) * Math.max(0, input.days);
    return {
        roomRevenue: round2(input.roomRevenue),
        nightsCharged: round2(input.nightsCharged),
        nightsStayed: input.nightsStayed,
        availableRoomNights,
        occupancyPct: availableRoomNights > 0 ? round2((input.nightsStayed / availableRoomNights) * 100) : 0,
        adr: input.nightsCharged > 0 ? round2(input.roomRevenue / input.nightsCharged) : 0,
        revPar: availableRoomNights > 0 ? round2(input.roomRevenue / availableRoomNights) : 0,
    };
};

/**
 * Money, safe while the store's settings are still loading.
 *
 * `formatCurrency` reaches straight into `settings.currency`, so calling it
 * before the first fetch lands throws and takes the whole screen down. Every
 * figure in this app goes through here instead: a room rate on a tile that
 * renders a frame early is not worth a blank page.
 */
export const lodgeMoney = (
    amount: number | string | undefined,
    settings: StoreSettings | null | undefined,
): string => (settings?.currency ? formatCurrency(amount, settings) : formatMoney(amount));

/** How a stay's dates read in a sentence: "3 Mar → 5 Mar · 2 nights". */
export const describeStay = (booking: Pick<LodgeBooking, 'checkIn' | 'checkOut'>): string => {
    const nights = nightsBetween(booking.checkIn, booking.checkOut);
    return `${nights} night${nights === 1 ? '' : 's'}`;
};

/**
 * A calendar day as a desk says it: "today", "tomorrow", then a short date.
 *
 * The room tiles printed the raw 'YYYY-MM-DD' — "Out 2026-12-12" — which a
 * receptionist has to read as a date and then work out against today's before
 * it means anything. The three days either side of today are the ones that
 * come up at a front desk, and those are the three worth naming.
 *
 * Parsed at UTC noon so the label cannot slip a day in a timezone behind UTC,
 * the same guard the rest of this file's calendar arithmetic uses.
 */
export const describeDay = (date: string, now: string = today()): string => {
    if (!isCalendarDate(date)) return date;
    if (date === now) return 'today';
    if (date === addDays(now, 1)) return 'tomorrow';
    if (date === addDays(now, -1)) return 'yesterday';
    return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
        weekday: 'short', day: 'numeric', month: 'short',
    });
};
