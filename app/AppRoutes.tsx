import { api } from '@/services/api';
import VerifyEmailOtpModal from '@/components/VerifyEmailOtpModal';
import RouteSkeleton, { ContentSkeleton, layoutForPath } from '@/components/ui/Skeleton';
import { Navigate } from 'react-router-dom';
import { OnboardingProvider } from '@/contexts/OnboardingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { Suspense, ReactNode, lazy } from 'react';
import { getCurrentUser, saveUser, getUsers, deleteUser } from '@/services/authService';
import { User, Category } from '@/types';
import { isHospitality, isLodgeEnabled } from '@/utils/hospitality';
import { PERMISSIONS, DEFAULT_PAGES } from '@/app/access';
import type { Shop } from '@/app/useShop';

const InventoryPage = lazy(() => import('@/pages/InventoryPage'));

const StandaloneShell = lazy(() => import('@/components/standalone/StandaloneShell'));

const PosShell = lazy(() => import('@/components/pos/PosShell'));

const CrmApp = lazy(() => import('@/components/crm/CrmApp'));

const MultiStoreApp = lazy(() => import('@/components/standalone/MultiStoreApp'));

const DashboardApp = lazy(() => import('@/components/dash-app/DashboardApp'));

const InventoryApp = lazy(() => import('@/components/inventory-app/InventoryApp'));

const TeamApp = lazy(() => import('@/components/team-app/TeamApp'));

const ProcureApp = lazy(() => import('@/components/procure-app/ProcureApp'));

const MenuApp = lazy(() => import('@/components/menu-app/MenuApp'));

const LodgeApp = lazy(() => import('@/components/lodge-app/LodgeApp'));

const NotificationsApp = lazy(() => import('@/pages/notifications/NotificationsApp'));

const ProfileApp = lazy(() => import('@/pages/profile/ProfileApp'));

const AccountingApp = lazy(() => import('@/pages/accounting/AccountingApp'));

const ExpensesApp = lazy(() => import('@/components/expenses-app/ExpensesApp'));

const SalesDocsApp = lazy(() => import('@/components/sales-docs/SalesDocsApp'));

const SettingsApp = lazy(() => import('@/pages/settings/SettingsApp'));

const ZraApp = lazy(() => import('@/components/zra-app/ZraApp'));

const SalesPage = lazy(() => import('@/pages/SalesPage'));

const StockTakePage = lazy(() => import('@/pages/StockTakePage'));

// The Super Admin platform pages now live inside a single standalone app shell
// (its own navigation + brand chrome), opened from the app switcher like the other apps.
const SuperAdminApp = lazy(() => import('@/components/superadmin-app/SuperAdminApp'));

const HelpApp = lazy(() => import('@/components/help-app/HelpApp'));

const SupportPage = lazy(() => import('@/pages/SupportPage'));

/**
 * Which app the address opens, once there is a signed-in user with a shop.
 * Each branch is one app in its own frame; anything unknown lands on the
 * role's default app.
 */
