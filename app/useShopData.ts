import { useMenuLogOut } from '../contexts/AppSwitcherContext';
import { useToast } from '@/contexts/ToastContext';
import { useState, useMemo, useEffect, useCallback } from 'react';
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
import { getCurrentUser, verifySession, logout } from '@/services/authService';
import { useLogoutModal } from '@/contexts/LogoutModalContext';
import { useConfirm } from '@/components/ui/useConfirm';
import { getOnlineStatus, api, getPendingMutationCount, syncOfflineMutations } from '@/services/api';
import { logEvent } from '@/src/utils/analytics';
import { useNavigate, useLocation } from 'react-router-dom';
import { rememberBusinessMode } from '@/utils/hospitality';
import { dbService } from '@/services/dbService';
import { STORE_LOGO_UPDATED_EVENT } from '@/utils/storeEvents';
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

    const [isLoading, setIsLoading] = useState(true);

    const [error, setError] = useState<string | null>(null);

    const [currentUser, setCurrentUser] = useState<User | null>(() => getCurrentUser());

    const [isAuthLoading, setIsAuthLoading] = useState(true);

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

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            // Using api.get which now handles automatic IndexedDB fallback and caching
            const results = await Promise.allSettled([
                api.get<Product[]>('/products'),
                api.get<Category[]>('/categories'),
                api.get<Customer[]>('/customers'),
                api.get<Supplier[]>('/suppliers'),
                api.get<Sale[]>('/sales'),
                api.get<PurchaseOrder[]>('/purchase-orders'),
                api.get<Account[]>('/accounting/accounts'),
                api.get<JournalEntry[]>('/accounting/journal-entries'),
                api.get<SupplierInvoice[]>('/accounting/supplier-invoices'),
                api.get<User[]>('/users'),
                api.get<StoreSettings>('/settings'),
                api.get<Return[]>('/returns'),
                api.get<AuditLog[]>('/audit'),
                api.get<StockTakeSession | null>('/stock-takes/active'),
                api.get<Expense[]>('/expenses'),
                api.get<RecurringExpense[]>('/recurring-expenses'),
                currentUser?.currentStoreId ? api.get<any[]>('/audit') : Promise.resolve([] as any[]) // Placeholder for aligned indexing if needed
            ]);

            const mapResult = <T,>(res: PromiseSettledResult<T>, fallback: T): T =>
                res.status === 'fulfilled' ? res.value : fallback;

            setProducts(mapResult(results[0], [] as Product[]));
            setCategories(mapResult(results[1], [] as Category[]));
            setCustomers(mapResult(results[2], [] as Customer[]));
            setSuppliers(mapResult(results[3], [] as Supplier[]));
            setSales(mapResult(results[4], [] as Sale[]));
            setPurchaseOrders(mapResult(results[5], [] as PurchaseOrder[]));
            setAccounts(mapResult(results[6], [] as Account[]));
            setJournalEntries(mapResult(results[7], [] as JournalEntry[]));
            setSupplierInvoices(mapResult(results[8], [] as SupplierInvoice[]));
            setUsers(mapResult(results[9], [] as User[]));
            const loadedSettings = mapResult(results[10], null as any);
            setStoreSettings(loadedSettings);
            // Remember whether this is a restaurant till, for the components
            // mounted above this fetch (the app switcher) that have no settings
            // to read. See utils/hospitality.ts.
            rememberBusinessMode(loadedSettings, currentUser?.currentStoreId);
            setReturns(mapResult(results[11], [] as Return[]));
            setAuditLogs(mapResult(results[12], [] as AuditLog[]));
            setStockTakeSession(mapResult(results[13], null as any));
            setExpenses(mapResult(results[14], { items: [] as Expense[] } as any).items || []);
            setRecurringExpenses(mapResult(results[15], [] as RecurringExpense[]));

            if (dbService && typeof dbService.updateLastSync === 'function') {
                await dbService.updateLastSync();
            }
            if (dbService && typeof dbService.getLastSync === 'function') {
                const ts = await dbService.getLastSync();
                setLastSync(ts);
            }

        } catch (err: any) {
            console.error("Critical fetch error:", err);
            setError(err.message || 'Failed to load data');
        } finally {
            setIsLoading(false);
        }
    }, [currentUser?.currentStoreId]);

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

    useEffect(() => {
        const checkSession = async () => {
            // Preload stores for superadmin convenience
            try {
                const u = getCurrentUser();
                if (u?.role === 'superadmin') {
                    const resp = await api.get<{ stores: { id: string; name: string }[] }>("/superadmin/stores");
                    setSystemStores(resp.stores || []);
                }
            } catch { }
            const localUser = getCurrentUser();
            if (localUser && localUser.token) {
                try {
                    const verifiedUser = await verifySession();
                    const authedUser = { ...verifiedUser, token: localUser.token } as User;
                    setCurrentUser(authedUser);
                    try { localStorage.setItem('salePilotUser', JSON.stringify(authedUser)); } catch { }
                    // Check if current path is already valid before redirecting to 'desired'
                    const currentPath = location.pathname.substring(1);
                    if (!currentPath || !hasAccess(currentPath, authedUser.role)) {
                        const key = getLastPageKey(authedUser.id);
                        const saved = localStorage.getItem(key) || localStorage.getItem(getLastPageKey());
                        const fallback = DEFAULT_PAGES[authedUser.role];
                        let desired = fallback;
                        if (authedUser.role === 'superadmin') {
                            const savedMode = localStorage.getItem(getSuperModeKey(authedUser.id));
                            const mode = (savedMode === 'store' || savedMode === 'superadmin') ? savedMode : 'superadmin';
                            setSuperMode(mode as any);
                            desired = mode === 'superadmin' ? 'superadmin' : (saved && hasAccess(saved, 'admin') ? saved : DEFAULT_PAGES['admin']);
                        } else {
                            desired = (saved && hasAccess(saved, authedUser.role) ? saved : fallback);
                        }
                        navigate(`/${desired}`, { replace: true });
                    }
                } catch (error) {
                    console.log("Session verification failed, running in offline mode.");
                    setCurrentUser(localUser as User); // Assume user is valid offline
                    // Check if current path is already valid before redirecting
                    const currentPath = location.pathname.substring(1);
                    if (!currentPath || !hasAccess(currentPath, localUser.role)) {
                        const key = getLastPageKey(localUser.id);
                        const saved = localStorage.getItem(key) || localStorage.getItem(getLastPageKey());
                        const fallback = DEFAULT_PAGES[localUser.role];
                        let desired = fallback;
                        if (localUser.role === 'superadmin') {
                            const savedMode = localStorage.getItem(getSuperModeKey(localUser.id));
                            const mode = (savedMode === 'store' || savedMode === 'superadmin') ? savedMode : 'superadmin';
                            setSuperMode(mode as any);
                            desired = mode === 'superadmin' ? 'superadmin' : (saved && hasAccess(saved, 'admin') ? saved : DEFAULT_PAGES['admin']);
                        } else {
                            desired = (saved && hasAccess(saved, localUser.role) ? saved : fallback);
                        }
                        navigate(`/${desired}`, { replace: true });
                    }
                }
            }
            setIsAuthLoading(false);
        };
        checkSession();
    }, []);

    useEffect(() => {
        if (currentUser?.currentStoreId) {
            fetchData();
        } else {
            setIsLoading(false);
        }
    }, [currentUser?.currentStoreId, fetchData]);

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

    return {
        showToast, products, setProducts, stockProducts, purchasableProducts, countedProducts, menuProducts,
        categories, setCategories, customers, setCustomers, suppliers, sales, setSales, purchaseOrders,
        supplierInvoices, stockTakeSession, setStockTakeSession, users, setUsers, accounts, journalEntries,
        auditLogs, storeSettings, setStoreSettings, expenses, recurringExpenses, isLoading, error,
        currentUser, setCurrentUser, isAuthLoading, showOtpModal, setShowOtpModal, confirm, installPrompt,
        posDrawerOpen, setPosDrawerOpen, superMode, setSuperMode, systemStores, setPendingSyncCount,
        handleInstall, navigate, location, fetchData, handleLogin, finishRegistration, handleLogout,
    };
};

export type ShopData = ReturnType<typeof useShopData>;
