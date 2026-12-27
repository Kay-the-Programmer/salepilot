/**
 * The customer's side of a QR code, from the browser they scanned it with.
 *
 * Its own tiny fetch wrapper rather than `services/api`, deliberately. That
 * module is built for a signed-in operator: it attaches the session token,
 * queues failed writes for replay, and raises a "session expired" event on a
 * 401. None of that fits a stranger at a table — a queued order replayed later
 * is an order nobody cooked, and a 401 here means "sign up again", not "your
 * shift has ended".
 *
 * The member token is kept per venue in localStorage, so a regular who scans
 * the code again next week is recognised without filling the form in a second
 * time, and a customer who visits two venues is a member of each.
 */
import { API_BASE_URL } from './api';
import type { CustomerOrder, MemberOffer } from '../types';

export interface MemberMenuItem {
    id: string;
    name: string;
    price: number;
    categoryId?: string | null;
    description?: string | null;
    imageUrl?: string | null;
    available: boolean;
}

export interface MemberMenuSection {
    id: string;
    name: string;
    items: MemberMenuItem[];
}

export interface MemberSelf {
    id: string;
    name: string;
    phone?: string | null;
    birthMonth?: number | null;
    birthDay?: number | null;
    marketingOptIn?: boolean;
    memberSince?: string | null;
}

/** A room as the guest's phone shows it: pictures first. */
export interface MemberRoom {
    id: string;
    name: string;
    roomType: string;
    description?: string | null;
    rate: number;
    capacity?: number | null;
    images: string[];
    available: boolean;
}

/** The nights the rooms list is answering for. Check-out is exclusive. */
export interface StayRange {
    from: string;
    to: string;
    nights: number;
}

/**
 * A code the member holds and can spend. The difference between this and an
 * offer is the code: an offer is something to read, a reward is something to
 * bring back.
 */
export interface MemberReward {
    id: string;
    code: string;
    kind: 'join' | 'promotion' | 'birthday' | 'manual';
    label: string;
    message?: string | null;
    discountPercent: number;
    status: 'issued' | 'redeemed' | 'expired' | 'void';
    issuedAt?: string | null;
    expiresAt?: string | null;
    redeemedAt?: string | null;
}

/** What a first-time scanner is offered for joining, shown before the form. */
export interface JoinOffer {
    percent: number;
    message?: string | null;
    validDays: number;
}

/** A stay this phone asked for, in the words a guest understands. */
export interface MemberBooking {
    id: string;
    roomName: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    rate: number;
    estimatedTotal: number;
    currency: { symbol: string; code: string; position: string };
    status: 'awaiting_confirmation' | 'confirmed' | 'cancelled' | 'finished';
    note?: string | null;
}

export interface MenuPayload {
    venue: {
        name: string;
        tagline?: string | null;
        logoUrl?: string | null;
        phone?: string | null;
        address?: string | null;
        currency: { symbol: string; code: string; position: string };
    };
    /** What this code opens. Absent on an older server: read as a table. */
    kind?: 'table' | 'rooms';
    table: { label: string; token: string };
    welcomeMessage?: string | null;
    showPoints: boolean;
    birthdayDiscountPercent: number;
    joinOffer?: JoinOffer | null;
    menu: MemberMenuSection[];
    /** Only on a rooms code. */
    rooms?: MemberRoom[];
    stay?: StayRange;
    promotions: MemberOffer[];
    member: MemberSelf | null;
    points?: number | null;
    offers?: MemberOffer[];
    birthdayOffer?: MemberOffer | null;
    rewards?: MemberReward[];
    proofCode?: string | null;
}

export interface MemberPayload {
    member: MemberSelf;
    points?: number | null;
    offers?: MemberOffer[];
    birthdayOffer?: MemberOffer | null;
    rewards?: MemberReward[];
    /** Set while staff have not yet confirmed this phone belongs to the number typed. */
    proofCode?: string | null;
    /** Called out on its own by /join: the thing they just earned. */
    welcomeReward?: MemberReward | null;
    orders?: CustomerOrder[];
}

/** An error carrying the server's own wording, which is written for the customer. */
export class MenuError extends Error {
    status: number;
    code?: string;
    constructor(status: number, message: string, code?: string) {
        super(message);
        this.name = 'MenuError';
        this.status = status;
        this.code = code;
    }
}

const tokenKey = (code: string) => `sp_member_token_${code}`;
const orderKey = (code: string) => `sp_order_ticket_${code}`;

/**
 * The ticket for the order this phone has just sent.
 *
 * Ordering no longer needs a name and a number, so there is no member token to
 * say "that one is mine" when the page asks whether the bar has seen it. The
 * server hands this out with the order; it is kept per code and replaced by
 * the next order, because only the live one is ever asked about.
 */
export const savedOrderTicket = (code: string): { orderId: string; token: string } | null => {
    try {
        const raw = sessionStorage.getItem(orderKey(code));
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed?.orderId && parsed?.token ? parsed : null;
    } catch { return null; }
};

export const saveOrderTicket = (code: string, orderId: string, token: string): void => {
    try { sessionStorage.setItem(orderKey(code), JSON.stringify({ orderId, token })); } catch { /* private mode */ }
};

export const forgetOrderTicket = (code: string): void => {
    try { sessionStorage.removeItem(orderKey(code)); } catch { /* nothing to forget */ }
};

export const savedMemberToken = (code: string): string | null => {
    try { return localStorage.getItem(tokenKey(code)); } catch { return null; }
};

export const saveMemberToken = (code: string, token: string): void => {
    try { localStorage.setItem(tokenKey(code), token); } catch { /* private window: they can still order, just not be remembered */ }
};

