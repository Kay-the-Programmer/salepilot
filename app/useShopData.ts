import { useMenuLogOut } from '../contexts/AppSwitcherContext';
import { useToast } from '@/contexts/ToastContext';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
    Product,
    Category,
    Customer,
    Supplier,
    Sale,
    Return,
    PurchaseOrder,
    SupplierInvoice,
    StockTakeSession,
    User,
    Account,
    JournalEntry,
    AuditLog,
    StoreSettings,
    Expense,
    RecurringExpense,
} from '@/types';
import { kindOf, isPurchasable, isCounted, sellsAtTill } from '@/utils/itemKind';
import { getCurrentUser, refreshSession, logout, SESSION_UPDATED_EVENT } from '@/services/authService';
import { shopLock } from '@/utils/shopAccess';
import { useLogoutModal } from '@/contexts/LogoutModalContext';
import { useConfirm } from '@/components/ui/useConfirm';
import { getOnlineStatus, api, getPendingMutationCount, syncOfflineMutations, shopWriteCount, SESSION_EXPIRED_EVENT } from '@/services/api';
import { readSavedList, readSavedSettings } from '@/services/savedLists';
import { logEvent } from '@/src/utils/analytics';
import { useNavigate, useLocation } from 'react-router-dom';
import { rememberBusinessMode } from '@/utils/hospitality';
import { dbService } from '@/services/dbService';
import { STORE_LOGO_UPDATED_EVENT, PAST_COSTS_FIXED_EVENT } from '@/utils/storeEvents';
import { getLastPageKey, getSuperModeKey, PERMISSIONS, DEFAULT_PAGES } from '@/app/access';

// Standalone app shells launched from the app switcher. Each opens in its own
// focused frame and is gated by an underlying sidebar entitlement page key — keep
// this in sync with standaloneApps' STANDALONE_APPS so deep-links/refreshes resolve.
const STANDALONE_APP_REQUIRES: Record<string, string> = {
    pos: 'pos',
    assistant: 'quick-view',
    dash: 'reports',
    crm: 'customers',
    menu: 'menu',
    lodge: 'lodge',
    inv: 'inventory',
    team: 'users',
    procure: 'suppliers',
    audit: 'audit-trail',
    notify: 'notifications',
    account: 'profile',
    books: 'accounting',
    expenses: 'expenses',
    quotes: 'sales-docs',
    po: 'purchase-orders',
    config: 'settings',
    zra: 'settings',
    superadmin: 'superadmin',
};

type ListKey =
    | 'settings' | 'products' | 'categories' | 'customers' | 'suppliers' | 'sales' | 'purchaseOrders'
    | 'accounts' | 'journalEntries' | 'supplierInvoices' | 'users' | 'returns' | 'auditLogs'
    | 'stockTake' | 'expenses' | 'recurringExpenses';

/**
 * What each app has to have before it may draw. A list missing here shows as
 * empty until it arrives, so anything a screen adds up (balances, totals) must
 * be listed: a till can open without the ledger, the books cannot.
 */
const APP_NEEDS: Record<string, ListKey[]> = {
    pos: ['settings', 'products', 'categories', 'customers'],
    quotes: ['settings', 'products', 'customers'],
    expenses: ['settings', 'users'],
    dash: ['settings', 'sales', 'products', 'customers'],
    crm: ['settings', 'customers', 'sales'],
    menu: ['settings', 'products', 'categories'],
    procure: ['settings', 'products', 'categories', 'suppliers', 'purchaseOrders', 'supplierInvoices'],
    inv: ['settings', 'products', 'categories', 'suppliers', 'sales', 'accounts', 'purchaseOrders'],
    team: ['settings', 'users', 'auditLogs'],
    books: [
        'settings', 'accounts', 'journalEntries', 'sales', 'customers', 'suppliers', 'supplierInvoices',
        'purchaseOrders', 'expenses', 'recurringExpenses', 'users',
    ],
};

const needsOf = (pathname: string): ListKey[] => {
    // The count in progress is only ever asked for live, and only this page shows it.
    if (pathname.startsWith('/inv/stock-takes')) return [...APP_NEEDS.inv, 'stockTake'];
    return APP_NEEDS[pathname.split('/')[1]] || ['settings'];
};

