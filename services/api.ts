import { dbService, genClientRequestId, STORE_KEY_PATHS, type SyncQueueItem } from './dbService';
import { currentViewer, forgetSavedList, forgetVersions, readSavedList, readSavedSettings, saveList, saveSettings } from './savedLists';

// Determine API base URL
// Priority:
// 1. Runtime override (window.__API_URL) - useful for containerized builds
// 2. Build-time environment variable (VITE_API_URL) - standard for Vercel/CI
// 3. Dev fallback (localhost)
const LOCAL_BACKEND = 'http://localhost:5000/api';
const ENV_BASE = import.meta.env.VITE_API_URL;


// Optional runtime override: window.__API_URL or <meta name="app:apiUrl" content="...">
const RUNTIME_BASE = (typeof window !== 'undefined' && (window as any).__API_URL) ||
  (typeof document !== 'undefined' ? document.querySelector('meta[name="app:apiUrl"]')?.getAttribute('content') || undefined : undefined);

const getDevFallback = () => {
  return LOCAL_BACKEND;
};


// Ensure BASE_URL is set. If VITE_API_URL is provided, use it; otherwise fallback to dev backend.
let rawBase = (RUNTIME_BASE || ENV_BASE || getDevFallback()).replace(/\/+$/, '');
if (!rawBase.endsWith('/api')) {
  rawBase += '/api';
}
const BASE_URL = rawBase;

/** The resolved API base (…/api). Exposed for building absolute backend URLs
 *  such as the WhatsApp webhook callback shown in the connection settings. */
export const API_BASE_URL = BASE_URL;

/**
 * Diagnostic logger for request URLs / endpoints. OFF by default in every
 * environment so the console isn't flooded (and request URLs never leak to end
 * users in production). Opt in while debugging with either:
 *   • `window.__API_DEBUG = true`, or
 *   • `localStorage.setItem('sp_api_debug', '1')`
 * then reload.
 */
const API_DEBUG: boolean = (() => {
  try {
    if (typeof window !== 'undefined' && (window as any).__API_DEBUG) return true;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('sp_api_debug') === '1') return true;
  } catch { /* ignore */ }
  return false;
})();
const devLog = (...args: unknown[]): void => {
  if (API_DEBUG) console.log(...args);
};


// Storage key used by authService
const CURRENT_USER_KEY = 'salePilotUser';

// Online status helpers
export const getOnlineStatus = (): boolean => {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
};

// Bridge native online/offline to a custom event used in App
if (typeof window !== 'undefined') {
  const dispatchStatus = () => window.dispatchEvent(new Event('onlineStatusChange'));
  window.addEventListener('online', dispatchStatus);
  window.addEventListener('offline', dispatchStatus);
}

/** Fired whenever the offline queue grows or drains, and while a replay runs. */
export const SYNC_CHANGE_EVENT = 'salepilot:syncchange';

/** Fired when a request with a token comes back 401 — the session is over. */
export const SESSION_EXPIRED_EVENT = 'salepilot:sessionexpired';

/** Fired when a request is refused because the shop is suspended, canceled or unpaid. */
export const SHOP_BLOCKED_EVENT = 'salepilot:shopblocked';
const SHOP_BLOCKED_CODES = ['SUBSCRIPTION_REQUIRED', 'STORE_INACTIVE', 'SUBSCRIPTION_CANCELED'];

/**
 * Tell the UI the queue moved. Surfaces showing sync state (the POS status
 * pill) listen for this instead of polling IndexedDB on a timer.
 */
const emitSyncChange = (syncing?: boolean): void => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(SYNC_CHANGE_EVENT, { detail: { syncing: !!syncing } }));
  } catch { /* never let a status ping break a mutation */ }
};

// Auth header helper. Exported so flows that must bypass `request()` — large
// file uploads/downloads that need XHR progress events — reuse one definition
// of where the token lives rather than re-reading localStorage themselves.
/**
 * Echo the CSRF cookie back in a header.
 *
 * The server sets `sp_csrf` as a READABLE cookie next to the httpOnly session
 * one and requires the two to match on any cookie-authenticated write. That
 * works as a defence precisely because another site can make the browser send
 * our cookies but cannot read their values, so it can send the cookie and
 * still never produce this header.
 *
 * Absent when the session is a Bearer token — the server does not ask for it
 * there, since a header cannot be forged cross-site in the first place.
 */
export const getCsrfHeader = (): Record<string, string> => {
  if (typeof document === 'undefined') return {};
  try {
    for (const part of document.cookie.split(';')) {
      const eq = part.indexOf('=');
      if (eq === -1) continue;
      if (part.slice(0, eq).trim() !== 'sp_csrf') continue;
      const value = decodeURIComponent(part.slice(eq + 1).trim());
      return value ? { 'X-CSRF-Token': value } : {};
    }
  } catch (_) { /* document.cookie can throw in sandboxed frames */ }
  return {};
};

