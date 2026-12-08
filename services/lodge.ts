/**
 * Lodge: rooms and bookings.
 *
 * Every call here passes `skipQueue`, for the same reason open bills do. A
 * booking is SHARED STATE: the receptionist on the morning shift is not the only
 * person who will touch it, and the whole point of the feature is that one room
 * is never let twice. A queued "book room 101" replayed twenty minutes later
 * lands after somebody else has sold that room — and the device that queued it
 * spent the whole time showing a confirmed booking that does not exist.
 *
 * A clear "you need a connection to take a booking" is far better than a
 * quietly double-let room. Ordinary offline SALES are unaffected and still
 * queue as they always have.
 */
import { api } from './api';
import type { LodgeBooking, LodgeRoom } from '../components/lodge-app/lodgeModel';

const BASE = '/lodge';

/** Shared writes must not be deferred — see the note at the top of this file. */
const NO_QUEUE = { skipQueue: true } as const;

export interface RoomInput {
    name: string;
    roomType?: string;
    rate: number;
    /** Optional servicing cost per night (linen, laundry), for a real margin. */
    costPrice?: number;
    capacity?: number | null;
    note?: string | null;
    /** The line a guest reads on the public booking page. */
    description?: string | null;
    /** Picture URLs to keep. Leave it out to leave the room's pictures alone. */
    imageUrls?: string[];
    status?: LodgeRoom['status'];
}

export interface BookingInput {
    roomId: string;
    guestName: string;
    guestPhone?: string;
    customerId?: string;
    /** 'YYYY-MM-DD' */
    checkIn: string;
    /** 'YYYY-MM-DD' — the day the guest leaves, exclusive. */
    checkOut: string;
    /** Overrides the room's rate for this stay. */
    rate?: number;
    note?: string;
}

export interface AvailabilityRoom extends LodgeRoom {
    available: boolean;
    clashBookingId?: string | null;
    clashGuestName?: string | null;
    clashCheckIn?: string | null;
    clashCheckOut?: string | null;
}

export interface AvailabilityResult {
    from: string;
    to: string;
    nights: number;
    rooms: AvailabilityRoom[];
}

export interface RoomRevenueRow {
    roomName?: string;
    roomType: string;
    stays: number;
    nights: number;
    revenue: number;
}

export interface RoomRevenueResult {
    startDate: string;
    endDate: string;
    days: number;
    rooms: number;
    availableRoomNights: number;
    /** Dated by the SALE — the platform's one revenue definition. */
    roomRevenue: number;
    nightsCharged: number;
    stays: number;
    adr: number;
    revPar: number;
    /** Dated by the nights STAYED, which is why it is named separately. */
    nightsStayed: number;
    occupancyPct: number;
    byRoom: RoomRevenueRow[];
    byType: RoomRevenueRow[];
}

/* ---------------------------------- rooms ---------------------------------- */

/**
 * Every room, each with the booking holding it on `on` (default today).
 *
 * One call rather than rooms-then-bookings, because this is the screen a
 * receptionist leaves open all day and it has to answer "what can I sell
 * tonight" without stitching two lists together in the browser.
 */
export const listRooms = async (on?: string): Promise<LodgeRoom[]> => {
    const q = on ? `?on=${encodeURIComponent(on)}` : '';
    const rows = await api.get<LodgeRoom[]>(`${BASE}/rooms${q}`);
    return Array.isArray(rows) ? rows : [];
};

export const createRoom = (input: RoomInput) =>
    api.post<LodgeRoom>(`${BASE}/rooms`, input, NO_QUEUE) as Promise<LodgeRoom>;

/**
 * Add photographs to a room.
 *
 * Multipart, appended to whatever the room already has, up to six. Never
 * queued for later replay: an upload that lands tomorrow against a room that
 * has changed is worse than one that fails now and is retried by hand.
 */
export const addRoomPhotos = async (id: string, files: File[]): Promise<LodgeRoom> => {
    const form = new FormData();
    for (const file of files.slice(0, 4)) form.append('photos', file);
    return api.postFormData<LodgeRoom>(`${BASE}/rooms/${encodeURIComponent(id)}/photos`, form) as Promise<LodgeRoom>;
};

/** Drop one picture, named by its url. The file itself is left where it is. */
export const removeRoomPhoto = (id: string, url: string) =>
    api.delete<LodgeRoom>(
        `${BASE}/rooms/${encodeURIComponent(id)}/photos?url=${encodeURIComponent(url)}`,
    ) as Promise<LodgeRoom>;

/**
 * The desk saying yes to a booking a guest sent from their phone.
 *
 * Idempotent on the server, because two people at one desk will both press it.
 */
