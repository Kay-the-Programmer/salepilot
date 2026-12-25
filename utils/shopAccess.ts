import type { User } from '../types';

/** Grace days the server allows after expiry; mirrors SUBSCRIPTION_GRACE_DAYS. */
export const GRACE_DAYS = 3;

/** Why the shop cannot trade. */
export type ShopLock = 'suspended' | 'deactivated' | 'canceled' | 'lapsed';

/**
 * Whether this person's shop is shut, by the rule the server applies in
 * `auth.middleware.ts`, so the screen can say so before a request is refused
 * and stop saying so once it is put right.
 */
export const shopLock = (user: User | null, now = Date.now()): ShopLock | null => {
    if (!user?.currentStoreId || user.role === 'superadmin' || user.role === 'customer') return null;
    if (user.storeStatus === 'suspended') return 'suspended';
    if (user.storeStatus === 'inactive') return 'deactivated';
    if (user.subscriptionStatus === 'canceled') return 'canceled';
    const endsAt = user.subscriptionEndsAt ? new Date(user.subscriptionEndsAt).getTime() : NaN;
    if (!Number.isFinite(endsAt)) return user.subscriptionStatus === 'past_due' ? 'lapsed' : null;
    return now > endsAt + GRACE_DAYS * 86400000 ? 'lapsed' : null;
};
