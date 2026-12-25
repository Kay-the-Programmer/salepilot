import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Sending what was done offline.
 *
 * The server files a write in whichever shop the user is in when it arrives.
 * So the queue may only be sent from the shop it was filled in, or a sale made
 * in one shop lands in the books of another.
 */
const h = vi.hoisted(() => ({ queue: [] as any[] }));

vi.mock('./dbService', () => {
  const here = (shop?: string) => h.queue.filter(i => !shop || !i.storeId || i.storeId === shop);
  const known: Record<string, any> = {
    getQueuedMutations: async (shop?: string) => here(shop).map(i => ({ ...i })),
    getActiveMutationCount: async (shop?: string) => here(shop).filter(i => i.status !== 'failed').length,
    addMutationToQueue: async (endpoint: string, options: any, meta: any) => {
      h.queue.push({ id: h.queue.length + 1, endpoint, options, status: 'pending', retries: 0, maxRetries: 8, timestamp: h.queue.length, ...meta });
    },
    deleteQueuedMutation: async (id: number) => { h.queue = h.queue.filter(i => i.id !== id); },
    deadLetterMutation: async (id: number) => { h.queue.find(i => i.id === id).status = 'failed'; },
  };
  return {
    dbService: new Proxy({}, { get: (_t, p) => known[String(p)] ?? (async () => undefined) }),
    STORE_KEY_PATHS: { sales: 'transactionId' },
    genClientRequestId: () => `key-${Math.random()}`,
  };
});

let shop = 'shop-a';
let online = false;
let reply: (url: string) => { status: number; body: any };
const sent: string[] = [];
let api: typeof import('./api');

beforeEach(async () => {
  h.queue = []; sent.length = 0; shop = 'shop-a'; online = false;
  reply = () => ({ status: 201, body: {} });
  vi.stubGlobal('navigator', { get onLine() { return online; } });
  vi.stubGlobal('localStorage', {
    getItem: () => JSON.stringify({ id: 'u1', role: 'admin', currentStoreId: shop }),
    setItem: () => undefined, removeItem: () => undefined,
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
    sent.push(`${shop} ${JSON.parse(init.body).name}`);
    const { status, body } = reply(url);
    return { ok: status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) };
  }));
  api = await import('./api');
});
afterEach(() => vi.unstubAllGlobals());

describe('the offline queue', () => {
  it('is sent only while its own shop is open', async () => {
    await api.api.post('/sales', { name: 'sold in a' });
    shop = 'shop-b';
    await api.api.post('/sales', { name: 'sold in b' });
    expect(await api.getPendingMutationCount()).toBe(1);

    online = true;
    await api.syncOfflineMutations();
    expect(sent).toEqual(['shop-b sold in b']);
    expect(h.queue).toHaveLength(1);

    shop = 'shop-a';
    await api.syncOfflineMutations();
    expect(sent).toEqual(['shop-b sold in b', 'shop-a sold in a']);
    expect(h.queue).toHaveLength(0);
  });

  it('stops when the shop is switched half way', async () => {
    await api.api.post('/sales', { name: 'one' });
    await api.api.post('/sales', { name: 'two' });
    online = true;
    reply = () => { shop = 'shop-b'; return { status: 201, body: {} }; };
    await api.syncOfflineMutations();
    expect(sent).toHaveLength(1);
    expect(h.queue).toHaveLength(1);
  });

  it('still sends items queued before the shop was kept with them', async () => {
    h.queue.push({ id: 1, endpoint: '/sales', options: { method: 'POST', body: '{"name":"old"}' }, status: 'pending', retries: 0, maxRetries: 8, timestamp: 1 });
    online = true;
    await api.syncOfflineMutations();
    expect(sent).toEqual(['shop-a old']);
  });

  it('counts "already recorded" as sent, and any other refusal as failed', async () => {
    await api.api.post('/sales', { name: 'got through' });
    online = true;
    reply = () => ({ status: 409, body: { code: 'ALREADY_RECORDED' } });
    expect(await api.syncOfflineMutations()).toMatchObject({ succeeded: 1, deadLettered: 0, remaining: 0 });

    online = false;
    await api.api.post('/sales', { name: 'refused' });
    online = true;
    reply = () => ({ status: 409, body: { code: 'SOMETHING_ELSE' } });
    expect(await api.syncOfflineMutations()).toMatchObject({ succeeded: 0, deadLettered: 1 });
  });
});