export const AppRoutes = ({ shop }: { shop: Shop }) => {
    const {
        showToast, products, stockProducts, purchasableProducts, countedProducts, menuProducts, categories,
        customers, suppliers, sales, purchaseOrders, supplierInvoices, stockTakeSession, users, setUsers,
        accounts, journalEntries, auditLogs, storeSettings, setStoreSettings, expenses, recurringExpenses,
        isLoading, error, currentUser, setCurrentUser, showOtpModal, setShowOtpModal, installPrompt,
        posDrawerOpen, setPosDrawerOpen, superMode, handleInstall, navigate, location, fetchData,
        handleLogout, handleSetWholesaleBuyer, handleSaveSettings, handleSaveProduct, handleDeleteProduct, handleArchiveProduct,
        handleStockChange, refreshCatalog, handleStockAdjustment, handleProcessSale, handleRecordPayment,
        handleProcessReturn, handleSaveCategory, handleSaveCustomer, handleSaveSupplier,
        handleSavePurchaseOrder, handleSaveAccount, handleSaveSupplierInvoice, handleSaveExpense,
        handleSaveRecurringExpense, handleDeleteExpense, handleDeleteRecurringExpense, handleDeleteCategory,
        handleCreateCustomerAtTill, handleDeleteCustomer, handleDeleteSupplier, handleDeletePurchaseOrder,
        handleReceivePOItems, handleStartStockTake, handleUpdateStockTakeItem, handleCancelStockTake,
        handleFinalizeStockTake, handleUpdateProfile, handleChangePassword, handleDeleteAccount,
        handleAddManualJournalEntry, handleRecordSupplierPayment, changeSuperMode,
    } = shop;

    // ── Shared account overlays ──
    // Email-verification banner + OTP modal, mounted by the page branches below
    // that replaced the legacy sidebar shell. Platform broadcasts are not here:
    // NotificationProvider shows those itself, so no app can forget to.
    const accountOverlays = (
        <>
            {currentUser && !currentUser.isVerified && currentUser.role !== 'customer' && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-2rem)] max-w-2xl">
                    <div className="bg-amber-50/90 dark:bg-amber-900/40 backdrop-blur-xl border border-amber-200/50 dark:border-amber-700/30 p-4 rounded-2xl shadow-[0_8px_32px_-4px_rgba(251,191,36,0.2)] flex items-center justify-between gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-amber-100 dark:bg-amber-800/50 rounded-xl text-amber-600 dark:text-amber-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <div>
                                <p className="text-sm font-bold text-amber-900 dark:text-amber-100">Email Not Verified</p>
                                <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">Please verify your email to access all features and ensure account security.</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={async () => {
                                    try {
                                        await api.post('/auth/resend-verification', { email: currentUser.email });
                                        setShowOtpModal(true);
                                    } catch (err: any) {
                                        if (err.message && err.message.toLowerCase().includes('already verified')) {
                                            const updated = { ...currentUser, isVerified: true };
                                            setCurrentUser(updated);
                                            try { localStorage.setItem('salePilotUser', JSON.stringify(updated)); } catch { }
                                            showToast('Your email is already verified!', 'success');
                                        } else {
                                            showToast(err.message || 'Failed to resend email.', 'error');
                                        }
                                    }
                                }}
                                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-lg shadow-amber-600/20 transition-all active:scale-95 whitespace-nowrap"
                            >
                                Verify Email
                            </button>
                        </div>
                    </div>
                </div>
            )}
            <VerifyEmailOtpModal
                isOpen={showOtpModal}
                email={currentUser?.email || ''}
                onClose={() => setShowOtpModal(false)}
                onVerified={() => {
                    const updatedUser = { ...currentUser!, isVerified: true };
                    setCurrentUser(updatedUser);
                    try { localStorage.setItem('salePilotUser', JSON.stringify(updatedUser)); } catch { }
                    setShowOtpModal(false);
                    showToast('Email verified successfully!', 'success');
                }}
            />
        </>
    );

    const suspenseFallback = <RouteSkeleton pathname={location.pathname} />;

    // ── Customer quotations & invoices (/quotes) ──
    // Documents only: the sale a document becomes is what posts to the books,
    // which is why this isn't behind 'accounting'.
    const quotesParts = location.pathname.split('/');

    if (quotesParts[1] === 'quotes' && currentUser) {
        const allowed = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!allowed.includes('sales-docs')) return <Navigate to="/" replace />;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <SalesDocsApp
                            user={currentUser}
                            storeSettings={storeSettings}
                            customers={customers}
                            products={products}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Staff expense recording (/expenses) ──
    // Deliberately separate from /books: staff hold `expenses:record`, so they
    // get the recording form and their own history, not the ledger.
    const expensesParts = location.pathname.split('/');

    if (expensesParts[1] === 'expenses' && currentUser) {
        const allowed = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!allowed.includes('expenses')) return <Navigate to="/" replace />;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <ExpensesApp
                            user={currentUser}
                            storeSettings={storeSettings}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Accounting Hub app (/books) ──
    const booksParts = location.pathname.split('/');

    if (booksParts[1] === 'books' && currentUser) {
        const allowed = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!allowed.includes('accounting')) return <Navigate to="/" replace />;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <AccountingApp
                            accounts={accounts}
                            journalEntries={journalEntries}
                            sales={sales}
                            customers={customers}
                            suppliers={suppliers}
                            supplierInvoices={supplierInvoices}
                            purchaseOrders={purchaseOrders}
                            expenses={expenses}
                            recurringExpenses={recurringExpenses}
                            storeSettings={storeSettings!}
                            isLoading={isLoading}
                            error={error}
                            onSaveAccount={handleSaveAccount}
                            onDeleteAccount={handleDeleteAccount}
                            onAddManualJournalEntry={handleAddManualJournalEntry}
                            onRecordPayment={handleRecordPayment}
                            onDataChanged={fetchData}
                            onSaveSupplierInvoice={handleSaveSupplierInvoice}
                            onRecordSupplierPayment={handleRecordSupplierPayment}
                            onSaveExpense={handleSaveExpense as any}
                            onDeleteExpense={handleDeleteExpense}
                            onSaveRecurringExpense={handleSaveRecurringExpense as any}
                            onDeleteRecurringExpense={handleDeleteRecurringExpense}
                            user={currentUser}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Settings app (/config) ──
    const configParts = location.pathname.split('/');

    if (configParts[1] === 'config' && currentUser) {
        const allowed = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!allowed.includes('settings')) return <Navigate to="/" replace />;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <SettingsApp settings={storeSettings!} user={currentUser} onSave={handleSaveSettings} onSettingsSaved={setStoreSettings} />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── ZRA Smart Invoice (/zra, /zra/products) — the owner's, like Settings ──
    const zraParts = location.pathname.split('/');

    if (zraParts[1] === 'zra' && currentUser) {
        const allowed = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!allowed.includes('settings')) return <Navigate to="/" replace />;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <ZraApp
                            section={zraParts[2] === 'products' ? 'products' : 'overview'}
                            user={currentUser}
                            onNavigate={(s) => navigate(s === 'products' ? '/zra/products' : '/zra')}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // Activity log lives in Staff now: who did what, next to who can do what.
    if (location.pathname.split('/')[1] === 'audit' && currentUser) {
        return <Navigate to="/team/activity" replace />;
    }

    // ── Standalone Notifications app (/notify) ──
    const notifyParts = location.pathname.split('/');

    if (notifyParts[1] === 'notify' && currentUser) {
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <NotificationsApp />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Account / Profile app (/account) ──
    const accountParts = location.pathname.split('/');

    if (accountParts[1] === 'account' && currentUser) {
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <ProfileApp
                            user={currentUser}
                            storeSettings={storeSettings}
                            onUpdateProfile={handleUpdateProfile}
                            onChangePassword={handleChangePassword}
                            onLogout={handleLogout}
                            onInstall={handleInstall}
                            installPrompt={installPrompt}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Business Dashboard app (/dash, /dash/sales, /dash/products) ──
    // A modern reskin of the /reports overview that opens from the app switcher as its
    // own focused app; every figure is derived from the live sales / products /
    // customers already loaded above (no extra endpoints).
    const dashParts = location.pathname.split('/');

    if (dashParts[1] === 'dash' && currentUser) {
        const dashAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!dashAllowedPages.includes('reports')) {
            return <Navigate to="/" replace />;
        }
        const dashSection = (dashParts[2] === 'sales' ? 'sales' : dashParts[2] === 'products' ? 'products' : 'overview') as 'overview' | 'sales' | 'products';
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <DashboardApp
                            section={dashSection}
                            user={currentUser}
                            sales={sales}
                            products={products}
                            customers={customers}
                            storeSettings={storeSettings}
                            onNavigate={(s) => navigate(s === 'overview' ? '/dash' : `/dash/${s}`)}
                            onSalesHistory={() => navigate('/pos/history')}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                            onNewSale={() => navigate('/pos')}
                            onInventory={() => navigate('/inv/items')}
                            onOrders={() => navigate('/pos/orders?tab=online')}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone CRM app (/crm, /crm/customers, /crm/loyalty, /crm/insights) ──
    // Opens from the app switcher as its own focused app; runs entirely on
    // the existing backend data (customers + sales) already loaded above.
    const crmParts = location.pathname.split('/');

    if (crmParts[1] === 'crm' && currentUser) {
        const crmAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!crmAllowedPages.includes('customers')) {
            return <Navigate to="/" replace />;
        }
        // /crm opens on the customer list, with its figures as a strip on top;
        // the analysis (segments, growth, lapsing) is the Insights section.
        const crmSection = crmParts[2] === 'insights' ? 'dashboard'
            : crmParts[2] === 'whatsapp' ? 'whatsapp'
                : (crmParts[2] === 'loyalty' || crmParts[2] === 'scan') ? 'loyalty'
                        : 'customers';
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <CrmApp
                            section={crmSection}
                            user={currentUser}
                            customers={customers}
                            sales={sales}
                            storeSettings={storeSettings}
                            canManage={currentUser.role === 'admin' || currentUser.role === 'superadmin'}
                            onNavigate={(s) => navigate(s === 'dashboard' ? '/crm/insights' : `/crm/${s}`)}
                            onUpgrade={() => navigate('/subscription')}
                            onSaveCustomer={handleSaveCustomer}
                            onDeleteCustomer={handleDeleteCustomer}
                            onRefreshData={fetchData}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // The Facebook Marketing Suite was removed 2026-12-17 (no shop used it).
    if (location.pathname.split('/')[1] === 'marketing') return <Navigate to="/" replace />;

    // ── Standalone Multi-Store Manager (/businesses) — register & switch businesses ──
    const bizParts = location.pathname.split('/');

    if (bizParts[1] === 'businesses' && currentUser) {
        const bizAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!bizAllowedPages.includes('businesses')) {
            return <Navigate to="/" replace />;
        }
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <MultiStoreApp
                            user={currentUser}
                            storeSettings={storeSettings}
                            onLogout={handleLogout}
                            onStoreSwitched={(u) => {
                                // Soft switch: swap the user in state (keeping the token) so the
                                // currentStoreId effect refetches all store data — no reload/logout.
                                const token = getCurrentUser()?.token;
                                const merged = token ? ({ ...u, token } as User) : u;
                                try { localStorage.setItem('salePilotUser', JSON.stringify(merged)); } catch { }
                                setCurrentUser(merged);
                            }}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Purchase Orders hub (/procure, /procure/suppliers, /procure/orders, /procure/lists) ──
    const procParts = location.pathname.split('/');

    if (procParts[1] === 'procure' && currentUser) {
        const procAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!procAllowedPages.includes('suppliers')) {
            return <Navigate to="/" replace />;
        }
        const procSection = (procParts[2] === 'suppliers' ? 'suppliers' : procParts[2] === 'orders' ? 'orders' : procParts[2] === 'lists' ? 'lists' : 'orders') as 'dashboard' | 'suppliers' | 'orders' | 'lists';
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <ProcureApp
                            section={procSection}
                            user={currentUser}
                            suppliers={suppliers}
                            products={purchasableProducts}
                            categories={categories}
                            purchaseOrders={purchaseOrders}
                            supplierInvoices={supplierInvoices}
                            storeSettings={storeSettings}
                            onSaveSupplier={handleSaveSupplier}
                            onDeleteSupplier={handleDeleteSupplier}
                            onSavePurchaseOrder={handleSavePurchaseOrder}
                            onDeletePurchaseOrder={handleDeletePurchaseOrder}
                            onReceivePOItems={handleReceivePOItems}
                            onSaveProduct={handleSaveProduct}
                            onRefresh={fetchData}
                            onNavigate={(s) => navigate(s === 'dashboard' ? '/procure/orders' : `/procure/${s}`)}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Menu app (/menu, /menu/import) — restaurants, bars, cafes ──
    // Gated twice: on the page permission, and on the store actually being in
    // hospitality mode. Without the second check a grocery could reach the
    // Menu screen by typing the URL and be shown a tool that makes no sense
    // for it.
    const menuParts = location.pathname.split('/');

    if (menuParts[1] === 'menu' && currentUser) {
        const menuAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!menuAllowedPages.includes('menu') || !isHospitality(storeSettings)) {
            return <Navigate to="/" replace />;
        }
        const menuSection = (['import', 'codes'].includes(menuParts[2]) ? menuParts[2] : 'menu') as 'menu' | 'import' | 'codes';
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <MenuApp
                            section={menuSection}
                            user={currentUser}
                            products={menuProducts}
                            categories={categories}
                            storeSettings={storeSettings}
                            onSaveProduct={handleSaveProduct}
                            // The shared save handler is typed for an existing
                            // record, but it decides create-vs-update from
                            // whether `id` is set — so a new section (no id)
                            // correctly POSTs. The cast is at this boundary
                            // rather than loosening the handler for everyone.
                            onSaveCategory={(c) => handleSaveCategory(c as Category)}
                            onRefresh={fetchData}
                            onNavigate={(s) => navigate(s === 'menu' ? '/menu' : `/menu/${s}`)}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Rooms app (/lodge, /lodge/bookings, /lodge/revenue) ──
    // Gated on the page permission here. The TIER is left to the app itself,
    // which asks the server and shows its own upsell on a 402 rather than
    // bouncing the user back to the dashboard with no explanation. The backend
    // refuses the API either way, so this check is presentation, not security.
    //
    // Deliberately NOT gated on business mode. A lodge with a restaurant is the
    // ordinary case and business_mode holds one value, so rooms are a capability
    // a store has rather than a shape it takes.
    const lodgeParts = location.pathname.split('/');

    if (lodgeParts[1] === 'lodge' && currentUser) {
        const lodgeAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        // Rooms has to be switched on for this shop, the same way the Menu app
        // does above. Without this a shop that has Rooms off still reaches it
        // from a bookmark, and gets a booking screen it is not running.
        if (!lodgeAllowedPages.includes('lodge')) {
            return <Navigate to="/" replace />;
        }
        // `storeSettings &&` on purpose: settings arrive a moment after the
        // first render, and bouncing a bookmarked /lodge/bookings off the
        // screen while we wait would be worse than showing it. Once they are
        // here, a shop that has Rooms switched off does not get the app.
        if (storeSettings && !isLodgeEnabled(storeSettings, currentUser.currentStoreId)) {
            return <Navigate to="/" replace />;
        }
        const lodgeSection = (lodgeParts[2] === 'bookings' || lodgeParts[2] === 'revenue' || lodgeParts[2] === 'codes'
            ? lodgeParts[2]
            : 'rooms') as 'rooms' | 'bookings' | 'revenue';
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <LodgeApp
                            section={lodgeSection}
                            user={currentUser}
                            storeSettings={storeSettings}
                            // No `locked` prop on purpose: the app asks the
                            // server and shows its upsell on a 402. Guessing
                            // here would get a TRIAL store wrong, since the
                            // trial unlocks everything server-side while
                            // `hasModule` would read it as locked.
                            // A stay settles into a real sale, so the shared
                            // data this dispatcher owns is stale afterwards.
                            onRefresh={fetchData}
                            onNavigate={(s) => navigate(s === 'rooms' ? '/lodge' : `/lodge/${s}`)}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone User Manager app (/team, /team/roles) ──
    // Admin-only. Adding an extra user beyond the free seat is a premium add-on.
    const teamParts = location.pathname.split('/');

    if (teamParts[1] === 'team' && currentUser) {
        const teamAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!teamAllowedPages.includes('users')) {
            return <Navigate to="/" replace />;
        }
        const canAudit = teamAllowedPages.includes('audit-trail');
        const teamSection = (teamParts[2] === 'roles' ? 'roles' : (teamParts[2] === 'activity' && canAudit) ? 'activity' : 'members') as 'members' | 'roles' | 'activity';
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <TeamApp
                            section={teamSection}
                            user={currentUser}
                            users={users}
                            storeSettings={storeSettings}
                            onNavigate={(s) => navigate(s === 'members' ? '/team' : `/team/${s}`)}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                            onSaveUser={async (data, id) => { await saveUser(data, id); setUsers(await getUsers()); }}
                            onDeleteUser={async (id) => { await deleteUser(id); setUsers(await getUsers()); }}
                            auditLogs={canAudit ? auditLogs : null}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Inventory Manager app (/inv, /inv/items, /inv/alerts) ──
    // Opens from the app switcher as its own app; the dashboard derives from live data
    // and the "Inventory" tab reuses the existing InventoryPage management UI.
    const invParts = location.pathname.split('/');

    if (invParts[1] === 'inv' && currentUser) {
        const invAllowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];
        if (!invAllowedPages.includes('inventory')) {
            return <Navigate to="/" replace />;
        }
        const invSection = (invParts[2] === 'items' ? 'items'
            : invParts[2] === 'autopilot' ? 'autopilot'
                : invParts[2] === 'stock-takes' ? 'stock-takes'
                    : invParts[2] === 'closing-report' ? 'closing-report'
                        : invParts[2] === 'expiry' ? 'expiry'
                        : invParts[2] === 'transfers' ? 'transfers'
                        : invParts[2] === 'sizes' ? 'sizes'
                        : invParts[2] === 'categories' ? 'categories'
                        : invParts[2] === 'wholesale' ? 'wholesale'
                        // No separate overview page: the stock figures are a
                        // strip on top of the product list (services/metrics).
                        : 'items') as import('@/components/inventory-app/InventoryShell').InvSection;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <InventoryApp
                            section={invSection}
                            user={currentUser}
                            products={stockProducts}
                            categories={categories}
                            sales={sales}
                            purchaseOrders={purchaseOrders}
                            storeSettings={storeSettings}
                            renderItems={(view) => (
                                <Suspense fallback={<ContentSkeleton layout="list" />}>
                                    <InventoryPage view={view === 'items' ? 'products' : view} onViewChange={(v) => navigate(v === 'products' ? '/inv/items' : `/inv/${v}`)} products={stockProducts} categories={categories} suppliers={suppliers} accounts={accounts} purchaseOrders={purchaseOrders} onSaveProduct={handleSaveProduct} onDeleteProduct={handleDeleteProduct} onArchiveProduct={handleArchiveProduct} onStockChange={handleStockChange} onAdjustStock={handleStockAdjustment} onReceivePOItems={handleReceivePOItems} onSavePurchaseOrder={handleSavePurchaseOrder} onSaveCategory={handleSaveCategory} onDeleteCategory={handleDeleteCategory} isLoading={isLoading} error={error} storeSettings={storeSettings!} currentUser={currentUser} onOpenSidebar={() => { }} embedded onRefreshCatalog={refreshCatalog} onRefreshData={fetchData} />
                                </Suspense>
                            )}
                            renderStockTakes={() => (
                                <Suspense fallback={<ContentSkeleton layout="list" />}>
                                    <StockTakePage session={stockTakeSession} products={countedProducts} onStart={handleStartStockTake} onUpdateItem={handleUpdateStockTakeItem} onCancel={handleCancelStockTake} onFinalize={handleFinalizeStockTake} />
                                </Suspense>
                            )}
                            onNavigate={(s) => navigate(s === 'dashboard' ? '/inv/items' : `/inv/${s}`)}
                            onPos={() => navigate('/pos')}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                            onGeneratePO={() => navigate('/procure/orders?buy=1')}
                            onSettingsSaved={setStoreSettings}
                            onOpenProduct={(id) => navigate(`/inv/items?product=${encodeURIComponent(id)}`)}
                            onDataChanged={() => { refreshCatalog?.(); fetchData(); }}
                            onUpgrade={() => navigate('/subscription')}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone POS app (/pos, /pos/history, /pos/inventory) ──
    // Focused frame with its own menu; reuses the existing page logic/props.
    // /pos/history deep-links the built-in "Sales History & Refunds" view.
    const posParts = location.pathname.split('/');

    if (posParts[1] === 'pos' && currentUser) {
        // The POS no longer carries a dashboard; an old bookmark lands on the
        // till rather than a dead route.
        if (posParts[2] === 'dashboard') {
            return <Navigate to="/pos" replace />;
        }
        const posSection = posParts[2] === 'inventory' ? 'inventory' : 'pos';

        // Inventory is the standalone Inventory app — render it at /inv/items so it
        // has the same chrome/header everywhere (the embedded InventoryShell header,
        // not a POS-shell-only mobile header). Keeps inventory a single, consistent
        // experience and lands on the items list rather than the dashboard.
        if (posSection === 'inventory') {
            return <Navigate to="/inv/items" replace />;
        }

        const openPosDrawer = () => setPosDrawerOpen(true);
        // One till. The Standard/Quick switch and the keypad behind it are gone:
        // a second checkout mode doubled what had to be kept right on tax,
        // manager overrides, printing and offline replay.
        const posContent: ReactNode = (
            <SalesPage user={currentUser} products={products} customers={customers} categories={categories} onProcessSale={handleProcessSale} onProcessReturn={handleProcessReturn} onSaleChanged={fetchData} isLoading={isLoading} storeSettings={storeSettings!} onOpenSidebar={openPosDrawer} onLogout={handleLogout} initialView={posParts[2] === 'history' ? 'history' : posParts[2] === 'orders' ? 'orders' : posParts[2] === 'bills' ? 'tabs' : 'sell'} initialOrdersTab={new URLSearchParams(location.search).get('tab') === 'online' ? 'online' : undefined} onSettingsSaved={setStoreSettings} onCreateCustomer={handleCreateCustomerAtTill} onSetWholesaleBuyer={handleSetWholesaleBuyer} />
        );

        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <PosShell
                            active={posSection}
                            user={currentUser}
                            drawerOpen={posDrawerOpen}
                            onCloseDrawer={() => setPosDrawerOpen(false)}
                            onNavigate={(s) => navigate(s === 'inventory' ? '/inv/items' : '/pos')}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        >
                            <Suspense fallback={<ContentSkeleton layout={layoutForPath(location.pathname)} />}>
                                {posContent}
                            </Suspense>
                        </PosShell>
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Standalone Super Admin app (/superadmin, /superadmin/stores, …) ──
    // The platform control center opens from the app switcher as its own focused app
    // with its own navigation. Strictly superadmin-only.
    const superParts = location.pathname.split('/');

    if (superParts[1] === 'superadmin' && currentUser) {
        if (currentUser.role !== 'superadmin') return <Navigate to="/" replace />;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
                        <SuperAdminApp
                            user={currentUser}
                            subPath={superParts[2]}
                            storeId={superParts[2] === 'stores' ? superParts[3] : undefined}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                            onStoreMode={() => changeSuperMode('store')}
                        />
                    </Suspense>
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ────────────────────────────────────────────────────────────────────────
    // Standalone page branches — these replaced the legacy sidebar shell.
    // Each page renders in its own focused frame (or wrapped in the shared
    // StandaloneShell chrome) and mounts the shared account overlays.
    // ────────────────────────────────────────────────────────────────────────

    const pathParts = location.pathname.split('/');

    const seg = pathParts[1] || '';

    const allowedPages = currentUser.role === 'superadmin' ? PERMISSIONS['admin'] : PERMISSIONS[currentUser.role];

    // ── Sales History & Refunds live inside the POS app (/pos/history) ──
    if (seg === 'sales' || seg === 'sales-history' || seg === 'returns') {
        return <Navigate to="/pos/history" replace />;
    }

    // ── Standalone Orders app (/orders) — online order management ──
    // Online orders live in the till's Orders screen now (one inbox).
    if (seg === 'orders') return <Navigate to="/pos/orders?tab=online" replace />;

    // ── The user guide (/user-guide) ──
    // A standalone app rather than a page in the generic shell: it is a book
    // with chapters, so it wants the rail every other app has, and the same
    // guide is compiled into the Windows and Android apps from one source.
    if (seg === 'user-guide') {
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={suspenseFallback}>
                        <HelpApp
                            user={currentUser}
                            onExit={() => navigate('/')}
                            onLogout={handleLogout}
                        />
                    </Suspense>
                    {accountOverlays}
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Support (universal help page, standalone chrome) ──
    if (seg === 'support') {
        if (!allowedPages.includes('support')) return <Navigate to="/" replace />;
        return (
            <OnboardingProvider user={currentUser}>
                <NotificationProvider user={currentUser}>
                    <Suspense fallback={suspenseFallback}>
                        <StandaloneShell title="Support">
                            <SupportPage />
                        </StandaloneShell>
                    </Suspense>
                    {accountOverlays}
                </NotificationProvider>
            </OnboardingProvider>
        );
    }

    // ── Fallback — no page matched: land on the role's default app ──
    const fallbackPage = currentUser.role === 'superadmin'
        ? (superMode === 'store' ? DEFAULT_PAGES['admin'] : 'superadmin')
        : DEFAULT_PAGES[currentUser.role];

    return <Navigate to={`/${fallbackPage}`} replace />;
};