/**
 * Does a cookie alone authenticate us? Asked with no Authorization header, so
 * a 200 means the httpOnly cookie reached the API and the JWT no longer needs
 * to be kept in localStorage where a script could read it.
 *
 * It can legitimately fail: the API is on a different SITE for some
 * deployments (a *.vercel.app origin against api.salepilot.space), and a
 * SameSite=Lax cookie is not sent cross-site at all, while Safari blocks the
 * SameSite=None alternative outright. Those origins keep using the Bearer
 * token, which is why this is probed rather than assumed.
 */
export const cookieSessionWorks = async (): Promise<boolean> => {
  try {
    const resp = await fetch(`${BASE_URL}/auth/me`, { credentials: 'include' });
    return resp.ok;
  } catch (_) {
    return false;
  }
};

export const getAuthHeaders = (): Record<string, string> => {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    if (!raw) return {};
    const user = JSON.parse(raw);
    if (user && user.token) {
      return { Authorization: `Bearer ${user.token}` };
    }
  } catch (_) { }
  return {};
};

const hasStoredUser = (): boolean => {
  try { return !!localStorage.getItem(CURRENT_USER_KEY); } catch { return false; }
};

/**
 * Goes up each time a write to the shop's data succeeds. A list that was asked
 * for before a write and arrives after it is already out of date.
 */
let shopWrites = 0;
export const shopWriteCount = (): number => shopWrites;
const NOT_SHOP_DATA = /^\/?(auth|analytics|onboarding|notifications|push|feedback)(\/|$)/;

// Error wording lives in its own module so it is pure and testable.
export { OFFLINE_MESSAGE, NetworkError, messageForStatus } from './apiErrorMessages';
import { NetworkError, messageForStatus, isNetworkError } from './apiErrorMessages';

// Lightweight HTTP error with status and optional payload for better UI handling
export class HttpError extends Error {
  status: number;
  body?: any;
  constructor(status: number, message: string, body?: any) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}