export const confirmBooking = (id: string) =>
    api.post<LodgeBooking>(`${BASE}/bookings/${encodeURIComponent(id)}/confirm`, {}, NO_QUEUE) as Promise<LodgeBooking>;

export const updateRoom = (id: string, input: Partial<RoomInput>) =>
    api.patch<LodgeRoom>(`${BASE}/rooms/${encodeURIComponent(id)}`, input, NO_QUEUE) as Promise<LodgeRoom>;

/** Which rooms are free across a range. `to` is exclusive, as everywhere here. */
export const getAvailability = (from: string, to: string) =>
    api.get<AvailabilityResult>(
        `${BASE}/availability?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );

/* -------------------------------- bookings --------------------------------- */

export interface BookingQuery {
    status?: LodgeBooking['status'];
    /** Stays that OVERLAP this window, not only those starting in it. */
    from?: string;
    to?: string;
    q?: string;
}

export const listBookings = async (query: BookingQuery = {}): Promise<LodgeBooking[]> => {
    const params = new URLSearchParams();
    if (query.status) params.set('status', query.status);
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.q) params.set('q', query.q);
    const qs = params.toString();
    const rows = await api.get<LodgeBooking[]>(`${BASE}/bookings${qs ? `?${qs}` : ''}`);
    return Array.isArray(rows) ? rows : [];
};

export const getBooking = (id: string) =>
    api.get<LodgeBooking>(`${BASE}/bookings/${encodeURIComponent(id)}`);

/** Book a room. Answers 409 ROOM_NOT_AVAILABLE if somebody got there first. */
export const createBooking = (input: BookingInput) =>
    api.post<LodgeBooking>(`${BASE}/bookings`, input, NO_QUEUE) as Promise<LodgeBooking>;

/** Amend a stay that has not been charged yet. */
export const updateBooking = (id: string, input: Partial<BookingInput>) =>
    api.patch<LodgeBooking>(`${BASE}/bookings/${encodeURIComponent(id)}`, input, NO_QUEUE) as Promise<LodgeBooking>;

/**
 * Check the guest in, against the sale that paid for the stay.
 *
 * The guest pays on ARRIVAL, so this is the paying moment. Called AFTER
 * `POST /sales` has succeeded, exactly as settling an open bill does: the sale
 * is the one authority on money, and this call is safe to retry because the
 * server treats a repeat against the same sale id as a yes.
 */
export const checkInBooking = (id: string, saleId: string) =>
    api.post<LodgeBooking>(
        `${BASE}/bookings/${encodeURIComponent(id)}/check-in`,
        { saleId },
        NO_QUEUE,
    ) as Promise<LodgeBooking>;

/**
 * Check the guest out.
 *
 * The money moved at check-in, so this takes nothing: it is a status flip, and
 * retrying it is a yes. `saleId` is only passed for a stay that was checked in
 * before the lodge charged on arrival and so is in the room unpaid — the server
 * refuses to let such a stay leave without one.
 */
export const checkOutBooking = (id: string, saleId?: string) =>
    api.post<LodgeBooking>(
        `${BASE}/bookings/${encodeURIComponent(id)}/check-out`,
        saleId ? { saleId } : {},
        NO_QUEUE,
    ) as Promise<LodgeBooking>;

/** Cancel or no-show a stay that has not been charged. Manager only. */
export const cancelBooking = (id: string, reason: string, noShow = false) =>
    api.post<LodgeBooking>(
        `${BASE}/bookings/${encodeURIComponent(id)}/cancel`,
        { reason, noShow },
        NO_QUEUE,
    ) as Promise<LodgeBooking>;

/* --------------------------------- revenue --------------------------------- */

export const getRoomRevenue = (startDate: string, endDate: string) =>
    api.get<RoomRevenueResult>(
        `${BASE}/revenue?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
    );

/* ---------------------------------- errors --------------------------------- */

/**
 * Does this error mean somebody else got there first, or that the stay has
 * moved on since this screen last looked?
 *
 * The code is read off `HttpError.body`, which is where services/api.ts puts
 * the server's payload.
 */
export const isLodgeConflict = (err: any): boolean =>
    err?.status === 409 ||
    [
        'ROOM_NOT_AVAILABLE',
        'ROOM_NAME_TAKEN',
        'ROOM_OUT_OF_SERVICE',
        'ROOM_HAS_BOOKINGS',
        'BOOKING_NOT_LIVE',
        'BOOKING_NOT_RESERVED',
        'BOOKING_NOT_CHECKED_IN',
        'BOOKING_ALREADY_CHARGED',
        'BOOKING_CHECKED_IN',
    ].includes(err?.body?.code);

/** The server's own wording, which is written for the person at the desk. */
export const lodgeErrorMessage = (err: any, fallback: string): string =>
    (typeof err?.body?.message === 'string' && err.body.message) || err?.message || fallback;
