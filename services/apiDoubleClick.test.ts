import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Two clicks, one write.
 *
 * The server can already recognise a mutation it has seen before — every call
 * carries an `X-Idempotency-Key` — but that key is minted per call, so it only
 * protects a RETRY of one call. Two clicks on Save are two calls with two
 * different keys, and nothing on either side knows they were meant to be one.
 *
 * So `api` joins a second identical mutation to the first while that one is
 * still out. These tests pin both halves of the bargain: an accidental double
 * click writes once, and a deliberate repeat still writes again.
 *
 * `dbService` is mocked wholesale, as in `apiIdempotency.test.ts`: these tests
 * are about what reaches the wire, and IndexedDB does not exist here.
 */
const h = vi.hoisted(() => ({
  queued: [] as { endpoint: string; options: any; meta: any }[],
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
      return () => Promise.resolve(undefined);
    },
  });
  return {
    dbService,
    STORE_KEY_PATHS: { sales: 'transactionId' },
    genClientRequestId: () => `key-${++h.n}`,
  };
});

const okJson = (body: unknown) => ({
  ok: true,
  status: 201,
  headers: { get: () => 'application/json' },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

let api: typeof import('./api').api;

beforeEach(async () => {
  h.queued.length = 0;
  h.n = 0;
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

/** A fetch that does not settle until the test says so. */
function deferredFetch<T>(body: T) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  fetchMock().mockImplementation(async () => {
    await gate;
    return okJson(body) as any;
  });
  return { release: () => release() };
}

describe('a mutation that is already in flight', () => {
  it('is not sent twice when the same click lands twice', async () => {
    const gate = deferredFetch({ id: 'exp_1' });
    const draft = { description: 'Taxi', amount: 50 };

    const first = api.post('/expenses', draft);
    const second = api.post('/expenses', draft);
    gate.release();
    const [a, b] = await Promise.all([first, second]);

    // One expense recorded, and both callers hold the same one.
    expect(fetchMock()).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ id: 'exp_1' });
    expect(b).toEqual(a);
  });

  it('joins a DELETE too, so nothing is deleted twice', async () => {
    const gate = deferredFetch({ ok: true });

    const both = Promise.all([
      api.delete('/products/p1'),
      api.delete('/products/p1'),
    ]);
    gate.release();
    await both;

    expect(fetchMock()).toHaveBeenCalledTimes(1);
  });

  it('still sends a second mutation that differs', async () => {
    const gate = deferredFetch({ id: 'exp' });

    const both = Promise.all([
      api.post('/expenses', { description: 'Taxi', amount: 50 }),
      api.post('/expenses', { description: 'Taxi', amount: 80 }),
    ]);
    gate.release();
    await both;

    expect(fetchMock()).toHaveBeenCalledTimes(2);
  });

  it('leaves FormData alone, because two uploads cannot be compared', async () => {
    const gate = deferredFetch({ url: '/u/1' });
    const fd = () => {
      const f = new FormData();
      f.append('name', 'logo');
      return f;
    };

    const both = Promise.all([
      api.postFormData('/uploads', fd()),
      api.postFormData('/uploads', fd()),
    ]);
    gate.release();
    await both;

    expect(fetchMock()).toHaveBeenCalledTimes(2);
  });
});

describe('once the first mutation has settled', () => {
  it('a deliberate second save goes out as its own request', async () => {
    fetchMock().mockImplementation(async () => okJson({ id: 'exp' }) as any);
    const draft = { description: 'Taxi', amount: 50 };

    // Two taxi fares of the same amount, entered one after the other. Nothing
    // is in flight by the time the second is saved, so it is a real second
    // expense — not the same click arriving twice.
    await api.post('/expenses', draft);
    await api.post('/expenses', draft);

    expect(fetchMock()).toHaveBeenCalledTimes(2);
  });

  it('a retry after a failure is not swallowed', async () => {
    fetchMock().mockImplementationOnce(async () => { throw new TypeError('Failed to fetch'); });
    fetchMock().mockImplementationOnce(async () => okJson({ id: 'exp_1' }) as any);
    const draft = { description: 'Taxi', amount: 50 };

    // Offline, so the first attempt is queued rather than thrown.
    await api.post('/expenses', draft);
    const second = await api.post('/expenses', draft);

    expect(second).toEqual({ id: 'exp_1' });
    expect(fetchMock()).toHaveBeenCalledTimes(2);
  });
});

describe('offline, where a double click is at its worst', () => {
  it('queues the sale once, not twice', async () => {
    // Queued mutations are replayed later. Two queue entries carry two
    // different idempotency keys, so the server would write two sales — the
    // one failure mode the whole idempotency scheme exists to prevent.
    vi.stubGlobal('navigator', { onLine: false });
    const sale = { transactionId: 'temp_1', total: 500 };

    await Promise.all([api.post('/sales', sale), api.post('/sales', sale)]);

    expect(h.queued).toHaveLength(1);
  });
});
