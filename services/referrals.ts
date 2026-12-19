import { api } from './api';

export interface ReferralSummary {
    code: string;
    /** What one referred business earns you. */
    rewardValue: number;
    currency: string;
    /** Comes off the next subscription payment of `storeId`. */
    balance: number;
    storeId: string | null;
    storeName: string | null;
    totalEarned: number;
    /** Earned, but waiting for you to open a shop of your own. */
    waiting: number;
    signedUp: number;
    referrals: { name: string; status: 'signed_up' | 'rewarded'; reward: number; at: string | null }[];
}

export const getReferrals = () => api.get<ReferralSummary>('/subscriptions/referrals');

export const checkReferralCode = async (code: string): Promise<boolean> =>
    (await api.get<{ valid: boolean }>(`/subscriptions/referrals/check/${encodeURIComponent(code)}`)).valid;

const KEY = 'salePilotReferralCode';

/** Keep an invite link's code for this tab (null forgets it). */
export const rememberReferralCode = (code: string | null): void => {
    try {
        if (code) sessionStorage.setItem(KEY, code);
        else sessionStorage.removeItem(KEY);
    } catch { /* private mode */ }
};

export const rememberedReferralCode = (): string | null => {
    try { return sessionStorage.getItem(KEY); } catch { return null; }
};