/** The other lists wait this long at most for the ones on screen. */
const HEAD_START_MS = 4000;

/**
 * Everything the signed-in shop's screens read: who is signed in, the shop's
 * lists and settings, and the loading, syncing and signing in that fills them.
 */
export const useShopData = () => {
    const { showToast } = useToast();

    const [products, setProducts] = useState<Product[]>([]);

    /**
     * The catalogue without the room nights.
     *
     * A room is sold through a product so that a stay can be rung up and
     * posted to the books, but it is not stock: it has no shelf, nothing to
     * count, no reorder point, and no supplier to buy it from. Everything that
     * counts, values, reorders or menus the catalogue takes THIS list, so an
     * owner never meets "Standard Room" in a stock take or a purchase order.
     * The till, quotes and the books still see the whole catalogue, because a
     * stay does have to be sold and reported.
     */
    const stockProducts = useMemo(() => products.filter(p => kindOf(p) !== 'room'), [products]);

    /**
     * Narrower lists, by what each screen may do with an item (utils/itemKind):
     * a purchase order buys only what is counted (stock and ingredients); a
     * stock take counts only those same items; the Menu offers only what a
     * table can order (stock and made to order — never an ingredient).
     */
    const purchasableProducts = useMemo(() => products.filter(isPurchasable), [products]);

    const countedProducts = useMemo(() => products.filter(isCounted), [products]);

    const menuProducts = useMemo(() => products.filter(sellsAtTill), [products]);

    const [categories, setCategories] = useState<Category[]>([]);

    const [customers, setCustomers] = useState<Customer[]>([]);

    const [suppliers, setSuppliers] = useState<Supplier[]>([]);

    const [sales, setSales] = useState<Sale[]>([]);

    // Returns render inside the POS Sales History & Refunds view (fetched there);
    // this cache only backs offline warm-up.
    const [, setReturns] = useState<Return[]>([]);

    const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);

    const [supplierInvoices, setSupplierInvoices] = useState<SupplierInvoice[]>([]);

    const [stockTakeSession, setStockTakeSession] = useState<StockTakeSession | null>(null);

    const [users, setUsers] = useState<User[]>([]);

    const [accounts, setAccounts] = useState<Account[]>([]);

    const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);

    const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

    const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);

    const [expenses, setExpenses] = useState<Expense[]>([]);

    const [recurringExpenses, setRecurringExpenses] = useState<RecurringExpense[]>([]);

    const [currentUser, setCurrentUser] = useState<User | null>(() => getCurrentUser());

    // Somebody already signed in on this device starts from their saved session;
    // the server confirms it behind the screen (see checkSession).
    const [isAuthLoading, setIsAuthLoading] = useState(() => !getCurrentUser());

    const [showOtpModal, setShowOtpModal] = useState(false);

    // Logout confirmation is mounted by LogoutModalProvider (a parent of every
    // Dashboard branch) so it shows from the standalone app shells too.
    const { requestLogout } = useLogoutModal();

    // Deletes handled at this level (expenses, recurring expenses, accounts)
    // ask here. `confirmDialog` rides along in `accountOverlays`, which every
    // branch already renders, so the prompt reaches whichever app is open.
    const { confirm } = useConfirm();

    const [installPrompt, setInstallPrompt] = useState<any | null>(null);

 // PWA install prompt event
    // Standalone POS shell (/pos) mobile drawer
    const [posDrawerOpen, setPosDrawerOpen] = useState(false);

    // Superadmin mode and store selection
    const [superMode, setSuperMode] = useState<'superadmin' | 'store'>(() => {
        try {
            const u = getCurrentUser();
            const saved = localStorage.getItem(getSuperModeKey(u?.id));
            return (saved === 'store' || saved === 'superadmin') ? (saved as any) : 'superadmin';
        } catch { return 'superadmin'; }
    });

    const [systemStores, setSystemStores] = useState<{ id: string; name: string }[]>([]);

    // --- Offline State ---
    // (Only the setters are consumed since the legacy sidebar — which displayed
    //  online/sync status — was retired; the sync engine still drives them.)
    const [, setIsOnline] = useState(getOnlineStatus());

    const [, setIsSyncing] = useState(false);

    const [, setLastSync] = useState<number | null>(null);

    // Number of offline changes still queued for sync (drives the retry timer).
    const [pendingSyncCount, setPendingSyncCount] = useState(0);

    // Priority notifications are now handled within NotificationContext or dedicated components

    // All feedback goes through the single global toast engine (ToastProvider in
    // App.tsx). Dashboard used to render its own one-shot snackbar here, but that
    // renderer only existed in the main-shell branch — every standalone app
    // (POS, CRM, Procure, …) called showSnackbar into the void.
    //
    // `showSnackbar` used to be defined here as a one-line alias for
    // `showToast` and then handed down through twenty-five files as a prop.
    // Two names for one function is one too many: half the app reached for the
    // prop and the other half for the hook, and a component that wanted a
    // toast had to check which half it was in. Everything calls `useToast`
    // now, including this file.

    useEffect(() => {
        const handler = (e: Event) => {
            e.preventDefault();
            console.log("Install prompt captured");
            setInstallPrompt(e);
        };
        const onInstalled = () => {
            setInstallPrompt(null);
            try { console.log('App installed'); } catch { }
        };
        window.addEventListener('beforeinstallprompt', handler as any);
        window.addEventListener('appinstalled', onInstalled);

        return () => {
            window.removeEventListener('beforeinstallprompt', handler as any);
            window.removeEventListener('appinstalled', onInstalled);
        };
    }, []);

    const handleInstall = () => {
        if (!installPrompt) return;
        installPrompt.prompt();
        installPrompt.userChoice.then((choiceResult: { outcome: string }) => {
            if (choiceResult.outcome === 'accepted') {
                logEvent('System', 'Install PWA');
                showToast('SalePilot has been installed!', 'success');
            }
            setInstallPrompt(null);
        });
    };

    const navigate = useNavigate();

    const location = useLocation();

    const hasAccess = (page: string, role: User['role']) => {
        const seg = page.split('/')[0];
        // The platform owner can always open the Super Admin app, whichever
        // mode they're in — the mode flag only gates the store-scoped pages.
        if (role === 'superadmin' && seg === 'superadmin') return true;
        // When superadmin is in super mode, only allow strictly superadmin routes (Superadmin page)
        if (role === 'superadmin' && superMode === 'superadmin') {
            return ['superadmin', 'whatsapp', 'profile'].includes(seg);
        }
        const effectiveRole: User['role'] = (role === 'superadmin' && superMode === 'store') ? 'admin' : role;
        // Standalone app shells (their own focused frames) map to an underlying
        // entitlement page key, so deep-linking / refreshing them doesn't bounce.
        const required = STANDALONE_APP_REQUIRES[seg];
        if (required) return PERMISSIONS[effectiveRole].includes(required);
        return PERMISSIONS[effectiveRole].includes(page);
    };

    const storeId = currentUser?.currentStoreId;

    /** Where each list comes from, and where it goes. */
    const lists = useMemo((): Record<ListKey, { endpoint: string; saved?: string; set: (value: any) => void }> => {
        const rows = (set: (v: any[]) => void) => (v: any) => set(Array.isArray(v) ? v : []);
        return {
            settings: {
                endpoint: '/settings',
                set: (v) => {
                    setStoreSettings(v || null);
                    // Remember whether this is a restaurant till, for the components
                    // mounted above this fetch (the app switcher) that have no settings
                    // to read. See utils/hospitality.ts.
                    if (v) rememberBusinessMode(v, storeId);
                },
            },
            products: { endpoint: '/products', saved: 'products', set: rows(setProducts) },
            categories: { endpoint: '/categories', saved: 'categories', set: rows(setCategories) },
            customers: { endpoint: '/customers', saved: 'customers', set: rows(setCustomers) },
            suppliers: { endpoint: '/suppliers', saved: 'suppliers', set: rows(setSuppliers) },
            sales: { endpoint: '/sales', saved: 'sales', set: rows(setSales) },
            purchaseOrders: { endpoint: '/purchase-orders', saved: 'purchaseOrders', set: rows(setPurchaseOrders) },
            accounts: { endpoint: '/accounting/accounts', saved: 'accounts', set: rows(setAccounts) },
            journalEntries: { endpoint: '/accounting/journal-entries', saved: 'journalEntries', set: rows(setJournalEntries) },
            supplierInvoices: { endpoint: '/accounting/supplier-invoices', saved: 'supplierInvoices', set: rows(setSupplierInvoices) },
            users: { endpoint: '/users', saved: 'users', set: rows(setUsers) },
            returns: { endpoint: '/returns', saved: 'returns', set: rows(setReturns) },
            auditLogs: { endpoint: '/audit', saved: 'auditLogs', set: rows(setAuditLogs) },
            stockTake: { endpoint: '/stock-takes/active', set: (v) => setStockTakeSession(v || null) },
            expenses: { endpoint: '/expenses', set: (v) => setExpenses(v?.items || []) },
            recurringExpenses: { endpoint: '/recurring-expenses', set: rows(setRecurringExpenses) },
        };
    }, [storeId]);

    /** The shop on screen, and which of its lists have something to show. */
    const [ready, setReady] = useState<{ storeId?: string; keys: ReadonlySet<ListKey> }>({ keys: new Set() });

    const markReady = useCallback((keys: ListKey[]) => setReady(prev =>
        prev.storeId === storeId && keys.every(k => prev.keys.has(k))
            ? prev
            : { storeId, keys: new Set([...(prev.storeId === storeId ? prev.keys : []), ...keys]) }), [storeId]);

    // Only until this screen has its lists once, saved or fetched. A refresh
    // after a sale must not take the till away from the cashier again.
    const isLoading = !!storeId && !(ready.storeId === storeId && needsOf(location.pathname).every(k => ready.keys.has(k)));

    // The shop these lists are for, and the newest refresh of it. An answer that
    // belongs to another shop, or to an older refresh, is dropped.
    const openStore = useRef<string | undefined>(undefined);
    const latestRun = useRef(0);
    const answered = useRef<Set<ListKey>>(new Set());

    const fetchData = useCallback(async () => {
        if (!storeId) return;
        const run = ++latestRun.current;
        const isCurrent = () => latestRun.current === run && openStore.current === storeId;

        const load = async (key: ListKey) => {
            const { endpoint, set } = lists[key];
            try {
                let value: any;
                // Saved while the list was on its way: the answer predates it, and
                // showing it would put the old price or stock back. Ask again.
                for (let attempt = 0; attempt < 3; attempt++) {
                    const writes = shopWriteCount();
                    value = await api.get<any>(endpoint);
                    if (!isCurrent()) return;
                    if (writes === shopWriteCount()) break;
                }
                answered.current.add(key);
                set(value);
            } catch (err: any) {
                if (!isCurrent()) return;
                // Refused: what was showing is no longer theirs to see. Any other
                // failure leaves what is on the screen alone.
                if (err?.status === 401 || err?.status === 403) {
                    answered.current.add(key);
                    set(null);
                }
            }
            markReady([key]);
        };

        // What is on the screen first; the rest must not compete with it for a
        // slow connection.
        const first = needsOf(window.location.pathname);
        const rest = (Object.keys(lists) as ListKey[]).filter(k => !first.includes(k));
        const firstDone = Promise.all(first.map(load));
        await Promise.race([firstDone, new Promise(r => setTimeout(r, HEAD_START_MS))]);
        if (!isCurrent()) return;
        await Promise.all([firstDone, ...rest.map(load)]);
        if (!isCurrent()) return;

        try {
            await dbService.updateLastSync();
            setLastSync(await dbService.getLastSync());
        } catch { /* only a timestamp */ }
    }, [storeId, lists, markReady]);

    /** Show what this device saved last time, until the server's answer replaces it. */
    const showSaved = useCallback(async () => {
        const show = async (keys: ListKey[]) => {
            const found = await Promise.all(keys.map(async key => {
                try {
                    const { saved } = lists[key];
                    const value = key === 'settings' ? await readSavedSettings(true)
                        : saved ? await readSavedList(saved, true) : undefined;
                    return { key, value };
                } catch {
                    return { key, value: undefined };
                }
            }));
            if (openStore.current !== storeId) return;
            const usable = found.filter(f => f.value !== undefined && !answered.current.has(f.key));
            usable.forEach(f => lists[f.key].set(f.value));
            if (usable.length) markReady(usable.map(f => f.key));
        };
        const first = needsOf(window.location.pathname);
        await show(first);
        await show((Object.keys(lists) as ListKey[]).filter(k => !first.includes(k)));
    }, [storeId, lists, markReady]);

    // Replay the offline queue. `silent` suppresses the "Syncing…" toast for
    // automatic background runs (startup, retry timer) so only user-meaningful
    // outcomes surface. Reentrancy is guarded inside syncOfflineMutations.
    const handleSync = useCallback(async (opts?: { silent?: boolean }) => {
        if (!getOnlineStatus()) return;

        const pending = await getPendingMutationCount();
        if (pending === 0) { setPendingSyncCount(0); return; }

        setIsSyncing(true);
        if (!opts?.silent) showToast('Syncing offline changes…', 'sync');

        const { succeeded, failed, deadLettered, remaining } = await syncOfflineMutations();

        setIsSyncing(false);
        setPendingSyncCount(remaining);
        if (succeeded > 0) {
            const ts = Date.now();
            setLastSync(ts);
        }

        if (succeeded > 0 || deadLettered > 0) {
            if (deadLettered > 0) {
                showToast(
                    `Synced ${succeeded} change${succeeded === 1 ? '' : 's'}. ${deadLettered} couldn't be saved and need attention.`,
                    'error'
                );
            } else {
                showToast(`Synced ${succeeded} offline change${succeeded === 1 ? '' : 's'}.`, 'success');
            }
            fetchData(); // Refetch to reconcile with the server's canonical state.
        } else if (failed > 0 && !opts?.silent) {
            showToast(`Still offline — ${remaining} change${remaining === 1 ? '' : 's'} will retry automatically.`, 'info');
        }
    }, [showToast, fetchData]);

    // React to connectivity changes (custom event bridged from online/offline).
    useEffect(() => {
        const handleStatusChange = () => {
            const onlineStatus = getOnlineStatus();
            setIsOnline(onlineStatus);
            if (onlineStatus) {
                handleSync();
            }
        };
        window.addEventListener('onlineStatusChange', handleStatusChange);
        return () => window.removeEventListener('onlineStatusChange', handleStatusChange);
    }, [handleSync]);

    // On startup, flush anything left queued from a previous session and seed the badge.
    useEffect(() => {
        getPendingMutationCount()
            .then(count => {
                setPendingSyncCount(count);
                if (count > 0 && getOnlineStatus()) handleSync({ silent: true });
            })
            .catch(() => { /* ignore */ });
    }, [handleSync]);

    // The service worker pings us (via Background Sync) when connectivity returns
    // even if the tab was backgrounded — flush the queue when it does.
    useEffect(() => {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
        const onMessage = (event: MessageEvent) => {
            if (event.data?.type === 'flush-sync' && getOnlineStatus()) {
                handleSync({ silent: true });
            }
        };
        navigator.serviceWorker.addEventListener('message', onMessage);
        return () => navigator.serviceWorker.removeEventListener('message', onMessage);
    }, [handleSync]);

    // Fallback retry loop: while changes remain queued and we're online, keep
    // retrying on an interval (covers backoff windows and platforms without
    // Background Sync). Stops as soon as the queue drains.
    useEffect(() => {
        if (pendingSyncCount <= 0) return;
        const id = setInterval(() => {
            if (getOnlineStatus()) handleSync({ silent: true });
        }, 30_000);
        return () => clearInterval(id);
    }, [pendingSyncCount, handleSync]);

    useEffect(() => {
        const initSyncStatus = async () => {
            try {
                if (dbService && typeof dbService.getLastSync === 'function') {
                    const ts = await dbService.getLastSync();
                    setLastSync(ts);
                }
            } catch (err) {
                console.error("Failed to load last sync timestamp:", err);
            }
        };
        initSyncStatus();
    }, []);

    // Notification Polling logic removed as it is now handled in NotificationContext.tsx

    /** Close the shop on screen: nothing of it may show under another shop or user. */
    const closeShop = useCallback(() => {
        openStore.current = undefined;
        latestRun.current++;
        answered.current = new Set();
        setReady({ keys: new Set() });
        Object.values(lists).forEach(l => l.set(null));
    }, [lists]);

    // The server ended this session (revoked, or the password changed). Dropping
    // the stored user is not enough: the screens hold their own copy.
    useEffect(() => {
        const onExpired = () => { closeShop(); setCurrentUser(null); };
        window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
        return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    }, [closeShop]);

    useEffect(() => {
        const checkSession = async () => {
            const localUser = getCurrentUser();
            // Preload stores for superadmin convenience
            if (localUser?.role === 'superadmin') {
                api.get<{ stores: { id: string; name: string }[] }>("/superadmin/stores")
                    .then(resp => setSystemStores(resp.stores || []))
                    .catch(() => { /* the store picker asks again */ });
            }
            if (localUser && localUser.token) {
                // Where to land is known from the saved session, so go now and let
                // the server confirm it behind the screen.
                landOn(localUser);
                // The session itself is brought up to date by useSessionRefresh, for
                // cookie sign-ins too; here it only decides where to land.
                const fresh = await refreshSession();
                if (fresh) landOn(fresh);
            }
            setIsAuthLoading(false);
        };
        /** Send a user who is nowhere, or somewhere they may not be, to their last page. */
        const landOn = (user: User) => {
            const currentPath = window.location.pathname.substring(1);
            if (currentPath && hasAccess(currentPath, user.role)) return;
            const saved = localStorage.getItem(getLastPageKey(user.id)) || localStorage.getItem(getLastPageKey());
            let desired = saved && hasAccess(saved, user.role) ? saved : DEFAULT_PAGES[user.role];
            if (user.role === 'superadmin') {
                const savedMode = localStorage.getItem(getSuperModeKey(user.id));
                const mode = (savedMode === 'store' || savedMode === 'superadmin') ? savedMode : 'superadmin';
                setSuperMode(mode as any);
                desired = mode === 'superadmin' ? 'superadmin' : (saved && hasAccess(saved, 'admin') ? saved : DEFAULT_PAGES['admin']);
            }
            navigate(`/${desired}`, { replace: true });
        };
        checkSession();
    }, []);

    // The session was brought up to date, or ended, outside these screens.
    useEffect(() => {
        const onUpdated = () => {
            const user = getCurrentUser();
            if (!user) closeShop();
            setCurrentUser(user);
        };
        window.addEventListener(SESSION_UPDATED_EVENT, onUpdated);
        return () => window.removeEventListener(SESSION_UPDATED_EVENT, onUpdated);
    }, [closeShop]);

    // Every list was refused while the shop was shut, so ask again once it opens.
    const locked = !!shopLock(currentUser);
    const wasLocked = useRef(locked);
    useEffect(() => {
        if (wasLocked.current && !locked && storeId) fetchData();
        wasLocked.current = locked;
    }, [locked, storeId, fetchData]);

    useEffect(() => {
        if (!storeId) return;
        // Another shop's figures must not stand in while this one loads.
        if (openStore.current && openStore.current !== storeId) closeShop();
        openStore.current = storeId;
        showSaved();
        fetchData();
    }, [storeId, showSaved, fetchData, closeShop]);

    // Superadmin store mode needs the store list (picker gate + top-bar select);
    // reload it here in case the mount-time preload failed or hasn't run.
    useEffect(() => {
        if (currentUser?.role === 'superadmin' && superMode === 'store' && systemStores.length === 0) {
            api.get<{ stores: { id: string; name: string }[] }>('/superadmin/stores')
                .then(resp => setSystemStores(resp.stores || []))
                .catch(() => { /* picker shows loading text; snackbars stay quiet */ });
        }
    }, [currentUser?.role, superMode, systemStores.length]);

    const handleLogin = (user: User) => {
        // Force superadmin mode to 'superadmin' on login to ensure the correct dashboard is shown
        try {
            if (user.role === 'superadmin') {
                setSuperMode('superadmin');
                localStorage.setItem(getSuperModeKey(user.id), 'superadmin');
            } else {
                // For non-superadmin users, no super mode applies
            }
        } catch { }
        setCurrentUser(user);
        logEvent('Auth', 'Login', user.role);
        // Business accounts without a store go straight to /register (the single
        // store-registration surface) — never to a data page they can't use yet.
        const needsStore = !user.currentStoreId && user.role !== 'superadmin' && user.role !== 'customer' && user.role !== 'supplier';
        const desired = user.role === 'superadmin' ? 'superadmin'
            : needsStore ? 'register'
            : DEFAULT_PAGES[user.role];
        // Persist last page for this user for consistency across reloads
        try {
            const key = getLastPageKey(user.id);
            localStorage.setItem(key, desired);
        } catch (_) { /* ignore storage errors */ }
        navigate(`/${desired}`);
        showToast(`Welcome back, ${user.name}!`, 'success');
    };

    // Completion callback shared by both registration entry points (the
    // unauthenticated "Create Account" flow and the authenticated store-less
    // flow). By this point the account exists, is logged in, and the store is
    // created — so route straight to the role's home. Token is read at call
    // time (the unauthenticated flow only logs in mid-registration).
    const finishRegistration = (user: User) => {
        const token = getCurrentUser()?.token;
        const merged = token ? ({ ...user, token } as User) : user;
        try { localStorage.setItem('salePilotUser', JSON.stringify(merged)); } catch { /* ignore */ }
        setCurrentUser(merged);
        navigate(`/${DEFAULT_PAGES[merged.role] || 'dash'}`);
    };

    const handleConfirmLogout = () => {
        logout();
        closeShop();
        setCurrentUser(null);
        logEvent('Auth', 'Logout');
        showToast('You have been logged out.', 'info');
    };

    const handleLogout = () => {
        requestLogout(handleConfirmLogout);
    };
    useMenuLogOut(handleLogout);

    // The logo is uploaded by its own endpoint, so a `storeSettings` fetched at
    // startup would keep the old value for the rest of the session — and every
    // document printed after the upload came out unbranded. Patch it in place.
    useEffect(() => {
        const onLogo = (e: Event) => {
            const url = (e as CustomEvent<{ logoUrl: string }>).detail?.logoUrl;
            if (!url) return;
            setStoreSettings(prev => (prev ? { ...prev, logoUrl: url } : prev));
        };
        window.addEventListener(STORE_LOGO_UPDATED_EVENT, onLogo);
        return () => window.removeEventListener(STORE_LOGO_UPDATED_EVENT, onLogo);
    }, []);

    // The sales and ledger lists carry the cost each sale was made at.
    useEffect(() => {
        const refetch = () => { fetchData(); };
        window.addEventListener(PAST_COSTS_FIXED_EVENT, refetch);
        return () => window.removeEventListener(PAST_COSTS_FIXED_EVENT, refetch);
    }, [fetchData]);

    return {
        showToast, products, setProducts, stockProducts, purchasableProducts, countedProducts, menuProducts,
        categories, setCategories, customers, setCustomers, suppliers, sales, setSales, purchaseOrders,
        supplierInvoices, stockTakeSession, setStockTakeSession, users, setUsers, accounts, journalEntries,
        auditLogs, storeSettings, setStoreSettings, expenses, recurringExpenses, isLoading, error: null as string | null,
        currentUser, setCurrentUser, isAuthLoading, showOtpModal, setShowOtpModal, confirm, installPrompt,
        posDrawerOpen, setPosDrawerOpen, superMode, setSuperMode, systemStores, setPendingSyncCount,
        handleInstall, navigate, location, fetchData, handleLogin, finishRegistration, handleLogout,
    };
};

export type ShopData = ReturnType<typeof useShopData>;