// Generic fetch wrapper
async function request<T>(endpoint: string, init: RequestInit = {}, idempotencyKey?: string): Promise<T> {
  const url = `${BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const isFormData = typeof FormData !== 'undefined' && (init.body as any) instanceof FormData;
  const isRead = !init.method || init.method.toUpperCase() === 'GET';
  // A read sends nothing it does not need. The API is on another host, so any
  // extra header makes the browser ask permission first — a whole round trip
  // before every request. The server checks the CSRF token on writes only, and
  // a read has no body to describe.
  const headers: Record<string, string> = {
    ...getAuthHeaders(),
    ...(isRead ? {} : getCsrfHeader()),
    ...(init.headers as Record<string, string> | undefined),
  };
  // Idempotency key lets the server dedupe a mutation that is retried after an
  // offline queue replay (or a lost response), preventing duplicate sales.
  if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;
  // Dev-only: never logged in production, and never includes the bearer token.
  devLog('[api] Request to', url, '(auth:', headers.Authorization ? 'yes' : 'no', ')');
  if (!isRead && !isFormData && !('Content-Type' in headers) && !('content-type' in headers)) {
    headers['Content-Type'] = 'application/json';
  }

  // `credentials: 'include'` is what lets the httpOnly session cookie travel
  // to the API on a different subdomain. Harmless when the session is still a
  // Bearer token: there is simply no cookie to send.
  //
  // A fetch that never reaches the server rejects with the browser's own
  // TypeError, whose message is "Failed to fetch" — which screens then put in
  // front of the user verbatim. The cause is almost always the connection, so
  // say that instead; the original is kept on `cause` for the console.
  let resp: Response;
  try {
    resp = await fetch(url, { ...init, headers, credentials: 'include' });
  } catch (err) {
    throw new NetworkError(err);
  }
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    let body: any = undefined;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch (_) { /* not JSON — an HTML error page or a proxy's plain text */ }
    // `error` as well as `message`: the API uses both key names.
    const message = messageForStatus(resp.status, body?.message ?? body?.error);
    // 402s come in three shapes now that SalePilot is a paid product:
    //
    //  • SUBSCRIPTION_REQUIRED — the trial or subscription has lapsed past its
    //    grace. Nothing in the shop works until they pay, so this is not an
    //    in-context upsell; it takes over the screen.
    //  • PLAN_LIMIT — they are inside their plan but at a ceiling (staff
    //    logins). Offers an upgrade to a larger tier.
    //  • FEATURE_NOT_IN_PLAN — they are paid up, but this capability belongs to
    //    a higher tier (the books, invoices, reorder suggestions, SMS). A soft
    //    nudge naming the tier, not a lock. `MODULE_LOCKED` is the same thing
    //    under its older name, still sent by a couple of controllers.
    //
    // Each is broadcast for a global host to present, then still thrown so the
    // calling feature fails gracefully.
    //
    // A tier refusal on a plain GET is deliberately silent: the app fetches the
    // ledger, supplier invoices and recurring costs for every shop at start-up,
    // and a shopkeeper on the entry tier must not be met by a modal at login.
    // Only something they did — a POST, PUT, PATCH or DELETE — earns a nudge.
    if (resp.status === 402 && body && typeof body === 'object' && typeof window !== 'undefined') {
      const method = String(init.method || 'GET').toUpperCase();
      try {
        if (body.code === 'SUBSCRIPTION_REQUIRED') {
          window.dispatchEvent(new CustomEvent('salepilot:subscription-required', {
            detail: { message, subscriptionStatus: body.subscriptionStatus, endedAt: body.endedAt },
          }));
        } else if (body.code === 'PLAN_LIMIT') {
          window.dispatchEvent(new CustomEvent('salepilot:plan-limit', {
            detail: { limit: body.limit, allowed: body.allowed, used: body.used, message },
          }));
        } else if ((body.code === 'FEATURE_NOT_IN_PLAN' || body.code === 'MODULE_LOCKED' || body.module) && method !== 'GET') {
          window.dispatchEvent(new CustomEvent('salepilot:feature-locked', {
            detail: {
              module: body.module,
              requiredPlan: body.requiredPlan,
              requiredPlanName: body.requiredPlanName,
              message,
            },
          }));
        }
      } catch (_) { }
    }
    if (SHOP_BLOCKED_CODES.includes(body?.code) && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(SHOP_BLOCKED_EVENT));
    }
    // Dead session: the stored token is missing, expired or has been revoked.
    // Without this the user is left on a screen where every action fails with
    // a toast and nothing explains why or offers a way back.
    //
    // Only for somebody who is signed in, by token or by session cookie (which
    // script cannot see, so the stored user stands in for it) — an unauthenticated
    // call is not an expiry — and never for /auth itself, where a 401 is a
    // wrong password being reported to someone already on the login screen.
    if (
      resp.status === 401
      && !endpoint.startsWith('/auth')
      && (headers.Authorization || hasStoredUser())
      && typeof window !== 'undefined'
    ) {
      try {
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { message } }));
      } catch (_) { }
    }
    throw new HttpError(resp.status, message, body);
  }
  // Try parse JSON, allow empty
  if (!isRead && !NOT_SHOP_DATA.test(endpoint)) shopWrites++;
  const ct = resp.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return (await resp.json()) as T;
  }
  // @ts-ignore - for endpoints that return nothing
  return undefined as T;
}

// When offline or network fails during a mutation, enqueue and return an offline marker
// Serialize RequestInit for IndexedDB-safe storage (FormData is not cloneable)
function serializeOptionsForQueue(options: RequestInit): any {
  const out: any = { method: options.method };
  if (options.headers) out.headers = options.headers;
  const body: any = (options as any).body;
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const entries: any[] = [];
    body.forEach((value, key) => {
      if (value instanceof Blob) {
        // Keep Blob/File as is (structured clone supports it); preserve filename if present
        const file: any = value as any;
        entries.push({ k: key, t: 'blob', v: value, n: file.name || undefined, m: value.type || undefined });
      } else {
        entries.push({ k: key, t: 'string', v: String(value) });
      }
    });
    out.body = { _form: true, entries };
  } else if (typeof body === 'string') {
    out.body = body; // JSON string
  } else if (body != null) {
    try {
      out.body = JSON.stringify(body);
    } catch {
      out.body = String(body);
    }
  }
  return out;
}

function entityFromEndpoint(endpoint: string): string | undefined {
  const store = ENDPOINT_TO_STORE[endpoint.split('?')[0]];
  return store ? store.replace(/s$/, '') : undefined; // 'sales' -> 'sale'
}

/**
 * Ask the service worker to replay the queue once connectivity returns — this
 * fires even if the tab is backgrounded or was closed and reopened. The in-app
 * retry timer is the fallback where Background Sync is unsupported (e.g. Safari).
 */
async function requestBackgroundSync(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator &&
      typeof window !== 'undefined' && 'SyncManager' in window) {
      const reg = await navigator.serviceWorker.ready;
      await (reg as any).sync.register('salepilot-sync-mutations');
    }
  } catch { /* unsupported — covered by the in-app retry timer */ }
}

async function queueAndReturn<T>(
  endpoint: string,
  options: RequestInit,
  bodyEcho?: any,
  meta: { clientRequestId?: string; optimistic?: { store: string; key: any } } = {}
): Promise<T & { offline: true }> {
  forgetVersions();
  const clientRequestId = meta.clientRequestId || genClientRequestId();
  const serialized = serializeOptionsForQueue(options);
  // Persist where the optimistic placeholder lives so a successful replay can
  // remove it precisely (sales are keyed by transactionId, others by id).
  if (meta.optimistic) {
    serialized._optimisticStore = meta.optimistic.store;
    serialized._optimisticKey = meta.optimistic.key;
  }
  await dbService.addMutationToQueue(endpoint, serialized, {
    clientRequestId,
    entity: entityFromEndpoint(endpoint),
    storeId: currentViewer().storeId || undefined,
  });
  requestBackgroundSync();
  emitSyncChange();
  const isForm = typeof FormData !== 'undefined' && bodyEcho instanceof FormData;
  const echo: any = bodyEcho && typeof bodyEcho === 'object' && !isForm ? { ...bodyEcho } : {};
  echo.offline = true;
  echo.clientRequestId = clientRequestId;
  return echo as T & { offline: true };
}
export function buildAssetUrl(url: string): string {
  if (!url) return url;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  const backendBase = BASE_URL.replace(/\/?api$/i, '');
  const path = url.startsWith('/') ? url : `/${url}`;
  return `${backendBase}${path}`;
}

/**
 * Optimistically apply a mutation to the local IndexedDB cache.
 * This ensures the UI is updated immediately even when offline.
 */
async function applyOptimisticUpdate(endpoint: string, method: string, body: any): Promise<{ store: string; key: any } | undefined> {
  const storeName = ENDPOINT_TO_STORE[endpoint.split('?')[0]];
  if (!storeName) return;

  // Honour each store's real key path (sales use transactionId) so the optimistic
  // record can be matched and cleaned up after a successful replay.
  const keyPath = STORE_KEY_PATHS[storeName] || 'id';

  try {
    const currentUser = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || '{}');
    const currentStoreId = currentUser?.currentStoreId;

    if (method === 'POST') {
      const key = body?.[keyPath] || `offline-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
      const item: any = { ...body, [keyPath]: key, _pending: true };

      // Inject storeId for store-scoped data
      if (currentStoreId && !GLOBAL_IDB_STORES.includes(storeName)) {
        item.storeId = currentStoreId;
      }

      await dbService.put(storeName, item);
      return { store: storeName, key };
    } else if (method === 'PUT' || method === 'PATCH') {
      const key = body?.[keyPath] ?? body?.id;
      if (key != null) {
        const existing = await dbService.get<any>(storeName, key);
        await dbService.put(storeName, { ...existing, ...body, _pending: true });
        return { store: storeName, key };
      }
    } else if (method === 'DELETE') {
      // Tombstone rather than hard-delete so the row can be restored if the
      // replay is permanently rejected.
      const entityId = endpoint.split('/').pop();
      if (entityId) {
        const existing = await dbService.get<any>(storeName, entityId);
        if (existing) {
          await dbService.put(storeName, { ...existing, _deleted: true, _pending: true });
        }
        return { store: storeName, key: entityId };
      }
    }
  } catch (err) {
    console.warn('Optimistic update failed:', err);
  }
  return;
}

