import { api } from '../../services/api';

/**
 * Tell the server a shop opened an app, so Super Admin can see which parts
 * of SalePilot are used and which are not. Only the app's route name is sent
 * (e.g. "inv", "crm"): no page content, no ids, no search text. The server
 * keeps one counter per shop, app and day.
 *
 * Re-entering the same app within a few minutes (a reload, back-and-forth
 * between two screens) counts once, so the numbers mean "opened", not "rendered".
 */
const REPEAT_WINDOW_MS = 5 * 60 * 1000;
// Kept in sessionStorage so a page reload inside the window is not a new open.
const KEY = 'sp.appOpen.';
const lastSentAt = (app: string) => { try { return Number(sessionStorage.getItem(KEY + app)) || 0; } catch { return 0; } };
const markSent = (app: string, t: number) => { try { sessionStorage.setItem(KEY + app, String(t)); } catch { /* private mode */ } };
const APP_ID = /^[a-z][a-z0-9-]{0,39}$/;
// Public and sign-in pages are not apps a shop uses.
const NOT_APPS = new Set(['login', 'register', 'shop', 'marketplace', 'about', 'privacy', 'terms', 'support', 'menu-public', 'q', 'auth', 'verify']);

export const sendAppOpen = (route: string | undefined) => {
    const app = (route || '').toLowerCase();
    if (!APP_ID.test(app) || NOT_APPS.has(app)) return;
    const now = Date.now();
    if (now - lastSentAt(app) < REPEAT_WINDOW_MS) return;
    markSent(app, now);
    // Fire and forget, never queued offline: a missed count is fine, a
    // backlog of analytics clogging the sales queue is not.
    api.post('/analytics/app-open', { app, client: 'web' }, { skipQueue: true }).catch(() => {});
};
