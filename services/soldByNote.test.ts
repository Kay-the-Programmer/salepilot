import { afterAll, describe, expect, it, vi } from 'vitest';

/**
 * Each sale carries a note saying who rang it up, so one made offline stays
 * with its cashier. The server calls it `sold_by_token` at sign-in, and the
 * app once dropped it.
 */
const signedIn = { id: 'mary', name: 'Mary', email: 'm@example.test', role: 'staff', token: 't', current_store_id: 's', sold_by_token: 'note-of-mary' };
const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => { saved.set(k, v); },
    removeItem: (k: string) => { saved.delete(k); },
});
vi.stubGlobal('fetch', async () => new Response(JSON.stringify(signedIn), { status: 200, headers: { 'content-type': 'application/json' } }));
vi.mock('./api', () => ({ api: { post: async () => signedIn }, API_BASE_URL: '', cookieSessionWorks: async () => false, getCsrfHeader: () => ({}) }));
vi.mock('./savedLists', () => ({ forgetAllSaved: () => {} }));
vi.mock('./errorReporting', () => ({ setErrorUser: () => {} }));
afterAll(() => vi.unstubAllGlobals());

describe('the note put on each sale', () => {
    it('is kept when a cashier signs in', async () => {
        const auth = await import('./authService');
        await auth.login('m@example.test', 'x');
        expect(auth.getCurrentUser()?.soldByToken).toBe('note-of-mary');
    });
});