// Stores that should not be filtered by storeId (global data)
const GLOBAL_IDB_STORES = ['marketStores', 'marketProducts', 'marketRequests'];

// Mapping of API endpoints to IndexedDB stores for automatic caching
const ENDPOINT_TO_STORE: Record<string, string> = {
  '/products': 'products',
  '/categories': 'categories',
  '/customers': 'customers',
  '/suppliers': 'suppliers',
  '/sales': 'sales',
  '/purchase-orders': 'purchaseOrders',
  '/accounting/accounts': 'accounts',
  '/accounting/journal-entries': 'journalEntries',
  '/accounting/supplier-invoices': 'supplierInvoices',
  '/users': 'users',
  '/returns': 'returns',
  '/audit': 'auditLogs',
  '/settings': 'settings'
};

/**
 * Mutations that are in flight right now, keyed by what they would write.
 *
 * The server can already recognise a mutation it has seen before: every call
 * carries an `X-Idempotency-Key` and `idempotency.middleware` replays the
 * first reply instead of writing again. But that key is minted PER CALL, so it
 * only protects a RETRY of one call. Two clicks on Save are two calls with two
 * different keys, and the server has no way to know they were meant to be one.
 *
 * Disabling the button covers most of it — React flushes a click's state
 * update before the next click is handled — but not the cases where the busy
 * flag is only raised after an `await` (a confirmation dialog, a validation
 * round-trip), and not a form that submits on Enter held down. Those are
 * exactly the paths where the user never meant two.
 *
 * So a second identical mutation that arrives while the first is still out
 * joins the first instead of starting its own. Both callers get the same
 * result, which is what an accidental double click should produce: one write.
 * A deliberate repeat — clicking Save again after the first finished — starts
 * its own request as before, because by then nothing is in flight.
 */
const inFlightMutations = new Map<string, Promise<any>>();

/**
 * What makes two mutations "the same": method, endpoint and body. `null` means
 * it cannot be compared safely (a FormData upload, an unserialisable body), in
 * which case the call is left alone.
 */
function mutationKey(method: string, endpoint: string, body: any): string | null {
  if (typeof FormData !== 'undefined' && body instanceof FormData) return null;
  try {
    return `${method} ${endpoint} ${JSON.stringify(body ?? null)}`;
  } catch {
    return null;
  }
}

