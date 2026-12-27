import { lazy, Suspense, useEffect } from 'react';
import { ToastProvider } from './contexts/ToastContext';
import { ConfirmProvider } from './components/ui/useConfirm';
import { Routes, Route, Navigate } from 'react-router-dom';
import TitleBar from './components/TitleBar';
import { AppSkeleton, AuthSkeleton, LandingSkeleton, layoutForPath } from './components/ui/Skeleton';
import ErrorBoundary from './components/ErrorBoundary';
import SubscriptionRequiredHost from './components/SubscriptionRequiredHost';
import CookieConsent from './components/CookieConsent';
import { useCookieConsent } from './hooks/useCookieConsent';
import TrialBanner from './components/TrialBanner';
import CommandPalette from './components/CommandPalette';
import SessionExpiredHost from './components/SessionExpiredHost';
import { LogoutModalProvider } from './contexts/LogoutModalContext';
import { AppSwitcherProvider } from './contexts/AppSwitcherContext';

// Lazy load route components
const Dashboard = lazy(() => import('@/Dashboard'));
const SubscriptionPage = lazy(() => import('@/pages/subscription/SubscriptionApp'));
const DownloadsPage = lazy(() => import('@/pages/downloads/DownloadsApp'));
const FeedbackPage = lazy(() => import('@/pages/feedback/FeedbackApp'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const PrivacyPolicyPage = lazy(() => import('@/pages/PrivacyPolicyPage'));
const TermsOfServicePage = lazy(() => import('@/pages/TermsOfServicePage'));
const SupportPublicPage = lazy(() => import('@/pages/SupportPublicPage'));
const LandingPage = lazy(() => import('@/pages/LandingPage'));
// The tour: what SalePilot is, as a timeline that plays itself. Public and
// deliberately outside the app shell — it is shown at a first meeting and
// screen-recorded, so nothing of the application's own chrome belongs in frame.
const AboutPage = lazy(() => import('@/pages/AboutPage'));
// The page behind a table QR code. Public, and deliberately outside the app
// shell: whoever scanned it is a customer at a table, not a user of the system.
const MemberOrderPage = lazy(() => import('@/pages/order/MemberOrderPage'));
// Where another SalePilot app (the Stock Importer) sends people to connect.
const ConnectAppPage = lazy(() => import('@/pages/ConnectAppPage'));

import { ThemeProvider } from './contexts/ThemeContext';

import { useSessionRefresh } from './hooks/useSession';
import usePageTracking from "./src/hooks/usePageTracking";
import { initGA } from "./src/utils/analytics";
import { api } from './services/api';
import { setPageModules, setPlanConfig, PlanConfigEntry } from './utils/entitlements';
import { installNumberInputWheelGuard } from './utils/numberInputWheelGuard';
import { getCurrentUser } from './services/authService';
import { getCsrfHeader } from './services/api';

/**
 * What `/` serves: a stranger gets the landing page, anyone with a session
 * gets their shop.
 *
 * Both checks are synchronous, so there is no flash of the wrong page.
 *
 *  - the stored user is the same source `Dashboard` itself gates on, so the
 *    two can never disagree about who is signed in; and
 *  - `sp_csrf` catches the case that would otherwise be a nasty regression:
 *    a signed-in user whose localStorage was cleared or evicted (which phones
 *    do under storage pressure) still holds the httpOnly session cookie. The
 *    server issues `sp_csrf` only alongside that cookie, never to an
 *    anonymous visitor, so its presence means a session exists and `Dashboard`
 *    should get the chance to revive it rather than showing them marketing
 *    for a product they already pay for.
 */
const hasSession = (): boolean =>
    !!getCurrentUser() || Object.keys(getCsrfHeader()).length > 0;

const RootRoute: React.FC = () => (hasSession() ? <Dashboard /> : <LandingPage />);

/**
 * `/support` has to serve two different people.
 *
 * A locked-out visitor needs the public page — that is the whole reason it
 * was made public, since the in-app one sits behind `messaging:read`. But a
 * signed-in user clicking Support in the menu wants their own support screen.
 * Both routes were declared in the same `<Routes>`, and for two identical
 * paths React Router keeps the first, so the public page was silently
 * shadowing the in-app one for everybody who was signed in.
 */
/**
 * The first paint while a route chunk downloads: the shape of the page that is
 * coming (marketing, an auth card, or the app frame for that app) rather than
 * a spinner on an empty screen.
 */
const AUTH_PATHS = ['/connect', '/login', '/register', '/forgot-password', '/auth/reset-password', '/auth/verify-email'];
const PUBLIC_PATHS = ['/', '/pricing', '/about', '/privacy', '/terms', '/support'];
const TopLevelSkeleton: React.FC = () => {
    const path = window.location.pathname;
    if (AUTH_PATHS.includes(path)) return hasSession() && path === '/register' ? <AppSkeleton layout="form" /> : <AuthSkeleton />;
    if (path.startsWith('/order/')) return <AppSkeleton layout="tiles" />;
    if (!hasSession() && PUBLIC_PATHS.includes(path)) return <LandingSkeleton />;
    if (!hasSession()) return <AuthSkeleton />;
    return <AppSkeleton layout={layoutForPath(path)} />;
};

const SupportRoute: React.FC = () => (hasSession() ? <Dashboard /> : <SupportPublicPage />);



export default function App() {
    const consent = useCookieConsent();
    // Ahead of usePageTracking, so the page somebody agrees on is counted.
    useEffect(() => { initGA(); }, [consent]);
    useEffect(() => {
        // Stop the mouse wheel from silently rewriting number inputs (prices,
        // cost prices, stock counts) while the user scrolls a long form.
        installNumberInputWheelGuard();
        // Load the Super-Admin-configured page→add-on map so page gating reflects
        // the live catalog (falls back to the static map on failure).
        api.get<Record<string, string>>('/subscriptions/page-modules')
            .then(setPageModules)
            .catch(() => { /* keep static fallback */ });
        // And the tiers themselves — names, prices, capacity and which
        // capabilities each one includes — so a packaging change made in the
        // Super Admin console shows up here without a release. The static tier
        // table in `utils/entitlements` carries the first paint and an offline
        // start, so nothing waits on this.
        api.get<PlanConfigEntry[]>('/subscriptions/plans')
            .then(setPlanConfig)
            .catch(() => { /* keep static fallback */ });
    }, []);

    usePageTracking(consent);
    useSessionRefresh();
    return (
        <ThemeProvider>
            <ToastProvider>
                <ConfirmProvider>
                <div className="flex flex-col h-screen overflow-hidden dark:bg-slate-950 transition-colors duration-200">
                    <TitleBar />
                    {/* Warns before the trial/subscription runs out, and through grace.
                        On top, where a phone's bottom tab bar cannot cover it. */}
                    <TrialBanner />
                    <div className="flex-1 overflow-auto">
                      <LogoutModalProvider>
                      <AppSwitcherProvider>
                      <ErrorBoundary name="routes">
                        <Suspense fallback={<TopLevelSkeleton />}>
                            <Routes>
                                {/* Default route starts at Login/Dashboard */}
                                <Route path="/privacy" element={<PrivacyPolicyPage />} />
                                <Route path="/terms" element={<TermsOfServicePage />} />
                                <Route path="/support" element={<SupportRoute />} />
                                {/* Scanned from a table tent: no login, no shell. */}
                                <Route path="/order/:token" element={<MemberOrderPage />} />
                                <Route path="/connect" element={<ConnectAppPage />} />
                                {/*
                                  * The front door. A stranger gets the landing page — what this
                                  * is and what it costs — while anyone with a session goes
                                  * straight to their shop, as before. `/login` is unchanged, so
                                  * a bookmark to the login form still lands on it.
                                  */}
                                <Route path="/" element={<RootRoute />} />
                                <Route path="/pricing" element={<LandingPage />} />
                                {/*
                                  * The tour. Public whether or not there is a session: an owner
                                  * who already pays may well be the one showing it to somebody.
                                  */}
                                <Route path="/about" element={<AboutPage />} />

                                {/* Authentication & Onboarding handled by Dashboard */}
                                <Route path="/login" element={<Dashboard />} />
                                <Route path="/register" element={<Dashboard />} />

                                {/* Dedicated Auth Pages */}
                                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                                <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
                                {/* Old links: accounts are confirmed with a typed code now. */}
                                <Route path="/auth/verify-email" element={<Navigate to="/login" replace />} />

                                <Route path="/setup-store" element={<Dashboard />} />

                                {/* Standalone POS app (own shell: POS / History & Refunds / Inventory / Dashboard) */}
                                <Route path="/pos" element={<Dashboard />} />
                                <Route path="/pos/history" element={<Dashboard />} />
                                <Route path="/pos/inventory" element={<Dashboard />} />
                                <Route path="/pos/dashboard" element={<Dashboard />} />

                                {/* Standalone Business Dashboard app (one page; its old Sales and Products pages are sections of it) */}
                                <Route path="/dash" element={<Dashboard />} />
                                <Route path="/dash/sales" element={<Navigate to="/dash?show=products" replace />} />
                                <Route path="/dash/products" element={<Navigate to="/dash?show=products" replace />} />

                                {/* Standalone CRM app (own shell: Dashboard / Customers / Loyalty / Insights) */}
                                <Route path="/crm" element={<Dashboard />} />
                                <Route path="/crm/customers" element={<Dashboard />} />
                                <Route path="/crm/followups" element={<Dashboard />} />
                                <Route path="/crm/whatsapp" element={<Dashboard />} />
                                <Route path="/crm/loyalty" element={<Dashboard />} />
                                <Route path="/crm/insights" element={<Dashboard />} />

                                {/* Standalone Business Assistant app (AI Suite — own shell rendered by Dashboard) */}
                                <Route path="/assistant" element={<Navigate to="/dash" replace />} />

                                {/* Standalone utility apps (own M3 shell rendered by Dashboard) */}
                                <Route path="/audit" element={<Dashboard />} />
                                <Route path="/notify" element={<Dashboard />} />
                                <Route path="/account" element={<Dashboard />} />
                                <Route path="/account/unsent" element={<Dashboard />} />
                                <Route path="/books" element={<Dashboard />} />
                                {/* Staff-facing expense recording (own expenses only) */}
                                <Route path="/expenses" element={<Dashboard />} />
                                {/* Customer quotations & invoices */}
                                <Route path="/quotes" element={<Dashboard />} />
                                <Route path="/config" element={<Dashboard />} />
                                {/* ZRA Smart Invoice: self-service setup wizard + filing status */}
                                <Route path="/zra" element={<Dashboard />} />
                                <Route path="/zra/products" element={<Dashboard />} />

                                {/* Standalone Inventory Manager app (own shell: Dashboard / Inventory / Stock Takes / Alerts / Closing Report) */}
                                <Route path="/inv" element={<Dashboard />} />
                                <Route path="/inv/items" element={<Dashboard />} />
                                <Route path="/inv/stock-takes" element={<Dashboard />} />
                                <Route path="/inv/autopilot" element={<Dashboard />} />
                                <Route path="/inv/closing-report" element={<Dashboard />} />
                                <Route path="/inv/expiry" element={<Dashboard />} />
                                <Route path="/inv/transfers" element={<Dashboard />} />
                                <Route path="/inv/sizes" element={<Dashboard />} />
                                <Route path="/inv/categories" element={<Dashboard />} />
                                <Route path="/inv/wholesale" element={<Dashboard />} />

                                {/* Standalone User Manager app (own shell: Team / Roles) */}
                                <Route path="/team" element={<Dashboard />} />
                                <Route path="/team/roles" element={<Dashboard />} />

                                {/* Standalone Purchase Orders hub (own shell: Dashboard / Suppliers / Orders / Order Lists) */}
                                <Route path="/procure" element={<Dashboard />} />
                                <Route path="/procure/suppliers" element={<Dashboard />} />
                                <Route path="/procure/orders" element={<Dashboard />} />
                                <Route path="/procure/lists" element={<Dashboard />} />

                                {/* Menu (restaurants, bars, cafes) — only reachable for a
                                    store in hospitality mode; Dashboard redirects otherwise. */}
                                <Route path="/menu" element={<Dashboard />} />
                                <Route path="/menu/import" element={<Dashboard />} />
                                <Route path="/menu/codes" element={<Dashboard />} />

                                {/* Rooms (lodges and guesthouses) — declared explicitly
                                    rather than left to the catch-all, which would open the
                                    app to anyone who typed the URL. Dashboard checks the
                                    page permission and the tier. */}
                                <Route path="/lodge" element={<Dashboard />} />
                                <Route path="/lodge/bookings" element={<Dashboard />} />
                                <Route path="/lodge/revenue" element={<Dashboard />} />

                                {/* Standalone pages that replaced the legacy admin shell */}
                                {/* The Reports app is retired: it was a second analytics
                                    surface over the same /reports/dashboard data as the
                                    Business Dashboard, with no launcher tile, so nobody
                                    could find it. Old links land on the one that ships. */}
                                <Route path="/reports" element={<Navigate to="/dash" replace />} />
                                <Route path="/orders" element={<Dashboard />} />
                                <Route path="/subscription" element={<SubscriptionPage />} />
                                {/* Desktop app installer downloads (own shell) */}
                                <Route path="/downloads" element={<DownloadsPage />} />

                                {/* Feedback — an app in the menu, not a floating bubble */}
                                <Route path="/feedback" element={<FeedbackPage />} />
                                <Route path="/user-guide" element={<Dashboard />} />
                                {/* /support is declared once, above, as SupportRoute. */}

                                {/* Sales History & Refunds live inside the POS app */}
                                <Route path="/sales" element={<Navigate to="/pos/history" replace />} />
                                <Route path="/sales-history" element={<Navigate to="/pos/history" replace />} />
                                <Route path="/returns" element={<Navigate to="/pos/history" replace />} />

                                {/* Legacy admin routes — permanent redirects into the standalone apps.
                                    The legacy sidebar shell is gone; these aliases keep old links,
                                    bookmarks and saved last-page keys working. */}
                                <Route path="/inventory" element={<Navigate to="/inv/items" replace />} />
                                <Route path="/categories" element={<Navigate to="/inv/items" replace />} />
                                <Route path="/stock-takes" element={<Navigate to="/inv/stock-takes" replace />} />
                                <Route path="/customers" element={<Navigate to="/crm/customers" replace />} />
                                <Route path="/suppliers" element={<Navigate to="/procure/suppliers" replace />} />
                                <Route path="/purchase-orders" element={<Navigate to="/procure/orders" replace />} />
                                <Route path="/accounting" element={<Navigate to="/books" replace />} />
                                <Route path="/audit-trail" element={<Navigate to="/audit" replace />} />
                                <Route path="/users" element={<Navigate to="/team" replace />} />
                                <Route path="/notifications" element={<Navigate to="/notify" replace />} />
                                <Route path="/profile" element={<Navigate to="/account" replace />} />
                                <Route path="/settings" element={<Navigate to="/config" replace />} />

                                {/* Super Admin Routes */}
                                <Route path="/superadmin" element={<Dashboard />} />
                                <Route path="/superadmin/stores" element={<Dashboard />} />
                                <Route path="/superadmin/notifications" element={<Dashboard />} />
                                <Route path="/superadmin/subscriptions" element={<Dashboard />} />
                                <Route path="/superadmin/catalog" element={<Dashboard />} />
                                <Route path="/superadmin/emails" element={<Dashboard />} />
                                <Route path="/superadmin/feedback" element={<Dashboard />} />
                                <Route path="/superadmin/usage" element={<Dashboard />} />
                                <Route path="/superadmin/whatsapp" element={<Dashboard />} />
                                <Route path="/superadmin/whatsapp-settings" element={<Dashboard />} />
                                <Route path="/superadmin/downloads" element={<Dashboard />} />


                                {/* Fallback */}
                                <Route path="*" element={<Dashboard />} />
                            </Routes>
                        </Suspense>
                      </ErrorBoundary>
                      </AppSwitcherProvider>
                      </LogoutModalProvider>

                    </div>

                    {/* Theme control now lives in each app's top bar / nav rail (no floating switch). */}


                    {/* Lapsed trial/subscription takeover + plan-ceiling nudge */}
                    <SubscriptionRequiredHost />

                    {/* Asks once before any analytics cookie is set */}
                    <CookieConsent />

                    {/* Ctrl/Cmd+K search across every app, product and customer */}
                    <CommandPalette />

                    {/* Signs the user out and explains why when a token stops being accepted */}
                    <SessionExpiredHost />
                </div>
                </ConfirmProvider>

            </ToastProvider>
        </ThemeProvider>
    );
};