export const forgetMemberToken = (code: string): void => {
    try { localStorage.removeItem(tokenKey(code)); } catch { /* nothing to forget */ }
};

const call = async <T>(
    path: string,
    init: RequestInit = {},
    memberToken?: string | null,
    orderToken?: string | null,
): Promise<T> => {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(init.headers as Record<string, string> | undefined),
    };
    if (memberToken) headers['X-Member-Token'] = memberToken;
    if (orderToken) headers['X-Order-Token'] = orderToken;

    let resp: Response;
    try {
        resp = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    } catch {
        throw new MenuError(0, 'You appear to be offline. Check your connection and try again.');
    }

    const text = await resp.text().catch(() => '');
    let body: any;
    try { body = text ? JSON.parse(text) : undefined; } catch { body = undefined; }

    if (!resp.ok) {
        throw new MenuError(
            resp.status,
            body?.message || 'Something went wrong. Try again in a moment.',
            body?.code,
        );
    }
    return body as T;
};

/**
 * The venue, the code, and whatever it opens — a menu or a list of rooms.
 *
 * `stay` narrows the rooms to nights the guest has picked; leaving it out
 * means tonight, which is what somebody standing in reception means.
 */
export const loadMenu = (
    code: string,
    memberToken?: string | null,
    stay?: { from: string; to: string } | null,
): Promise<MenuPayload> => {
    const q = stay ? `?from=${encodeURIComponent(stay.from)}&to=${encodeURIComponent(stay.to)}` : '';
    return call<MenuPayload>(`/order/${encodeURIComponent(code)}${q}`, { method: 'GET' }, memberToken);
};

/** Sign up, or be recognised from a number the venue already has. */
export const join = (
    code: string,
    input: { name: string; phone: string; birthMonth?: number | null; birthDay?: number | null; optIn: boolean },
    memberToken?: string | null,
): Promise<MemberPayload & { memberToken: string; isNew: boolean }> =>
    // The token this phone already holds goes with the request, so joining at
    // a second code in the same venue does not sign it out of the first.
    call(
        `/order/${encodeURIComponent(code)}/join`,
        { method: 'POST', body: JSON.stringify(input) },
        memberToken,
    );

export const loadSelf = (code: string, memberToken: string): Promise<MemberPayload> =>
    call<MemberPayload>(`/order/${encodeURIComponent(code)}/me`, { method: 'GET' }, memberToken);

/**
 * Send the order. No membership needed — a customer at a table wants a drink,
 * not an account. The ticket that comes back is what proves the order is this
 * phone's afterwards.
 */
export const sendOrder = (
    code: string,
    memberToken: string | null,
    items: { productId: string; quantity: number }[],
    note?: string,
): Promise<{ order: CustomerOrder; orderToken?: string; points?: number | null }> =>
    call(
        `/order/${encodeURIComponent(code)}/orders`,
        { method: 'POST', body: JSON.stringify({ items, note }) },
        memberToken,
    );

export const orderStatus = (
    code: string, memberToken: string | null, orderId: string, orderToken?: string | null,
): Promise<{ order: CustomerOrder }> =>
    call(
        `/order/${encodeURIComponent(code)}/orders/${encodeURIComponent(orderId)}`,
        { method: 'GET' }, memberToken, orderToken,
    );

export const cancelOrder = (
    code: string, memberToken: string | null, orderId: string, orderToken?: string | null,
): Promise<{ order: CustomerOrder }> =>
    call(
        `/order/${encodeURIComponent(code)}/orders/${encodeURIComponent(orderId)}/cancel`,
        { method: 'POST' }, memberToken, orderToken,
    );

/**
 * "That was me" — the details, asked once, after the order has gone.
 *
 * Optional by design: an order that is never claimed is served just the same.
 * Claiming puts the customer on the order and pays out its points.
 */
export const claimOrder = (
    code: string,
    orderId: string,
    orderToken: string,
    input: { name: string; phone: string; birthMonth?: number | null; birthDay?: number | null; optIn: boolean },
    memberToken?: string | null,
): Promise<MemberPayload & { memberToken: string; order: CustomerOrder }> =>
    call(
        `/order/${encodeURIComponent(code)}/orders/${encodeURIComponent(orderId)}/claim`,
        { method: 'POST', body: JSON.stringify(input) },
        memberToken, orderToken,
    );

/** Book a room from a scanned rooms code. Check-out is exclusive. */
export const bookRoom = (
    code: string,
    memberToken: string,
    input: { roomId: string; checkIn: string; checkOut: string; note?: string },
): Promise<{ booking: MemberBooking }> =>
    call(
        `/order/${encodeURIComponent(code)}/bookings`,
        { method: 'POST', body: JSON.stringify(input) },
        memberToken,
    );

/** The stays this phone has asked for. */
export const myBookings = (code: string, memberToken: string): Promise<{ bookings: MemberBooking[] }> =>
    call(`/order/${encodeURIComponent(code)}/bookings`, { method: 'GET' }, memberToken);

/** Today, and `days` after it, as 'YYYY-MM-DD'. */
export const isoDay = (offset = 0): string =>
    new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** "Fri 5 Dec" — a date a guest reads, not one a database stores. */
export const readableDay = (iso: string): string => {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};

/** "K60.00" in the venue's own currency, without pulling in the app's settings types. */
export const money = (amount: number, currency: { symbol: string; position: string }): string => {
    const value = (Number(amount) || 0).toFixed(2);
    return currency.position === 'after' ? `${value}${currency.symbol}` : `${currency.symbol}${value}`;
};
