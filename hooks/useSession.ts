import { useEffect, useState } from 'react';
import type { User } from '../types';
import { getCurrentUser, refreshSession, SESSION_UPDATED_EVENT } from '../services/authService';
import { getOnlineStatus, SHOP_BLOCKED_EVENT } from '../services/api';

/** How long an open screen can go on showing an old subscription status. */
export const SESSION_REFRESH_MS = 60_000;

/**
 * Keeps the saved session in step with the server. Mounted once, in App.
 *
 * The shop's plan, status and end date are saved on the device at sign-in, but
 * they change elsewhere: the Super Admin records a payment, extends a trial or
 * suspends the shop. So they are read again when the app opens, every minute
 * while it is on screen, when somebody comes back to it, when the connection
 * returns, and when the server refuses a request because the shop is blocked.
 */
export const useSessionRefresh = (): void => {
    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === 'visible' && getOnlineStatus()) void refreshSession();
        };
        refresh();
        const timer = window.setInterval(refresh, SESSION_REFRESH_MS);
        window.addEventListener('focus', refresh);
        window.addEventListener('onlineStatusChange', refresh);
        window.addEventListener(SHOP_BLOCKED_EVENT, refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('onlineStatusChange', refresh);
            window.removeEventListener(SHOP_BLOCKED_EVENT, refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);
};

/** The saved session, re-rendering when it changes. */
export const useSession = (): User | null => {
    const [, bump] = useState(0);
    useEffect(() => {
        const onChange = () => bump(n => n + 1);
        window.addEventListener(SESSION_UPDATED_EVENT, onChange);
        return () => window.removeEventListener(SESSION_UPDATED_EVENT, onChange);
    }, []);
    return getCurrentUser();
};
