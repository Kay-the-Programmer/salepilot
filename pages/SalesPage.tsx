import NewOrderAlert from '@/components/sales/NewOrderAlert';
import { SalesHistoryView } from '@/components/sales/SalesHistoryView';
import { SubNav } from '@/components/standalone/SubNav';
import { Suspense, lazy } from 'react';
import TableOrdersView from '@/components/sales/TableOrdersView';
import CollectView from '@/components/sales/CollectView';
import OpenTabsView from '@/components/sales/OpenTabsView';
import { can } from '@/utils/rbac';
import { formatCurrency } from '@/utils/currency';
import PosIcon from '@/components/sales/PosIcon';
import type { SalesPageProps } from '@/components/sales/till/tillTypes';
import { useTill } from '@/components/sales/till/useTill';
import { TillTopBar } from '@/components/sales/till/TillTopBar';
import { TillCatalogue } from '@/components/sales/till/TillCatalogue';
import { TillCartPane } from '@/components/sales/till/TillCartPane';
import { TillDialogs } from '@/components/sales/till/TillDialogs';
import '@/pages/sale-v2.css';

// Online-shop orders: the second tab of the till's one Orders screen (was /orders).
const OnlineOrdersView = lazy(() => import('@/pages/OrdersPage'));

/**
 * The till. What it knows and does lives in components/sales/till (useTill and
 * the hooks it runs); this lays the pieces out.
 */
const SalesPage: React.FC<SalesPageProps> = props => {
    const till = useTill(props);
    const {
        user, customers, storeSettings, onProcessReturn, onSaleChanged, cart, hospitality, billNoun,
        setCartView, mobileCartOpen, setMobileCartOpen, posView, setPosView, ordersTab, setOrdersTab,
        canSeeOnline, openTabs, tabsLoading, tabsError, refreshTabs, queue, lastAdded, recallBill, printBill,
        voidBill, total,
    } = till;

    // Table orders are optional: only for a shop that has them switched on, or
    // still has one waiting.
    const tableOrders = queue.enabled || queue.pendingCount > 0;

    return (
        <div className="sale">
            {/* Announces each add to screen readers (the visual cue is the cart flash). */}
            <span className="sr-only" role="status" aria-live="polite">{lastAdded ? `${lastAdded.text}.` : ''}</span>
            {/* ── Top bar ── */}
            <TillTopBar till={till} />

            {/* The alarm. Outside the view switch on purpose: an order that
                arrives while the cashier is ringing somebody up is exactly the
                one that gets missed. It is hidden only on the queue itself,
                where it would be shouting about what is already on screen. */}
            {posView !== 'orders' && (
                <NewOrderAlert
                    waiting={queue.waiting}
                    storeSettings={storeSettings}
                    onOpen={() => { setPosView('orders'); setMobileCartOpen(false); }}
                />
            )}

            {posView === 'history' ? (
                <SalesHistoryView
                    storeSettings={storeSettings}
                    customers={customers}
                    onProcessReturn={onProcessReturn}
                    onStartSelling={() => setPosView('sell')}
                    userRole={user?.role}
                    onSaleChanged={onSaleChanged}
                />
            ) : posView === 'collect' ? (
                <CollectView
                    storeSettings={storeSettings}
                    canManageReminders={can(user?.role, 'customers:manage')}
                    onPaid={onSaleChanged}
                    onStartSelling={() => setPosView('sell')}
                />
            ) : posView === 'orders' ? (
                <div className="flex flex-col h-full min-h-0">
                    {canSeeOnline && tableOrders && (
                        <div className="px-4 pt-3 pb-2">
                            <SubNav
                                items={[{ id: 'table' as const, label: 'Table orders', count: queue.pendingCount }, { id: 'online' as const, label: 'Online orders' }]}
                                value={ordersTab}
                                onChange={setOrdersTab}
                                ariaLabel="Order type"
                                sticky={false}
                                fill
                                className="sp-subnav--flush"
                            />
                        </div>
                    )}
                    <div className="flex-1 min-h-0 overflow-auto">
                        {canSeeOnline && (ordersTab === 'online' || !tableOrders) ? (
                            <Suspense fallback={<div className="p-6 text-brand-text-muted">Loading online orders…</div>}>
                                <OnlineOrdersView storeSettings={storeSettings} onDataRefresh={onSaleChanged} embedded />
                            </Suspense>
                        ) : (
                            <TableOrdersView
                                orders={queue.orders}
                                loading={queue.loading}
                                error={queue.error}
                                storeSettings={storeSettings}
                                enabled={queue.enabled}
                                ontoBill={hospitality}
                                busyId={queue.busyId}
                                onRefresh={queue.refresh}
                                onAccept={queue.accept}
                                onReject={queue.decline}
                                onRelease={queue.handBack}
                                onStartSelling={() => setPosView('sell')}
                            />
                        )}
                    </div>
                </div>
            ) : posView === 'tabs' ? (
                <OpenTabsView
                    tabs={openTabs}
                    loading={tabsLoading}
                    error={tabsError}
                    storeSettings={storeSettings}
                    noun={billNoun}
                    canVoid={can(user?.role, 'tabs:void')}
                    onRefresh={refreshTabs}
                    onOpenBill={recallBill}
                    onPrintBill={printBill}
                    onVoidBill={voidBill}
                    onStartSelling={() => setPosView('sell')}
                />
            ) : (
                <div className="sale__body">
                    {/* ── Browse ── */}
                    <TillCatalogue till={till} />

                    {/* ── Cart / Payment (progressive disclosure) ── */}
                    <TillCartPane till={till} />
                </div>
            )}

            {/* ── Mobile cart bar — opens the cart sheet ── */}
            {posView === 'sell' && cart.length > 0 && !mobileCartOpen && (
                <div className="sale__cartbar">
                    {/* The phone's visible cart: it pulses on each add. */}
                    {lastAdded && <span key={lastAdded.tick} className="sale__cartbar-flash" aria-hidden="true" />}
                    {/* Tapping the summary reviews the order; the button goes
                        straight to payment, so a phone sale is still two taps. */}
                    <button
                        type="button"
                        className="sale__cartbar-info"
                        onClick={() => { setCartView('cart'); setMobileCartOpen(true); }}
                        aria-label="View order"
                    >
                        <span className="sale__cartbar-count">
                            {cart.length} {cart.length === 1 ? 'item' : 'items'} · View order
                        </span>
                        <span className="sale__cartbar-total tnum">{formatCurrency(total, storeSettings)}</span>
                    </button>
                    <button
                        type="button"
                        className="sale__cartbar-btn"
                        disabled={total < 0}
                        onClick={() => { setCartView('payment'); setMobileCartOpen(true); }}
                    >
                        <PosIcon name="point_of_sale" size={20} fill={1} />
                        Charge
                    </button>
                </div>
            )}

            {/* ── Modals ── */}
            <TillDialogs till={till} />
        </div>
    );
};

export default SalesPage;
