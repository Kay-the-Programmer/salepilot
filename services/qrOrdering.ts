/**
 * QR ordering, the venue's side: table codes, offers, members and the order
 * queue.
 *
 * Every call passes `skipQueue`, for the same reason bills do (see
 * `services/tabs.ts`): these are SHARED state. An "accept" that silently sits
 * in the offline queue is worse than one that fails loudly — replayed twenty
 * minutes later it takes an order the kitchen never saw, while the customer was
 * told all evening that it was coming.
 */
import { api } from './api';
import type { CustomerOrder, MemberRewardRecord, QrOrderCode, QrOrderSettings, QrMember, StorePromotion } from '../types';

const BASE = '/qr-ordering';
const NO_QUEUE = { skipQueue: true } as const;

// --- Codes -------------------------------------------------------------------

/**
 * The venue's codes and its scan settings.
 *
 * `kind` narrows it to the codes that open the menu, or the ones that open the
 * rooms — each screen asks for its own, so an owner is never choosing between
 * two identical black squares. Left out, it answers with all of them.
 */
export const listCodes = (
    kind?: 'table' | 'rooms',
): Promise<{ codes: QrOrderCode[]; settings: QrOrderSettings }> =>
    api.get(`${BASE}/codes${kind ? `?kind=${kind}` : ''}`);

/** One label, or a batch — a venue setting this up has twelve tables. */
export const createCodes = (
    labels: string[],
    kind: 'table' | 'rooms' = 'table',
): Promise<{ codes: QrOrderCode[]; skipped: string[]; message?: string }> =>
    // A batch is all of one kind: a restaurant adds ten tables, a lodge adds
    // one for reception, and nobody adds a mixture in one go.
    api.post(`${BASE}/codes`, { labels, kind }, NO_QUEUE) as Promise<{ codes: QrOrderCode[]; skipped: string[]; message?: string }>;

/** Rename, retire or restore. The token never changes, so a taped-up poster keeps working. */
export const updateCode = (id: string, patch: { label?: string; active?: boolean }): Promise<{ code: QrOrderCode }> =>
    api.patch(`${BASE}/codes/${encodeURIComponent(id)}`, patch, NO_QUEUE) as Promise<{ code: QrOrderCode }>;

// --- Rewards -----------------------------------------------------------------

/**
 * Check a code WITHOUT spending it.
 *
 * Answers 200 either way: `ok` says whether it can be used and `reason` is the
 * sentence to read back to the customer ("that one was used on Tuesday"),
 * which is an answer rather than a fault.
 */
export const lookupReward = (code: string): Promise<{
    ok: boolean;
    reason?: string;
    code?: string;
    reward?: MemberRewardRecord;
}> =>
    api.get(`${BASE}/rewards/lookup/${encodeURIComponent(code)}`) as Promise<any>;

/**
 * Spend it, against the sale that honoured it.
 *
 * Never queued for later: a reward replayed tomorrow would be spent against a
 * sale that has already been given the discount, and the customer would lose
 * a code they had used.
 */
export const redeemReward = (code: string, saleId?: string | null): Promise<{ reward: MemberRewardRecord }> =>
    api.post(`${BASE}/rewards/${encodeURIComponent(code)}/redeem`, { saleId: saleId ?? null }, NO_QUEUE) as Promise<any>;

// --- A guest's phone ----------------------------------------------------------

/** Whose record a guest's six-digit code is asking to see. */
export const checkMemberPhone = (code: string): Promise<{ name: string; phone: string; typedName: string }> =>
    api.get(`${BASE}/members/phone/${encodeURIComponent(code)}`);

/** Staff agree it is them, and their points appear on that phone. */
export const confirmMemberPhone = (code: string): Promise<{ name: string }> =>
    api.post(`${BASE}/members/phone/${encodeURIComponent(code)}`, {}, NO_QUEUE) as Promise<{ name: string }>;

// --- Settings ----------------------------------------------------------------

export const getSettings = (): Promise<{ settings: QrOrderSettings }> => api.get(`${BASE}/settings`);

// Settings are the shop's own configuration rather than shared floor state, so
// this one may queue like any other write: a replayed save lands on the same row.
export const saveSettings = (patch: Partial<QrOrderSettings>): Promise<{ settings: QrOrderSettings }> =>
    api.put(`${BASE}/settings`, patch) as Promise<{ settings: QrOrderSettings }>;

