/**
 * The shop's lists as last seen on this device.
 *
 * They open the app before the network answers and carry it when there is no
 * network, so who may see them matters as much here as it does on the server:
 *
 *  - every row belongs to one shop, and only that shop's rows are read back;
 *  - every list remembers which user it was fetched for. Somebody else signing
 *    in on the same till never sees the previous person's copy;
 *  - a list the server refuses (401/403) is erased, not shown from the copy;
 *  - signing out erases everything except changes still waiting to be sent.
 */
import { dbService } from './dbService';
import { viewer } from './viewer';

const OWNERS_KEY = 'salePilot.savedFor';
const VERSIONS_KEY = 'salePilot.savedVersions';

/** Every list kept on the device, apart from the settings (one object per shop). */
export const SAVED_LISTS = [
    'products', 'categories', 'customers', 'suppliers', 'sales', 'returns', 'purchaseOrders',
    'supplierInvoices', 'users', 'accounts', 'journalEntries', 'auditLogs',
];

const owners = (): Record<string, string> => {
    try { return JSON.parse(localStorage.getItem(OWNERS_KEY) || '{}') || {}; } catch { return {}; }
};

const setOwner = (list: string, storeId: string, owner: string | null): void => {
    try {
        const all = owners();
        const key = `${list}@${storeId}`;
        if (all[key] === (owner ?? undefined)) return;
        if (owner) all[key] = owner; else delete all[key];
        localStorage.setItem(OWNERS_KEY, JSON.stringify(all));
    } catch { /* storage off: the copy simply is not used at start-up */ }
};

/**
 * Which version of each list the saved copy is, as the server names them
 * (GET /sync/versions). While the server still gives the same name, the copy is
 * the list, and there is nothing to download.
 */
const versions = (): Record<string, { v: string; owner: string }> => {
    try { return JSON.parse(localStorage.getItem(VERSIONS_KEY) || '{}') || {}; } catch { return {}; }
};

const setVersion = (list: string, storeId: string, owner: string, v: string): void => {
    try {
        localStorage.setItem(VERSIONS_KEY, JSON.stringify({ ...versions(), [`${list}@${storeId}`]: { v, owner } }));
    } catch { /* storage off: the list is downloaded again next time */ }
};

/** The version of this user's saved copy, or undefined if it cannot be vouched for. */
export const savedVersion = (list: string): string | undefined => {
    const storeId = mayRead(list, true);
    const found = storeId ? versions()[`${list}@${storeId}`] : undefined;
    return found && found.owner === viewer().id ? found.v : undefined;
};

let localEdits = 0;
/** Goes up each time something is changed on this device ahead of the server. */
export const localEditCount = (): number => localEdits;

/**
 * A change was made here that the server has not seen, so no copy is exactly
 * what the server has. If it is later refused, the server's version will not
 * have moved, and only a fresh download puts the real figures back.
 */
export const forgetVersions = (): void => {
    localEdits++;
    try { localStorage.removeItem(VERSIONS_KEY); } catch { /* storage off */ }
};

/**
 * `startup` is the strict reading, for showing a copy before the server has
 * been asked: the copy must be known to be this user's. Without it, a copy from
 * before owners were recorded still serves as the offline fallback.
 */
const mayRead = (list: string, startup: boolean): string | null => {
    const { storeId, id } = viewer();
    if (!storeId) return null;
    const owner = owners()[`${list}@${storeId}`];
    if (owner ? owner !== id : startup) return null;
    return storeId;
};

/** This shop's saved rows, or undefined when there is nothing this user may see. */
export const readSavedList = async <T = any>(list: string, startup = false): Promise<T[] | undefined> => {
    const storeId = mayRead(list, startup);
    if (!storeId) return undefined;
    const rows = (await dbService.getAll<any>(list)) || [];
    const mine = rows.filter(r => r.storeId === storeId && !r._deleted);
    // An empty list that was really fetched is an answer; otherwise it is a gap.
    return mine.length > 0 || owners()[`${list}@${storeId}`] ? mine : undefined;
};

export const readSavedSettings = async <T = any>(startup = false): Promise<T | undefined> => {
    const storeId = mayRead('settings', startup);
    return storeId ? dbService.get<T>('settings', storeId) : undefined;
};

/**
 * Keep what the server just sent. `whole` says it is the complete list, so rows
 * the server no longer has are dropped — otherwise a deleted product would come
 * back every time the app opened from its saved copy.
 */
export const saveList = async (list: string, rows: any[], whole: boolean, askedFor = viewer(), version?: string): Promise<void> => {
    const { storeId, id } = askedFor;
    // Somebody signed out, or switched shop, while the answer was on its way.
    const now = viewer();
    if (!storeId || now.storeId !== storeId || now.id !== id) return;
    const edits = localEdits;
    const tagged = rows.map(r => ({ ...r, storeId }));
    if (whole) {
        await dbService.replaceForStore(list, storeId, tagged);
        setOwner(list, storeId, id);
        // After the rows, never before: a version must not vouch for older ones.
        if (version && edits === localEdits) setVersion(list, storeId, id, version);
    } else {
        await dbService.bulkPut(list, tagged);
    }
};

export const saveSettings = async (settings: any, askedFor = viewer(), version?: string): Promise<void> => {
    const { storeId, id } = askedFor;
    const now = viewer();
    if (!storeId || now.storeId !== storeId || now.id !== id) return;
    const edits = localEdits;
    await dbService.put('settings', settings, storeId);
    setOwner('settings', storeId, id);
    if (version && edits === localEdits) setVersion('settings', storeId, id, version);
};

/** Who is asking, taken before the request so the answer is filed under them. */
export const currentViewer = viewer;

/** The server said no: the copy on this device goes too. */
export const forgetSavedList = async (list: string): Promise<void> => {
    const { storeId } = viewer();
    if (!storeId) return;
    setOwner(list, storeId, null);
    if (list === 'settings') await dbService.deleteFromStore('settings', storeId);
    else await dbService.replaceForStore(list, storeId, []);
};

/** Sign-out. Sales and changes not yet sent to the server are kept. */
export const forgetAllSaved = async (): Promise<void> => {
    try { localStorage.removeItem(OWNERS_KEY); } catch { /* nothing to forget */ }
    forgetVersions();
    await Promise.all([dbService.clearStore('settings'), ...SAVED_LISTS.map(l => dbService.clearSaved(l))]);
};
