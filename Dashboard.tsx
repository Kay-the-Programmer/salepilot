import RouteSkeleton, { AuthSkeleton } from '@/components/ui/Skeleton';
import { Suspense, lazy } from 'react';
import RetiredAccountNotice from '@/components/RetiredAccountNotice';
import { Navigate } from 'react-router-dom';
import { BuildingStorefrontIcon } from '@/components/icons';
import { DEFAULT_PAGES } from '@/app/access';
import { useShop } from '@/app/useShop';
import { AppRoutes } from '@/app/AppRoutes';

const LoginPage = lazy(() => import('@/pages/LoginPage'));

const StoreRegistrationPage = lazy(() => import('@/pages/StoreRegistrationPage'));

/**
 * The app behind the sign-in: who is let in, and what to show while there is no
 * user, no shop or no settings yet. The data lives in app/useShopData, the
 * actions in app/useShopActions, the screens in app/AppRoutes.
 */
export default function Dashboard() {
    const shop = useShop();
    const {
        storeSettings, isLoading, currentUser, isAuthLoading, superMode, systemStores, navigate, location,
        handleLogin, finishRegistration, handleLogout, changeSuperMode, selectStore,
    } = shop;

    if (isAuthLoading) {
        return location.pathname === '/login' ? <AuthSkeleton /> : <RouteSkeleton pathname={location.pathname} />;
    }

    if (!currentUser) {
        // Unauthenticated "Create Account" → the single registration surface
        // (account creation + store setup) at /register. Every other path → login.
        if (location.pathname === '/register') {
            return (
                <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                    <StoreRegistrationPage requireAccount onCompleted={finishRegistration} />
                </Suspense>
            );
        }
        return <LoginPage onLogin={handleLogin} />;
    }

    // Customer and supplier accounts belonged to the online store and the
    // supplier portal, both retired. Their records are kept, but the app has
    // nowhere left to send them, so say so instead of redirecting in a loop.
    if (currentUser && (currentUser.role === 'customer' || currentUser.role === 'supplier')) {
        return <RetiredAccountNotice onSignOut={handleLogout} />;
    }

    // Authenticated but store-less (e.g. first Google sign-in) → the SAME
    // registration surface, store-only (the account already exists). Superadmin
    // and customers are store-agnostic. Any non-/register URL redirects here.
    if (currentUser && !currentUser.currentStoreId && currentUser.role !== 'superadmin' && currentUser.role !== 'customer') {
        if (location.pathname !== '/register') {
            return <Navigate to="/register" replace />;
        }
        return (
            <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                <StoreRegistrationPage onCompleted={finishRegistration} />
            </Suspense>
        );
    }

    // Authenticated users who already have a store have nothing to register —
    // send stray /register or legacy /setup-store visits home.
    if (location.pathname === '/register' || location.pathname === '/setup-store') {
        return <Navigate to="/" replace />;
    }

    // Store settings gating applies for any store-scoped context.
    // The Business Manager (/businesses) is store-AGNOSTIC — it must stay
    // reachable even when the active store's settings can't load (e.g. the
    // store was suspended), so the owner can switch to a healthy business.
    const isStoreAgnosticRoute = location.pathname.split('/')[1] === 'businesses';
    const isStoreScoped = !isStoreAgnosticRoute && ((currentUser.role !== 'superadmin' && currentUser.role !== 'customer') || (currentUser.role === 'superadmin' && superMode === 'store'));
    if (isStoreScoped) {
        // Until this screen has its lists. Saved copies count, so on a device that
        // has been used before this passes almost at once.
        if (isLoading) {
            return <RouteSkeleton pathname={location.pathname} label="Loading store settings" />;
        }

        if (!storeSettings) {
            if (currentUser.role === 'superadmin' && !currentUser.currentStoreId) {
                // Functional store picker — this gate renders before the app shell
                // (no sidebar/top bar exists yet), so it must let the superadmin
                // pick a store or return to the platform itself.
                return (
                    <div className="min-h-screen bg-background flex items-center justify-center p-6">
                        <div className="w-full max-w-md bg-surface border border-brand-border rounded-2xl shadow-sm p-6 space-y-5">
                            <div className="text-center space-y-2">
                                <span className="inline-flex w-14 h-14 rounded-2xl bg-sp-green-soft text-sp-green-dark items-center justify-center">
                                    <BuildingStorefrontIcon className="w-7 h-7" />
                                </span>
                                <h1 className="text-xl font-extrabold tracking-tight text-brand-text">Choose a store to manage</h1>
                                <p className="text-sm text-brand-text-muted">You're in Store mode. Pick which store's dashboard and data to work in.</p>
                            </div>

                            {systemStores.length === 0 ? (
                                <p className="text-sm text-center text-brand-text-muted py-4">Loading stores…</p>
                            ) : (
                                <div className="max-h-72 overflow-y-auto border border-brand-border rounded-xl divide-y divide-brand-border">
                                    {systemStores.map(s => (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={async () => {
                                                await selectStore(s.id);
                                                navigate(`/${DEFAULT_PAGES['admin']}`);
                                            }}
                                            className="w-full px-4 py-3 text-left hover:bg-surface-variant/60 flex items-center justify-between group transition-colors"
                                        >
                                            <span className="font-semibold text-brand-text group-hover:text-sp-green-dark">{s.name}</span>
                                            <span className="material-symbols-rounded text-brand-text-muted group-hover:text-sp-green-dark text-xl">chevron_right</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={() => { changeSuperMode('superadmin'); navigate('/superadmin'); }}
                                className="w-full py-2.5 rounded-xl bg-surface-variant text-brand-text font-semibold hover:bg-brand-border transition-all active:scale-95"
                            >
                                ← Back to Platform
                            </button>
                        </div>
                    </div>
                );
            }
            return <div className="flex h-screen items-center justify-center p-8 text-center text-red-500">Could not load store settings. The application cannot start. Please check your connection or local data.</div>;
        }
    }

    return <AppRoutes shop={{ ...shop, currentUser }} />;
}