function dedupeMutation<T>(
  method: string,
  endpoint: string,
  body: any,
  run: () => Promise<T>,
): Promise<T> {
  const key = mutationKey(method, endpoint, body);
  if (!key) return run();
  const existing = inFlightMutations.get(key) as Promise<T> | undefined;
  if (existing) {
    devLog('[api] joined an identical in-flight mutation:', method, endpoint);
    return existing;
  }
  const tracked = run().finally(() => { inFlightMutations.delete(key); });
  inFlightMutations.set(key, tracked);
  return tracked;
}

const liveApi = {
  /**
   * `version` is the server's name for the list as it stood before this was
   * asked, kept with the saved copy. `onServerAnswer` runs only when the answer
   * came from the server, not from the copy that stands in when it fails.
   */
  async get<T>(
    endpoint: string,
    options: { useCache?: boolean; store?: string; version?: string; onServerAnswer?: () => void } = {},
  ): Promise<T> {
    const isOnline = getOnlineStatus();
    const cacheStore = options.store || ENDPOINT_TO_STORE[endpoint.split('?')[0]];

    /** The copy on this device, if this user may see it. Empty counts as none. */
    const savedCopy = async (): Promise<T | undefined> => {
      if (!cacheStore) return undefined;
      if (cacheStore === 'settings') return readSavedSettings<T>();
      const rows = await readSavedList(cacheStore);
      return rows?.length ? rows as unknown as T : undefined;
    };

    if (!isOnline && cacheStore) {
      devLog(`Offline: loading ${endpoint} from cache store ${cacheStore}`);
      const saved = await savedCopy();
      if (saved) return saved;
    }

    const askedFor = currentViewer();
    try {
      const data = await request<T>(endpoint, { method: 'GET' });
      options.onServerAnswer?.();

      // Keep a copy in the background; the caller does not wait for it.
      if (cacheStore === 'settings' && data) {
        saveSettings(data, askedFor, options.version).catch(() => { /* best-effort */ });
      } else if (cacheStore && Array.isArray(data)) {
        // With a query string it is a filtered view, not the whole list.
        saveList(cacheStore, data, !endpoint.includes('?'), askedFor, options.version).catch(() => { /* best-effort */ });
      }

      return data;
    } catch (err) {
      // Refused is not the same as unreachable. Falling back to the saved copy
      // here would show somebody the very list the server just denied them.
      const status = (err as HttpError)?.status;
      if (status === 401 || status === 403) {
        if (cacheStore) await forgetSavedList(cacheStore).catch(() => { /* best-effort */ });
        throw err;
      }
      const saved = await savedCopy();
      if (saved) return saved;
      throw err;
    }
  },

  async post<T>(endpoint: string, body?: any, options: { useCache?: boolean; store?: string; skipQueue?: boolean } = {}): Promise<T | (T & { offline: true })> {
    const reqOptions: RequestInit = {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
      // For FormData, let the browser set the correct multipart headers
      headers: body instanceof FormData ? getAuthHeaders() : undefined,
    };

    const isAuth = endpoint.includes('/auth/');
    // One key, minted BEFORE the live attempt and reused by every replay of it.
    //
    // It has to be on the live request. The dangerous failure is not being
    // offline — it is a POST that reaches the server, is written, and whose
    // REPLY is lost. The browser calls that a failure, so the sale is queued
    // and replayed. With the first key on it, the server recognises the write
    // it already did and replays its cached 201 (`idempotency.middleware`).
    // With a fresh key it has nothing to recognise, and writes a SECOND sale.
    // Paid once, banked twice.
    //
    // The web client cannot lean on the transactionId instead, the way desktop
    // and Android do: it sends `temp_*`, which `createSale` deliberately
    // refuses in favour of a server-minted `SALE-*`, so there is no stable
    // client id for the unique constraint to catch. The key is the only
    // defence this client has.
    //
    // The header was kept off live traffic to avoid a CORS preflight, but
    // `x-idempotency-key` is allow-listed by the API (`index.ts`), and these
    // requests already carry Authorization, a CSRF header and an explicit
    // Content-Type — each of which forces a preflight on its own. There was
    // nothing left to save. Auth requests are never queued, so they carry no
    // key.
    const clientRequestId = isAuth ? undefined : genClientRequestId();

    if (!getOnlineStatus()) {
      if (options.skipQueue || isAuth) {
        throw new NetworkError();
      }
      const optimistic = await applyOptimisticUpdate(endpoint, 'POST', body);
      return queueAndReturn<T>(endpoint, reqOptions, body, { clientRequestId, optimistic });
    }

    try {
      return await request<T>(endpoint, reqOptions, clientRequestId);
    } catch (err: any) {
      // Network errors -> queue; server errors should bubble up
      if (isNetworkError(err)) {
        if (options.skipQueue || isAuth) throw err;
        const optimistic = await applyOptimisticUpdate(endpoint, 'POST', body);
        return queueAndReturn<T>(endpoint, reqOptions, body, { clientRequestId, optimistic });
      }
      throw err;
    }
  },

  async put<T>(endpoint: string, body?: any): Promise<T | (T & { offline: true })> {
    const options: RequestInit = {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
      headers: body instanceof FormData ? getAuthHeaders() : undefined,
    };
    const clientRequestId = genClientRequestId();

    if (!getOnlineStatus()) {
      const optimistic = await applyOptimisticUpdate(endpoint, 'PUT', body);
      return queueAndReturn<T>(endpoint, options, body, { clientRequestId, optimistic });
    }

    try {
      return await request<T>(endpoint, options, clientRequestId);
    } catch (err: any) {
      if (isNetworkError(err)) {
        const optimistic = await applyOptimisticUpdate(endpoint, 'PUT', body);
        return queueAndReturn<T>(endpoint, options, body, { clientRequestId, optimistic });
      }
      throw err;
    }
  },

  /**
   * `skipQueue` refuses to defer the call when offline, as on `post`. Use it
   * for anything shared between devices: a queued edit to a bill another till
   * has since settled would be replayed against a target that has moved on.
   */
  async patch<T>(
    endpoint: string,
    body?: any,
    opts: { skipQueue?: boolean } = {},
  ): Promise<T | (T & { offline: true })> {
    const options: RequestInit = {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
      headers: body instanceof FormData ? getAuthHeaders() : undefined,
    };
    const clientRequestId = genClientRequestId();

    if (!getOnlineStatus()) {
      if (opts.skipQueue) throw new NetworkError();
      const optimistic = await applyOptimisticUpdate(endpoint, 'PATCH', body);
      return queueAndReturn<T>(endpoint, options, body, { clientRequestId, optimistic });
    }

    try {
      return await request<T>(endpoint, options, clientRequestId);
    } catch (err: any) {
      if (isNetworkError(err)) {
        if (opts.skipQueue) throw err;
        const optimistic = await applyOptimisticUpdate(endpoint, 'PATCH', body);
        return queueAndReturn<T>(endpoint, options, body, { clientRequestId, optimistic });
      }
      throw err;
    }
  },

  /**
   * `body` is optional because most deletes need none; it exists for the few
   * that carry a confirmation.
   *
   * `skipQueue` refuses to defer the call when offline instead of queueing it.
   * Use it for anything irreversible: a queued delete is replayed later, from
   * a device whose owner has long since moved on, against a target that may no
   * longer be the one they were looking at.
   */
  async delete<T>(
    endpoint: string,
    body?: any,
    options: { skipQueue?: boolean } = {},
  ): Promise<T | (T & { offline: true })> {
    const reqOptions: RequestInit = body === undefined
      ? { method: 'DELETE' }
      : { method: 'DELETE', body: JSON.stringify(body) };
    const clientRequestId = genClientRequestId();

    if (!getOnlineStatus()) {
      // Deletes are not queued when the caller opts out, so say plainly that it
      // has not happened rather than leaving them unsure.
      if (options.skipQueue) throw new Error('You appear to be offline, so this wasn’t deleted. Try again once you’re back online.');
      const optimistic = await applyOptimisticUpdate(endpoint, 'DELETE', {});
      return queueAndReturn<T>(endpoint, reqOptions, {}, { clientRequestId, optimistic });
    }

    try {
      return await request<T>(endpoint, reqOptions, clientRequestId);
    } catch (err: any) {
      if (isNetworkError(err)) {
        if (options.skipQueue) throw err;
        const optimistic = await applyOptimisticUpdate(endpoint, 'DELETE', {});
        return queueAndReturn<T>(endpoint, reqOptions, {}, { clientRequestId, optimistic });
      }
      throw err;
    }
  },

  async postFormData<T>(endpoint: string, formData: FormData): Promise<T | (T & { offline: true })> {
    const options: RequestInit = {
      method: 'POST',
      body: formData,
      headers: getAuthHeaders(),
    };
    const clientRequestId = genClientRequestId();
    if (!getOnlineStatus()) {
      const obj: any = {};
      formData.forEach((v, k) => { if (!(v instanceof Blob)) obj[k] = v; });
      const optimistic = await applyOptimisticUpdate(endpoint, 'POST', obj);
      return queueAndReturn<T>(endpoint, options, formData, { clientRequestId, optimistic });
    }
    try {
      return await request<T>(endpoint, options, clientRequestId);
    } catch (err: any) {
      if (isNetworkError(err)) {
        const obj: any = {};
        formData.forEach((v, k) => { if (!(v instanceof Blob)) obj[k] = v; });
        const optimistic = await applyOptimisticUpdate(endpoint, 'POST', obj);
        return queueAndReturn<T>(endpoint, options, formData, { clientRequestId, optimistic });
      }
      throw err;
    }
  },

  async putFormData<T>(endpoint: string, formData: FormData): Promise<T | (T & { offline: true })> {
    const options: RequestInit = {
      method: 'PUT',
      body: formData,
      headers: getAuthHeaders(),
    };
    const clientRequestId = genClientRequestId();
    if (!getOnlineStatus()) {
      const obj: any = {};
      formData.forEach((v, k) => { if (!(v instanceof Blob)) obj[k] = v; });
      const optimistic = await applyOptimisticUpdate(endpoint, 'PUT', obj);
      return queueAndReturn<T>(endpoint, options, formData, { clientRequestId, optimistic });
    }
    try {
      return await request<T>(endpoint, options, clientRequestId);
    } catch (err: any) {
      if (isNetworkError(err)) {
        const obj: any = {};
        formData.forEach((v, k) => { if (!(v instanceof Blob)) obj[k] = v; });
        const optimistic = await applyOptimisticUpdate(endpoint, 'PUT', obj);
        return queueAndReturn<T>(endpoint, options, formData, { clientRequestId, optimistic });
      }
      throw err;
    }
  },
};

