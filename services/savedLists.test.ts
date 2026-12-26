import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Who may see the copies of the shop's lists kept on a device. They are shown
 * before the server has been asked, so these rules are the only thing between
 * one person's figures and the next person at the same till.
 */
const h = vi.hoisted(() => ({ stores: {} as Record<string, Map<string, any>> }));

vi.mock('./dbService', () => {
    const store = (n: string) => (h.stores[n] ??= new Map());
    const keyOf = (n: string, row: any) => row[n === 'sales' ? 'transactionId' : 'id'];
    return {
        STORE_KEY_PATHS: { sales: 'transactionId' },
        genClientRequestId: () => 'key',
        dbService: {
            getAll: async (n: string) => [...store(n).values()],
            get: async (n: string, k: string) => store(n).get(k),
            put: async (n: string, v: any, k?: string) => { store(n).set(k ?? keyOf(n, v), v); },
            bulkPut: async (n: string, rows: any[]) => rows.forEach(r => store(n).set(keyOf(n, r), r)),
            deleteFromStore: async (n: string, k: string) => { store(n).delete(k); },
            clearStore: async (n: string) => store(n).clear(),
            clearSaved: async (n: string) => store(n).forEach((r, k, m) => { if (!r._pending) m.delete(k); }),
            replaceForStore: async (n: string, storeId: string, rows: any[]) => {
                const keep = new Set(rows.map(r => keyOf(n, r)));
                store(n).forEach((r, k, m) => { if (r.storeId === storeId && !r._pending && !keep.has(k)) m.delete(k); });
                rows.forEach(r => store(n).set(keyOf(n, r), r));
            },
        },
    };
});

const signIn = (id: string, role = 'admin', currentStoreId = 's1') =>
    localStorage.setItem('salePilotUser', JSON.stringify({ id, role, currentStoreId }));
const answer = (status: number, body: unknown) => vi.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status < 400, status, headers: { get: () => 'application/json' },
    json: async () => body, text: async () => JSON.stringify(body),
}));
const settled = () => new Promise(r => setTimeout(r, 0));

const load = async () => ({ ...(await import('./savedLists')), ...(await import('./api')) });
let m: Awaited<ReturnType<typeof load>>;
const events: string[] = [];

beforeEach(async () => {
    h.stores = {};
    events.length = 0;
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => { kept.set(k, v); },
        removeItem: (k: string) => { kept.delete(k); },
    });
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('document', { cookie: 'sp_csrf=secret', querySelector: () => null });
    vi.stubGlobal('window', { addEventListener: () => { }, dispatchEvent: (e: Event) => { events.push(e.type); return true; } });
    vi.resetModules();
    m = await load();
    signIn('owner');
});

describe('saved lists', () => {
    it('gives a user back their own copy', async () => {
        await m.saveList('products', [{ id: 'p1' }], true);
        expect(await m.readSavedList('products', true)).toEqual([{ id: 'p1', storeId: 's1' }]);
    });

    it('hides it from the next person on the same till, online and offline', async () => {
        await m.saveList('journalEntries', [{ id: 'j1' }], true);
        signIn('cashier', 'staff');
        expect(await m.readSavedList('journalEntries', true)).toBeUndefined();
        expect(await m.readSavedList('journalEntries')).toBeUndefined();
    });

    it('hides it from the same person after a change of role', async () => {
        await m.saveList('accounts', [{ id: 'a1' }], true);
        signIn('owner', 'staff');
        expect(await m.readSavedList('accounts', true)).toBeUndefined();
    });

    it('never mixes two shops', async () => {
        await m.saveList('products', [{ id: 'p1' }], true);
        signIn('owner', 'admin', 's2');
        expect(await m.readSavedList('products')).toBeUndefined();
    });

    it('does not file an answer under somebody who signed in meanwhile', async () => {
        const asked = m.currentViewer();
        signIn('cashier', 'staff');
        await m.saveList('sales', [{ transactionId: 't1' }], true, asked);
        expect(h.stores.sales?.size ?? 0).toBe(0);
    });

    it('drops what the server no longer has, and keeps unsent changes', async () => {
        await m.saveList('sales', [{ transactionId: 't1' }, { transactionId: 't2' }], true);
        h.stores.sales.set('temp', { transactionId: 'temp', storeId: 's1', _pending: true });
        await m.saveList('sales', [{ transactionId: 't2' }], true);
        expect([...h.stores.sales.keys()].sort()).toEqual(['t2', 'temp']);
    });

    it('erases everything but unsent changes at sign-out', async () => {
        await m.saveList('products', [{ id: 'p1' }], true);
        h.stores.sales = new Map([['temp', { transactionId: 'temp', storeId: 's1', _pending: true }]]);
        h.stores.syncQueue = new Map([['1', { id: 1 }]]);
        await m.forgetAllSaved();
        expect(h.stores.products.size).toBe(0);
        expect(h.stores.sales.size).toBe(1);
        expect(h.stores.syncQueue.size).toBe(1);
    });
});

