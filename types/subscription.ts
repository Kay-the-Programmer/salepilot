/**
 * A tier as `GET /subscriptions/plans` sends it — the Super-Admin-configured
 * catalogue, not a copy kept in the client. Everything after `features` is
 * absent on an older backend, so read each one defensively.
 */
export interface BackendPlan {
    id: string;
    name: string;
    price: number;
    currency: string;
    interval: string;
    description: string;
    features: string[];
    /** Capacity: shops / seats / products / AI requests. `-1` = unlimited. */
    limits?: { stores?: number; seats?: number; products?: number; aiRequests?: number };
    /** Paid capabilities this tier includes (core ones are implicit). */
    moduleIds?: string[];
    aiRequestsLimit?: number;
    /** Whether the console marks this tier as the one to highlight. */
    isPopular?: boolean;
    sortOrder?: number;
    /** The yearly discount in percent, as the server will actually charge it. */
    annualDiscountPercent?: number;
}

export interface SubscriptionHistoryItem {
    id: string;
    planName: string;
    amount: number;
    /** Referral credit that came off this payment. */
    discountApplied?: number;
    currency: string;
    status: 'active' | 'expired' | 'cancelled' | 'payment_failed' | 'pending' | 'succeeded';
    startDate: string;
    endDate: string;
    paymentMethod: string;
    reference: string;
    createdAt: string;
    invoiceUrl?: string;
    invoiceId?: string;
}