/**
 * The API every screen uses: `liveApi`, with the writing methods guarded
 * against the same write going out twice at once. See `inFlightMutations`.
 *
 * FormData uploads (`postFormData` / `putFormData`) pass through untouched —
 * two files cannot be compared, so there is nothing to match them on.
 */
export const api = {
  ...liveApi,

  post<T>(
    endpoint: string,
    body?: any,
    options: { useCache?: boolean; store?: string; skipQueue?: boolean } = {},
  ): Promise<T | (T & { offline: true })> {
    return dedupeMutation('POST', endpoint, body, () => liveApi.post<T>(endpoint, body, options));
  },

  put<T>(endpoint: string, body?: any): Promise<T | (T & { offline: true })> {
    return dedupeMutation('PUT', endpoint, body, () => liveApi.put<T>(endpoint, body));
  },

  patch<T>(
    endpoint: string,
    body?: any,
    opts: { skipQueue?: boolean } = {},
  ): Promise<T | (T & { offline: true })> {
    return dedupeMutation('PATCH', endpoint, body, () => liveApi.patch<T>(endpoint, body, opts));
  },

  delete<T>(
    endpoint: string,
    body?: any,
    options: { skipQueue?: boolean } = {},
  ): Promise<T | (T & { offline: true })> {
    return dedupeMutation('DELETE', endpoint, body, () => liveApi.delete<T>(endpoint, body, options));
  },
};