describe('reading a list', () => {
    it.each([401, 403])('a %i is never answered from the saved copy, which is erased', async (status) => {
        await m.saveList('products', [{ id: 'p1' }], true);
        vi.stubGlobal('fetch', answer(status, { message: 'no' }));
        await expect(m.api.get('/products')).rejects.toThrow();
        expect(h.stores.products.size).toBe(0);
    });

    it('an unreachable server still is', async () => {
        await m.saveList('products', [{ id: 'p1' }], true);
        vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
        expect(await m.api.get('/products')).toHaveLength(1);
    });

    it('ends a cookie session the server has revoked', async () => {
        vi.stubGlobal('fetch', answer(401, { code: 'SESSION_REVOKED' }));
        await expect(m.api.get('/products')).rejects.toThrow();
        expect(events).toContain(m.SESSION_EXPIRED_EVENT);
    });

    it('sends no header that costs a permission check; a write still proves itself', async () => {
        const fetchMock = answer(200, []);
        vi.stubGlobal('fetch', fetchMock);
        await m.api.get('/products');
        await m.api.post('/products', { name: 'x' });
        await settled();
        expect(fetchMock.mock.calls[0][1]?.headers).toEqual({});
        expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ 'X-CSRF-Token': 'secret', 'Content-Type': 'application/json' });
    });
});

describe('the version of a saved copy', () => {
    const row = [{ id: 'p1' }];

    it('is kept with the copy, for its owner only', async () => {
        await m.saveList('products', row, true, undefined, 'v1');
        expect(m.savedVersion('products')).toBe('v1');
        signIn('cashier', 'staff');
        expect(m.savedVersion('products')).toBeUndefined();
        signIn('owner', 'admin', 's2');
        expect(m.savedVersion('products')).toBeUndefined();
    });

    it('is not carried over to the next person’s copy', async () => {
        await m.saveList('products', row, true, undefined, 'v1');
        signIn('cashier', 'staff');
        await m.saveList('products', row, true);
        expect(m.savedVersion('products')).toBeUndefined();
    });

    it('is not given to a filtered view', async () => {
        await m.saveList('products', row, false, undefined, 'v1');
        expect(m.savedVersion('products')).toBeUndefined();
    });

    it('goes when a change is made here that the server has not seen', async () => {
        await m.saveList('products', row, true, undefined, 'v1');
        const edits = m.localEditCount();
        vi.stubGlobal('navigator', { onLine: false });
        await m.api.put('/products/p1', { id: 'p1', price: 5 }).catch(() => undefined);
        expect(m.savedVersion('products')).toBeUndefined();
        expect(m.localEditCount()).toBeGreaterThan(edits);
    });

    it('goes when the server refuses the list, and at sign-out', async () => {
        await m.saveList('products', row, true, undefined, 'v1');
        await m.forgetSavedList('products');
        expect(m.savedVersion('products')).toBeUndefined();
        await m.saveList('products', row, true, undefined, 'v2');
        await m.forgetAllSaved();
        expect(m.savedVersion('products')).toBeUndefined();
    });

    it('says whether an answer came from the server or from the copy', async () => {
        await m.saveList('products', row, true);
        let fromServer = 0;
        vi.stubGlobal('fetch', answer(500, {}));
        expect(await m.api.get('/products', { onServerAnswer: () => { fromServer++; } })).toHaveLength(1);
        expect(fromServer).toBe(0);
        vi.stubGlobal('fetch', answer(200, row));
        await m.api.get('/products', { version: 'v3', onServerAnswer: () => { fromServer++; } });
        await settled();
        expect(fromServer).toBe(1);
        expect(m.savedVersion('products')).toBe('v3');
    });
});
