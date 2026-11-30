import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The idempotency key on a live mutation, and the queue that reuses it.
 *
 * This is C8 for the web client. The server's defence against writing a sale
 * twice is a key it has seen before (`idempotency.middleware`), and the web
 * client cannot fall back on a stable transactionId the way desktop and
 * Android do — it sends `temp_*`, which `createSale` deliberately refuses in
 * favour of a server-minted `SALE-*`. So the key is the only thing standing
 * between a lost reply and a second sale, and it has to be on the FIRST
 * attempt, not only on the replay.
 *
 * `dbService` is mocked wholesale: these tests are about what goes on the wire
 * and what goes in the queue, and IndexedDB exists in neither.
 */
const h = vi.hoisted(() => ({
  queued: [] as { endpoint: string; options: any; meta: any }[],
  keys: [] as string[],
  n: 0,
}));

vi.mock('./dbService', () => {
  const dbService = new Proxy({} as Record<string, unknown>, {
    get: (_target, prop) => {
      if (prop === 'addMutationToQueue') {
        return (endpoint: string, options: any, meta: any) => {
          h.queued.push({ endpoint, options, meta });
          return Promise.resolve(1);
        };
      }
      // Everything else a mutation touches on the way past — optimistic
      // writes, cleanup, counts — is a no-op here.
      return () => Promise.resolve(undefined);
    },
  });
  return {
    dbService,
    STORE_KEY_PATHS: { sales: 'transactionId' },
    genClientRequestId: () => {
      const key = `key-${++h.n}`;
      h.keys.push(key);
      return key;
    },
  };
});

/** Headers of each fetch the client made, in order. */
let sent: Record<string, string>[] = [];

const okJson = (body: unknown) => ({
  ok: true,
  status: 201,
  headers: { get: () => 'application/json' },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

const errJson = (status: number, body: unknown) => ({
  ok: false,
  status,
  headers: { get: () => 'application/json' },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

const keyOf = (i = 0): string | undefined => {
  const headers = sent[i] || {};
  const name = Object.keys(headers).find((k) => k.toLowerCase() === 'x-idempotency-key');
  return name ? headers[name] : undefined;
};

let api: typeof import('./api').api;

beforeEach(async () => {
  h.queued.length = 0;
  h.keys.length = 0;
  h.n = 0;
  sent = [];
  // The client asks `navigator.onLine` before every mutation; node has no
  // such property, which would read as "offline" and skip the live attempt
  // these tests are about.
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  vi.stubGlobal('fetch', vi.fn());
  ({ api } = await import('./api'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const fetchMock = () => globalThis.fetch as unknown as ReturnType<typeof vi.fn>;

const record = (impl: (url: string, init: any) => unknown) => {
  fetchMock().mockImplementation((url: string, init: any) => {
    sent.push({ ...(init?.headers || {}) });
    return Promise.resolve(impl(url, init)) as any;
  });
};

describe('a live mutation', () => {
  it('carries an idempotency key on the FIRST attempt', async () => {
    record(() => okJson({ transactionId: 'SALE-1' }));

    await api.post('/sales', { transactionId: 'temp_1', total: 500 });

    expect(sent).toHaveLength(1);
    expect(keyOf()).toBeTruthy();
    // Not an afterthought on the replay: the key the server will dedupe on was
    // on the request that created the sale.
    expect(keyOf()).toBe(h.keys[0]);
  });

  it('keys a PATCH too, so a stock adjustment cannot apply twice', async () => {
    record(() => okJson({ id: 'p1', stock: 7 }));

    await api.patch('/products/p1/stock', { newQuantity: 7, reason: 'count' });

    expect(keyOf()).toBeTruthy();
  });

  it('sends no key for an auth call, which is never queued', async () => {
    record(() => okJson({ token: 't' }));

    await api.post('/auth/login', { email: 'a@b.c', password: 'x' });

    expect(keyOf()).toBeUndefined();
  });
});

describe('a reply that never arrives', () => {
  it('queues the sale under the SAME key the live attempt used', async () => {
    // The dangerous case, and the whole reason the key moved to the live
    // request: the POST reached the server and the sale was written, but the
    // reply was lost. The browser reports a failure, so the client queues and
    // replays — and the server can only recognise its own work if the replay
    // carries the first key. With a fresh key it writes a second sale.
    record(() => {
      throw new TypeError('Failed to fetch');
    });

    const result: any = await api.post('/sales', { transactionId: 'temp_1', total: 500 });

    expect(result.offline).toBe(true);
    expect(h.queued).toHaveLength(1);
    expect(h.queued[0].endpoint).toBe('/sales');
    expect(h.queued[0].meta.clientRequestId).toBe(keyOf());
  });

  it('queues it at all — which the "failed to fetch" test had stopped doing', async () => {
    // This is the regression that mattered. The guard asked whether
    // `err.message` contained "failed to fetch"; by then `request` was
    // wrapping every such failure in a NetworkError whose message is written
    // for the shopkeeper ("You appear to be offline…"). So the guard was false
    // for the only error it existed to catch, the sale was never queued, and
    // the cashier was told to try again — which, if the first POST had landed,
    // is how one payment becomes two sales.
    record(() => {
      throw new TypeError('Failed to fetch');
    });

    await api.post('/sales', { transactionId: 'temp_1', total: 500 });
    await api.put('/products/p1', { name: 'Sugar' });
    await api.patch('/products/p1/stock', { newQuantity: 2 });
    await api.delete('/customers/c1');

    expect(h.queued.map((q) => q.endpoint)).toEqual([
      '/sales',
      '/products/p1',
      '/products/p1/stock',
      '/customers/c1',
    ]);
  });
});

describe('a server that answered', () => {
  it('does not queue a refusal', async () => {
    // A 400 reached the server and was rejected on its merits. Queueing it
    // would replay a write the server has already refused, forever.
    record(() => errJson(400, { message: 'Not enough stock to sell 5 of these.' }));

    await expect(api.post('/sales', { total: 500 })).rejects.toThrow();
    expect(h.queued).toHaveLength(0);
  });

  it('does not queue a 500 either', async () => {
    record(() => errJson(500, { message: 'boom' }));

    await expect(api.post('/sales', { total: 500 })).rejects.toThrow();
    expect(h.queued).toHaveLength(0);
  });
});