function reconstructOptions(options: any): RequestInit {
  const init: RequestInit = { method: options.method };
  // Rebuild body
  const body = options.body;
  if (body && body._form && Array.isArray(body.entries)) {
    const fd = new FormData();
    for (const e of body.entries) {
      if (e.t === 'blob' && e.v) {
        try {
          const file = new File([e.v], e.n || 'file', { type: e.m || (e.v && e.v.type) || 'application/octet-stream' });
          fd.append(e.k, file);
        } catch {
          // fallback to append blob directly
          fd.append(e.k, e.v, e.n || 'file');
        }
      } else {
        fd.append(e.k, e.v);
      }
    }
    init.body = fd;
    // For FormData we should not set Content-Type manually; refresh auth header
    init.headers = getAuthHeaders();
  } else if (typeof body === 'string') {
    init.body = body;
    init.headers = { 'Content-Type': 'application/json', ...getAuthHeaders(), ...(options.headers || {}) };
  } else if (body != null) {
    init.body = JSON.stringify(body);
    init.headers = { 'Content-Type': 'application/json', ...getAuthHeaders(), ...(options.headers || {}) };
  } else {
    init.headers = { ...getAuthHeaders(), ...(options.headers || {}) };
  }
  return init;
}

export interface SyncResult {
  /** Mutations confirmed by the server and removed from the queue. */
  succeeded: number;
  /** Transient failures that will be retried later (still queued). */
  failed: number;
  /** Permanently rejected (4xx) or retry-exhausted mutations needing attention. */
  deadLettered: number;
  /** Items still queued and awaiting sync after this run. */
  remaining: number;
}

const BACKOFF_BASE_MS = 5_000;
const BACKOFF_MAX_MS = 5 * 60_000;

// Module-level guard: a reconnect event and the startup/timer paths can fire at
// once — without this they would replay the same items twice.
let _syncInFlight = false;

/** A 4xx (except 408 timeout / 429 rate-limit) won't succeed on retry — dead-letter it. */
function isPermanentError(e: any): boolean {
  if (e instanceof HttpError) {
    if (e.status === 408 || e.status === 429) return false;
    return e.status >= 400 && e.status < 500;
  }
  return false;
}

/** The shop on this device now. Counts and replays cover its own changes only. */
const shopHere = (): string | undefined => currentViewer().storeId || undefined;

async function safeActiveCount(): Promise<number> {
  try { return await dbService.getActiveMutationCount(shopHere()); } catch { return 0; }
}

