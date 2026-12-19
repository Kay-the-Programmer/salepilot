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

const USER_KEY = 'salePilotUser';
const OWNERS_KEY = 'salePilot.savedFor';

/** Every list kept on the device, apart from the settings (one object per shop). */
export const SAVED_LISTS = [
    'products', 'categories', 'customers', 'suppliers', 'sales', 'returns', 'purchaseOrders',
    'supplierInvoices', 'users', 'accounts', 'journalEntries', 'auditLogs',
];

const viewer = (): { storeId?: string; id: string } => {
    try {
        const u = JSON.parse(localStorage.getItem(USER_KEY) || '{}') || {};
        // The role is part of it: a demoted user must not keep the old view.
        return { storeId: u.currentStoreId, id: `${u.id || ''}|${u.role || ''}` };
    } catch {
        return { id: '' };
    }
};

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
export const saveList = async (list: string, rows: any[], whole: boolean, askedFor = viewer()): Promise<void> => {
    const { storeId, id } = askedFor;
    // Somebody signed out, or switched shop, while the answer was on its way.
    const now = viewer();
    if (!storeId || now.storeId !== storeId || now.id !== id) return;
    const tagged = rows.map(r => ({ ...r, storeId }));
    if (whole) {
        await dbService.replaceForStore(list, storeId, tagged);
        setOwner(list, storeId, id);
    } else {
        await dbService.bulkPut(list, tagged);
    }
};

export const saveSettings = async (settings: any, askedFor = viewer()): Promise<void> => {
    const { storeId, id } = askedFor;
    const now = viewer();
    if (!storeId || now.storeId !== storeId || now.id !== id) return;
    await dbService.put('settings', settings, storeId);
    setOwner('settings', storeId, id);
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
    await Promise.all([dbService.clearStore('settings'), ...SAVED_LISTS.map(l => dbService.clearSaved(l))]);
};