// --- The queue ---------------------------------------------------------------

/**
 * Orders to show the till. 'live' is pending plus accepted: an order a
 * colleague has already taken still belongs on the screen, greyed, rather than
 * vanishing and leaving two waiters wondering.
 */
export const listOrders = async (
    status: 'live' | 'pending' | 'accepted' | 'fulfilled' | 'all' = 'live',
): Promise<CustomerOrder[]> => {
    const rows = await api.get<CustomerOrder[]>(`${BASE}/orders?status=${encodeURIComponent(status)}`);
    return Array.isArray(rows) ? rows : [];
};

/**
 * Take an order.
 *
 * `intoTab` true puts the lines on the table's bill, merging with one already
 * live, which is what a venue running bills wants. False takes the order
 * without opening a bill, for a till that is going to ring it up now — that
 * path then calls `fulfillOrder` with the sale.
 */
export const acceptOrder = (id: string, intoTab: boolean): Promise<{ order: CustomerOrder; tabId: string | null }> =>
    api.post(`${BASE}/orders/${encodeURIComponent(id)}/accept`, { intoTab }, NO_QUEUE) as Promise<{ order: CustomerOrder; tabId: string | null }>;

export const rejectOrder = (id: string, reason: string): Promise<{ order: CustomerOrder }> =>
    api.post(`${BASE}/orders/${encodeURIComponent(id)}/reject`, { reason }, NO_QUEUE) as Promise<{ order: CustomerOrder }>;

/** Hand an accepted order back to the queue. Only for orders not on a bill. */
export const releaseOrder = (id: string): Promise<{ order: CustomerOrder }> =>
    api.post(`${BASE}/orders/${encodeURIComponent(id)}/release`, {}, NO_QUEUE) as Promise<{ order: CustomerOrder }>;

/** Sold, against this sale. The bill-path equivalent happens when the bill closes. */
export const fulfillOrder = (id: string, saleId: string): Promise<{ order: CustomerOrder }> =>
    api.post(`${BASE}/orders/${encodeURIComponent(id)}/fulfill`, { saleId }, NO_QUEUE) as Promise<{ order: CustomerOrder }>;

// --- Offers and members ------------------------------------------------------

export const listPromotions = (): Promise<{ promotions: StorePromotion[]; optedInMembers: number; memberCount: number }> =>
    api.get(`${BASE}/promotions`);

export const createPromotion = (
    input: { title: string; body?: string; discountPercent?: number | null; endsAt?: string | null },
): Promise<{ promotion: StorePromotion }> =>
    api.post(`${BASE}/promotions`, input, NO_QUEUE) as Promise<{ promotion: StorePromotion }>;

export const updatePromotion = (
    id: string,
    patch: { title?: string; body?: string; discountPercent?: number | null; active?: boolean; endsAt?: string | null },
): Promise<{ promotion: StorePromotion }> =>
    api.patch(`${BASE}/promotions/${encodeURIComponent(id)}`, patch, NO_QUEUE) as Promise<{ promotion: StorePromotion }>;

/** Text the offer to members who agreed to hear about them. */
export const notifyPromotion = (id: string): Promise<{ sent: number; promotion: StorePromotion; message?: string }> =>
    api.post(`${BASE}/promotions/${encodeURIComponent(id)}/notify`, {}, NO_QUEUE) as Promise<{ sent: number; promotion: StorePromotion; message?: string }>;

export const listMembers = async (): Promise<QrMember[]> => {
    const rows = await api.get<QrMember[]>(`${BASE}/members`);
    return Array.isArray(rows) ? rows : [];
};

/** The server's own wording, which is written for the person at the till. */
export const qrErrorMessage = (err: any, fallback: string): string =>
    (typeof err?.body?.message === 'string' && err.body.message) || err?.message || fallback;

/** Did somebody else get there first? */
export const isOrderConflict = (err: any): boolean =>
    err?.status === 409
    || ['ORDER_NOT_PENDING', 'ORDER_NOT_LIVE', 'TAB_SETTLING', 'ORDER_ON_TAB'].includes(err?.body?.code);
