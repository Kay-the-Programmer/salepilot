/**
 * Firebase Messaging, loaded on demand.
 *
 * Importing firebase/firebase at module scope put ~250 KB of Firebase (plus
 * App Check and Analytics start-up) on the critical path of every signed-in
 * page, only to attach a foreground-push listener. This resolves the SDK when
 * it is first actually needed, after the page has painted.
 */
import type { Messaging } from 'firebase/messaging';

type MessagingApi = typeof import('firebase/messaging');

let cached: Promise<{ messaging: Messaging; api: MessagingApi } | null> | undefined;

export const loadMessaging = (): Promise<{ messaging: Messaging; api: MessagingApi } | null> => {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (!cached) {
        cached = Promise.all([import('./firebase'), import('firebase/messaging')])
            .then(async ([fb, api]) => {
                const messaging = fb.messagingPromise ? await fb.messagingPromise : null;
                return messaging ? { messaging, api } : null;
            })
            .catch(() => null);
    }
    return cached;
};