/**
 * Replay queued offline mutations in FIFO order. Idempotency keys make replays
 * safe against duplicates; transient failures back off exponentially while
 * permanent (4xx) failures are dead-lettered so they stop blocking the queue.
 *
 * Only the changes made in the shop that is open now. The server records a
 * write in whichever shop the user is in when it arrives, so a sale made
 * offline in one shop used to land in the books of another if the owner
 * switched before it was sent. The rest wait until their shop is open again.
 */
export async function syncOfflineMutations(): Promise<SyncResult> {
  if (_syncInFlight) {
    return { succeeded: 0, failed: 0, deadLettered: 0, remaining: await safeActiveCount() };
  }
  _syncInFlight = true;
  emitSyncChange(true);
  try {
    // Recover anything left 'syncing' by a previous crash/reload.
    await dbService.requeueStaleSyncing();

    const now = Date.now();
    const shop = shopHere();
    const queued = (await dbService.getQueuedMutations(shop))
      .filter(i => i.status !== 'failed' && (i.nextAttemptAt || 0) <= now)
      .sort((a, b) => a.timestamp - b.timestamp);

    let succeeded = 0;
    let failed = 0;
    let deadLettered = 0;

    for (const item of queued) {
      if (item.id == null) continue;
      if (shopHere() !== shop) break; // switched shops part-way

      try {
        await dbService.markMutationSyncing(item.id);
        const init = reconstructOptions(item.options);
        try {
          await request(item.endpoint, init, item.clientRequestId);
        } catch (e: any) {
          // It got through the first time and only the reply was lost.
          if (!(e instanceof HttpError && e.body?.code === 'ALREADY_RECORDED')) throw e;
        }

        // Replay confirmed — drop the optimistic placeholder so the server's
        // canonical record (fetched afterwards) doesn't appear twice.
        const store = item.options?._optimisticStore;
        const key = item.options?._optimisticKey;
        if (store && key != null) {
          try { await dbService.deleteFromStore(store, key); }
          catch (err) { console.warn('Failed to clean optimistic record:', err); }
        }

        await dbService.deleteQueuedMutation(item.id);
        succeeded++;
      } catch (e: any) {
        if (isPermanentError(e)) {
          console.error(`Sync permanently rejected for ${item.endpoint}:`, e);
          await dbService.deadLetterMutation(item.id, e.message || 'Rejected by server');
          deadLettered++;
          continue; // a bad item must not block the rest of the queue
        }

        // Transient (5xx / 408 / 429 / network): retry with exponential backoff.
        const retries = (item.retries || 0) + 1;
        if (retries >= item.maxRetries) {
          await dbService.deadLetterMutation(item.id, e.message || 'Max retries exceeded');
          deadLettered++;
        } else {
          const delay = Math.min(BACKOFF_BASE_MS * 2 ** (retries - 1), BACKOFF_MAX_MS);
          await dbService.backoffMutation(item.id, retries, Date.now() + delay, e.message || 'Temporary failure');
          failed++;
        }

        // The server is unreachable — stop now; the rest stay pending for the
        // next trigger rather than piling up identical network errors.
        if (isNetworkError(e)) break;
      }
    }

    if (succeeded > 0) {
      try { await dbService.updateLastSync(); } catch { /* non-fatal */ }
    }

    return { succeeded, failed, deadLettered, remaining: await safeActiveCount() };
  } finally {
    _syncInFlight = false;
    emitSyncChange(false);
  }
}

/** Number of mutations still queued for sync (excludes dead-lettered items). */
export async function getPendingMutationCount(): Promise<number> {
  return safeActiveCount();
}

/** Number of mutations that permanently failed and need user attention. */
export async function getDeadLetterCount(): Promise<number> {
  try { return await dbService.getDeadLetterCount(shopHere()); } catch { return 0; }
}

/** What this device still holds for the open shop, oldest first. */
export async function getUnsentChanges(): Promise<{ failed: SyncQueueItem[]; waiting: SyncQueueItem[] }> {
  const all = (await dbService.getQueuedMutations(shopHere())).sort((a, b) => a.timestamp - b.timestamp);
  return { failed: all.filter(i => i.status === 'failed'), waiting: all.filter(i => i.status !== 'failed') };
}

/**
 * Put failed changes (all of them, or one) back in the queue for the next sync.
 * Each keeps its key, so one that did reach the server is not written twice.
 */
export async function retryFailedMutations(id?: number): Promise<number> {
  const count = await dbService.retryDeadLetters(shopHere(), id);
  emitSyncChange();
  return count;
}

/** Give up on a failed change for good. Only ever one the server has refused. */
export async function removeFailedMutation(id: number): Promise<void> {
  const item = (await getUnsentChanges()).failed.find(i => i.id === id);
  if (!item) return;
  // A new record shown early was only ever a placeholder for this request.
  const { _optimisticStore: store, _optimisticKey: key, method } = item.options ?? {};
  if (method === 'POST' && store && key != null) await dbService.deleteFromStore(store, key).catch(() => undefined);
  await dbService.deleteQueuedMutation(id);
  emitSyncChange();
}
