import React, { useState, useMemo, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { fetchZraReceipt } from '../services/zraReceipt';
import { SubNav, SubNavItem } from '../components/standalone/SubNav';
import { useRoomyChrome } from '../components/standalone/GlobalNav';
import { useLauncherApps } from '../components/standalone/useLauncherApps';
import { Product, CartItem, Sale, Customer, StoreSettings, Payment, Category, User, Return, OpenTab, CustomerOrder } from '../types';
import { api } from '@/services/api';
import { formatCurrency, isCashMethod as isCashTender, isMobileMoneyMethod, paymentMethodsOf } from '../utils/currency';
import TourGuide, { hasSeenPosTour } from '../components/TourGuide';
import ReceiptModal from '../components/sales/ReceiptModal';
import PrinterSettingsModal from '../components/sales/PrinterSettingsModal';
import ScannerSettingsModal from '../components/sales/ScannerSettingsModal';
import ReceiptSetupWizard, { markReceiptSetupDone, shouldOfferReceiptSetup } from '../components/receipts/ReceiptSetupWizard';
import CashDrawerModal from '../components/sales/CashDrawerModal';
import { getCurrentSession } from '../services/cashSession';
import ManagerOverrideModal from '../components/sales/ManagerOverrideModal';
import { OverrideAction, overrideRequestFrom } from '../services/overrides';
import { computeTax, toTaxClass } from '../utils/tax';
import HeldSalesModal from '../components/sales/HeldSalesModal';
import SwitchCashierModal from '../components/sales/SwitchCashierModal';
import { receiptWhatsAppLink } from '../utils/receiptWhatsApp';
import OutOfStockModal from '../components/sales/OutOfStockModal';
import LowStockAlertModal from '../components/sales/LowStockAlertModal';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';

// POS components — redesigned to match salepilot_web_v2/src/pages/pos
import { ProductCard } from '../components/sales/ProductCard';
import { CartPanel } from '../components/sales/CartPanel';
import { CheckoutActions } from '../components/sales/CheckoutActions';
import { PaymentPanel } from '../components/sales/PaymentPanel';
import { ConfirmPaymentPanel } from '../components/sales/ConfirmPaymentPanel';
import { SalesHistoryView } from '../components/sales/SalesHistoryView';
import CustomerSelect from '../components/sales/CustomerSelect';
import PosIcon from '../components/sales/PosIcon';
import SyncStatusPill from '../components/sales/SyncStatusPill';
import {
    PrinterError,
    getOpenDrawer,
    getPaperWidth,
    getPrinterStatus,
    getReceiptBehaviour,
    printBytes,
    reconnect,
} from '../services/thermalPrinter';
import { buildReceiptBytes } from '../utils/receiptEscPos';
import { buildBillBytes } from '../utils/billEscPos';
import { isHospitality, billNounFor } from '../utils/hospitality';
import { can, canAccessPage } from '../utils/rbac';
import { sortSections } from '../components/menu-app/menuModel';
import OpenTabsView from '../components/sales/OpenTabsView';
import TableOrdersView from '../components/sales/TableOrdersView';
import NewOrderAlert from '../components/sales/NewOrderAlert';
import { Modal } from '../components/ui/Modal';
import {
    addToTab,
    claimTab,
    closeTab,
    listTabs,
    openTab,
    releaseTab,
    tabErrorMessage,
    voidTab,
} from '../services/tabs';
import {
    lookupReward,
    redeemReward,
} from '../services/qrOrdering';
// Every button that moves a QR order along lives in this one hook — see
// hooks/useOrderQueue.ts for the pipeline it owns.
import { useOrderQueue } from '../hooks/useOrderQueue';
import { MEMBER_SCAN_PREFIX } from '../utils/memberCardImage';
import { useToast } from '../contexts/ToastContext';
import { restoreAt } from '../utils/listRestore';
// Lazy-loaded: the @zxing scanner bundle (~424 kB) is fetched only when the
// scanner is actually opened, keeping it out of the POS page's initial load.
const UnifiedScannerModal = lazy(() => import('../components/UnifiedScannerModal'));
// Online-shop orders: the second tab of the till's one Orders screen (was /orders).
const OnlineOrdersView = lazy(() => import('./OrdersPage'));
import Logo from '../assets/logo.png';
import AppSwitcher from '../components/standalone/AppSwitcher';
import { useNavigate } from 'react-router-dom';
import { setPendingNewProduct } from '../utils/pendingProduct';
import './sale-v2.css';

/**
 * Reference for a mobile-money sale the store collected on its own till.
 * The operator transaction ID is kept verbatim for reconciliation, except that
 * a `ref-` prefix is reserved for gateway references the server re-verifies
 * against Lenco, so a typed one is namespaced away from it. With no ID typed,
 * a MANUAL- stamp marks it as still to be matched.
 */
const manualMobileMoneyReference = (typedId?: string): string => {
    const typed = (typedId || '').trim();
    return typed && !typed.toLowerCase().startsWith('ref-')
        ? typed
        : `MANUAL-${typed || Date.now()}`;
};

/**
 * Ceiling on how many product cards the register grid renders at once.
 * Comfortably more than fills a till screen, far short of a large catalog.
 */
const POS_GRID_LIMIT = 100;

/**
 * The quantity ceiling for an item that does not count stock.
 *
 * Finite on purpose: the cart is persisted to localStorage, and JSON turns
 * Infinity into null, which the clamp on reload would read as zero and use to
 * empty the line. No till ever rings up nine thousand of anything, so this is a
 * ceiling in name only.
 */
const UNCOUNTED_CAP = 9999;

interface SalesPageProps {
    user: User;
    products: Product[];
    customers: Customer[];
    onProcessSale: (sale: Sale) => Promise<Sale | null>;
    isLoading: boolean;
    storeSettings: StoreSettings;
    onOpenSidebar?: () => void;
    onLogout?: () => void;
    categories: Category[];
    onProcessReturn: (returnInfo: Return) => void;
    /** Refetch app-wide data when a sale moves between days (date correction). */
    onSaleChanged?: () => void;
    /** Open on a specific view — /pos/history deep-links Sales History & Refunds. */
    initialView?: 'sell' | 'history' | 'orders';
    /** Which Orders tab to open on (/pos/orders?tab=online). */
    initialOrdersTab?: 'table' | 'online';
    /** Receipt setup writes store settings; this keeps the app's copy in step
     *  so the next receipt prints the header that was just configured. */
    onSettingsSaved?: (settings: StoreSettings) => void;
    /**
     * Saves a name and number captured at the till straight into Customers.
     * Answers with the saved record, or null when it could only be queued —
     * see CustomerSelect.
     */
    onCreateCustomer?: (details: { name: string; phone: string }) => Promise<Customer | null>;
}

const SalesPage: React.FC<SalesPageProps> = ({
    user,
    products,
    customers,
    onProcessSale,
    isLoading,
    storeSettings,
    categories,
    onProcessReturn,
    onSaleChanged,
    onLogout,
    initialView,
    initialOrdersTab,
    onSettingsSaved,
    onCreateCustomer,
}) => {
    const navigate = useNavigate();
    // Used directly (rather than through a prop) where a toast
    // needs to carry an Undo button, which the prop's signature cannot express.
    const { showToast } = useToast();
    const [cart, setCart] = useState<CartItem[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    /**
     * Which menu section the grid is showing. 'All Items' is everything.
     *
     * A restaurant till is navigated by section — Starters, Mains, Drinks —
     * not by typing a dish name, so the setter drives a tab strip above the
     * grid. A shop has no tabs and stays on 'All Items', exactly as before.
     */
    const [activeCategory, setActiveCategory] = useState('All Items');
    /** Restaurant, bar or cafe: menu sections, open bills, bill before receipt. */
    const hospitality = isHospitality(storeSettings);
    /**
     * What this venue calls a bill. A bar says "Tab", a restaurant "Table" —
     * one word, and it is the difference between software that fits the room
     * and software the staff have to translate in their heads.
     */
    const billNoun = useMemo(() => billNounFor(storeSettings?.businessTypes), [storeSettings]);
    const [discount, setDiscount] = useState<string>('0');
    const [discountType, setDiscountType] = useState<'amount' | 'percentage'>('amount');
    // A held sale keeps everything about the customer, not just the items.
    type HeldSale = { cart: CartItem[]; discount: string; discountType: 'amount' | 'percentage'; customer: Customer | null; phone: string; name?: string; heldAt: string };
    const [heldSales, setHeldSales] = useState<HeldSale[]>([]);
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    // Reachable before any sale is made. Pairing a printer used to mean
    // ringing something up first, just to get at the cog on the receipt.
    const [showPrinterSettings, setShowPrinterSettings] = useState(false);
    const [showScannerSettings, setShowScannerSettings] = useState(false);
    const [showReceiptSetup, setShowReceiptSetup] = useState(false);
    const [showCashDrawer, setShowCashDrawer] = useState(false);
    const [showSwitchCashier, setShowSwitchCashier] = useState(false);
    // Is a till open for this cashier? null = not known yet (offline, loading).
    const [tillOpen, setTillOpen] = useState<boolean | null>(null);
    const [tillStartOfDay, setTillStartOfDay] = useState(false);
    // Set the moment the dialog opens a till: the dialog closes itself in the
    // same tick, before tillOpen state has updated, and "Not now" must not be
    // recorded for a till that was just opened.
    const tillJustOpenedRef = useRef(false);


    /**
     * Offer receipt setup once, to a shop that plainly has not done it.
     *
     * The till is where this matters and where the shopkeeper already is, so
     * the offer belongs here rather than behind a settings menu they have no
     * reason to open. It fires only when the receipt would currently print a
     * bare shop name — see `shouldOfferReceiptSetup` — and dismissing or
     * finishing it marks the machine done, so it never interrupts a second time.
     *
     * It also waits for the POS tour. Both want the screen on a brand-new
     * shop's first visit, and the tour has the stronger claim: it explains the
     * till this wizard would be sitting on top of. So the order is tour first,
     * receipt setup once that is out of the way.
     */
    const [tourSeen, setTourSeen] = useState(() => hasSeenPosTour(user.id));

    useEffect(() => {
        if (tourSeen && shouldOfferReceiptSetup(storeSettings)) setShowReceiptSetup(true);
    }, [storeSettings, tourSeen]);
    // A sale the server refused for want of a manager, held so it can be sent
    // again with the approval rather than rung up a second time.
    /**
     * Send a sale and, if it lands, deal with the receipt and clear the till.
     *
     * When the cart came off an open bill there are two extra steps, and their
     * order is the whole safety of the thing:
     *
     *   claim → post the sale → close the bill
     *
     * The claim is taken BEFORE any money is recorded. Two waiters who both tap
     * Pay on Table 4 would otherwise each post a correct-looking sale and the
     * table would be charged twice with two valid receipts; the server hands
     * the claim to one of them and refuses the other. It also means a till with
     * no connection is stopped here, before the sale, rather than queueing a
     * payment for a bill other devices can still add to.
     */
    const submitSale = async (saleData: Sale, type?: string) => {
        const settlingTab = activeTab;
        if (settlingTab) {
            try {
                await claimTab(settlingTab.id);
            } catch (err: any) {
                showToast(
                    tabErrorMessage(err, 'Could not take payment for this bill — try again in a moment.'),
                    'error',
                );
                await refreshTabs();
                return;
            }
        }

        let newSale: Sale | null;
        try {
            newSale = await onProcessSale(saleData);
        } catch (err) {
            // Hand the bill back so it is not stranded mid-payment, then let
            // the caller deal with the error (it may be a manager override).
            if (settlingTab) await releaseTab(settlingTab.id).catch(() => { });
            throw err;
        }

        if (!newSale) {
            if (settlingTab) await releaseTab(settlingTab.id).catch(() => { });
            return;
        }

        if (settlingTab) {
            // The money is taken; the bill must not stay on the floor. Retried
            // a couple of times because a blip here leaves a paid table looking
            // unpaid, and the close is idempotent for the same sale.
            let closed = false;
            for (let attempt = 0; attempt < 3 && !closed; attempt++) {
                try {
                    await closeTab(settlingTab.id, newSale.transactionId);
                    closed = true;
                } catch {
                    await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
                }
            }
            if (!closed) {
                // Named, with the sale, so it can be finished by hand rather
                // than guessed at.
                showToast(
                    `Paid, but ${settlingTab.label} is still showing as open. Open it again and settle it against sale ${newSale.transactionId}.`,
                    'error',
                    { duration: 12000 },
                );
            }
            refreshTabs();
        }

        // Orders rung up straight from the queue are marked sold against this
        // sale, by the hook that took them. The bill path does not come through
        // here: closing the bill stamps its orders server-side, in the same
        // transaction.
        await queue.markSold(newSale.transactionId);

        // The reward is spent HERE, against the sale that honoured it, and
        // never before: a code checked at the counter and then abandoned must
        // still work tomorrow. A failure costs the shop the record, not the
        // customer the discount — they already have it on this sale.
        if (rewardCode) {
            const spending = rewardCode;
            setRewardCode(null);
            setRewardLabel(null);
            try {
                await redeemReward(spending, newSale.transactionId);
            } catch {
                showToast(
                    `Discount given, but ${spending} is still showing as unused. Mark it used against ${newSale.transactionId}.`,
                    'warning',
                );
            }
        }

        if (type === 'invoice') {
            showToast(`Invoice created for ${selectedCustomer?.name}`, 'success');
        } else {
            // Fill receipt-only fields the server/offline queue may omit. The
            // server does not store cash given or change, so without these the
            // receipt and the sale-complete notice could not show the change.
            const completed: Sale = {
                ...newSale,
                customerName: newSale.customerName || selectedCustomer?.name,
                attendedBy: newSale.attendedBy || user?.name,
                cashReceived: newSale.cashReceived ?? saleData.cashReceived,
                changeDue: newSale.changeDue ?? saleData.changeDue,
            };
            setLastSale(completed);
            await handleReceiptForSale(completed);
        }
        resetSale();
        // Put the cashier back on the search box for the next customer, so the
        // till is ready to be typed into (or scanned into) without a click.
        focusSearch();
    };

    /**
     * Apply this till's receipt preference to a sale that just went through.
     *
     * Tills that hand over a printed receipt every time keep the dialog; the
     * ones that don't print at all should not have to dismiss it hundreds of
     * times a day. Either way the receipt stays reachable from the POS menu,
     * so choosing the quiet option never means losing the receipt.
     */
    const handleReceiptForSale = async (sale: Sale) => {
        const behaviour = getReceiptBehaviour();

        // The till is already free for the next customer, so the outcome is a
        // toast, not a dialog that must be dismissed. Change due leads it —
        // it is the one number the cashier still has to act on.
        const waReceipt = receiptWhatsAppLink(sale, storeSettings);
        const announce = (withReceiptButton: boolean) => {
            const change = sale.changeDue || 0;
            showToast(
                change > 0
                    ? `Sale complete · Give change ${formatCurrency(change, storeSettings)}`
                    : 'Sale complete',
                'success',
                {
                    // A phone was taken: the receipt goes to WhatsApp in one tap.
                    // The printed one stays under Last Receipt in the menu.
                    ...(waReceipt
                        ? { action: { label: 'WhatsApp receipt', onClick: () => { window.open(waReceipt, '_blank', 'noopener'); } } }
                        : withReceiptButton
                            ? { action: { label: 'Receipt', onClick: () => setShowReceiptModal(true) } }
                            : {}),
                    // Long enough to read the change out, even with no button.
                    ...(change > 0 ? { duration: 8000 } : {}),
                },
            );
        };

        if (behaviour === 'skip') {
            announce(false);
            return;
        }

        if (behaviour === 'print') {
            const printer = await getPrinterStatus().catch(() => null);
            // Auto-printing only works over a real ESC/POS link. Without one the
            // receipt has to be rendered and sent through the browser dialog,
            // which needs the modal — so fall back to showing it.
            if (printer?.transport) {
                try {
                    if (printer.needsReconnect) await reconnect();
                    const fiscal = await fetchZraReceipt(sale.transactionId);
                    await printBytes(buildReceiptBytes(sale, storeSettings, {
                        paperWidth: getPaperWidth(),
                        openDrawer: getOpenDrawer(),
                        fiscal,
                    }));
                    announce(false);
                    return;
                } catch (err) {
                    // The sale is already banked — say so, then fall through to
                    // the dialog so a receipt can still be handed over.
                    showToast(
                        err instanceof PrinterError ? err.message : 'Could not reach the printer.',
                        'error',
                    );
                }
            }
            // This till wants paper on every sale, so the dialog is the way to it.
            setShowReceiptModal(true);
            return;
        }

        // 'ask': offer the receipt without stopping the till for it.
        announce(true);
    };

    const [pendingApproval, setPendingApproval] = useState<
        { action: OverrideAction; amount: number; sale: Sale } | null
    >(null);
    const [lastSale, setLastSale] = useState<Sale | null>(null);
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    // Phone number collected at the POS — backend auto-saves it to the customer
    // (find-or-create by phone when no customer is selected).
    const [customerPhone, setCustomerPhone] = useState('');
    // Name typed alongside the number at the till. Saved to Customers on the
    // spot when the shop is online; otherwise it rides on the sale and the
    // server writes the customer when the sale lands.
    const [customerNameInput, setCustomerNameInput] = useState('');
    const [showCustomerPicker, setShowCustomerPicker] = useState(false);
    // Progressive disclosure: 'cart' = building the order, 'payment' = method/charge step,
    // 'confirm' = mobile-money gateway/manual confirmation step.
    const [cartView, setCartView] = useState<'cart' | 'payment' | 'confirm'>('cart');
    // Mobile: cart aside opens as a full-screen sheet
    const [mobileCartOpen, setMobileCartOpen] = useState(false);
    // POS top-level view + menu (Sell, Open bills, Sales History & Refunds)
    // Phones: scrolling the products folds the section row away; a small scroll up brings it back.
    useRoomyChrome('pos');
    const launcher = useLauncherApps(user);
    const [posView, setPosView] = useState<'sell' | 'history' | 'tabs' | 'orders'>(initialView || 'sell');
    // One Orders screen, two kinds: table (QR) orders and online-shop orders.
    const [ordersTab, setOrdersTab] = useState<'table' | 'online'>(
        initialOrdersTab ?? 'table');
    const canSeeOnline = canAccessPage(user?.role, 'orders');
    // Keep the view in sync when the route flips between /pos and /pos/history
    // (same component instance, different prop).
    useEffect(() => { setPosView(initialView || 'sell'); }, [initialView]);

    /**
     * Open bills.
     *
     * The bill a table is drinking against lives on the SERVER, not in this
     * browser, which is the whole point: the waiter who opened Table 4 is not
     * the only person who will add to it or take its money. Held sales (below)
     * stay device-local and stay as they are — they are a different thing, for
     * a shop whose customer has gone back for a forgotten item.
     */
    const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
    const [tabsLoading, setTabsLoading] = useState(false);
    const [tabsError, setTabsError] = useState<string | null>(null);
    /** The bill this cart belongs to, if it came off one. */
    const [activeTab, setActiveTab] = useState<{ id: string; label: string } | null>(null);
    const [savingToTab, setSavingToTab] = useState(false);
    const [billLabelPrompt, setBillLabelPrompt] = useState<string | null>(null);

    const refreshTabs = useCallback(async () => {
        if (!hospitality) return;
        setTabsLoading(true);
        try {
            setOpenTabs(await listTabs('live'));
            setTabsError(null);
        } catch (err: any) {
            // Bills are deliberately online-only (services/tabs.ts explains
            // why), so say so plainly instead of showing an empty floor.
            setTabsError(tabErrorMessage(err, 'Could not load the open bills.'));
        } finally {
            setTabsLoading(false);
        }
    }, [hospitality]);

    // Loaded on arrival and whenever the bills view is opened, so the count on
    // the menu button is honest.
    useEffect(() => { refreshTabs(); }, [refreshTabs]);

    /**
     * Let the till forget the orders it was ringing up, without deciding
     * anything about them on the server. A ref so `resetSale` stays stable.
     */
    const dropOrdersRef = useRef<() => void>(() => { });

    // --- Table orders (QR codes) -----------------------------------------
    //
    // Orders customers send from their phones. Like bills, they are SHARED
    // state that lives on the server, so they are polled rather than cached:
    // a queue showing what was true five minutes ago is a table nobody served.
    //
    // The queue, and every action that moves an order along, belong to one
    // hook. The till page only says what "take it into the cart" means here;
    // what Accept, Decline and Hand back DO is decided in one place, so the
    // alarm, the queue screen and the sale cannot drift apart.
    const queue = useOrderQueue({
        ontoBill: hospitality,
        refreshTabs,
        loadIntoCart: order => loadOrderIntoCart(order),
        showBills: () => setPosView('tabs'),
        storeId: storeSettings?.storeId,
        onScreen: posView === 'orders',
        showToast,
    });
    dropOrdersRef.current = queue.dropFromCart;

    /**
     * Put an accepted order into the cart, with the member attached and their
     * reward already applied.
     *
     * Attaching the customer is what earns them the points they were promised
     * when they signed up: the sale is only attributed if it carries their id.
     * Prices come off the ORDER, not the catalog — they were frozen when the
     * customer tapped send, and that is the figure they agreed to.
     */
    const loadOrderIntoCart = (order: CustomerOrder): boolean => {
        if (cart.length > 0) {
            // The order stays taken: Hand back, on the queue, is the way out.
            showToast('Finish or clear the current sale first.', 'warning');
            return false;
        }
        setCart(order.items.map(line => {
            const product = products.find(pr => pr.id === line.productId);
            const tracks = line.trackStock !== false;
            return {
                productId: line.productId || '',
                name: line.name,
                sku: line.sku || product?.sku || '',
                price: line.price,
                quantity: line.quantity,
                stock: tracks ? (product?.stock ?? line.quantity) : UNCOUNTED_CAP,
                trackStock: tracks,
                unitOfMeasure: (line.unitOfMeasure as 'unit' | 'kg') || product?.unitOfMeasure,
                costPrice: line.costPrice ?? product?.costPrice,
                taxClass: (line.taxClass as CartItem['taxClass']) ?? product?.taxClass,
            } as CartItem;
        }));
        attachMember(order.customerId, order.customerName, order.customerPhone);
        applyOfferDiscount(order.offerDiscountPercent, order.offerLabel);
        setPosView('sell');
        setCartView('cart');
        showToast(`${order.tableLabel} is on the till.`, 'success');
        return true;
    };

    /**
     * Put the member on the sale.
     *
     * By id where the CRM record is already loaded; otherwise by name and
     * number, which the server matches on the last nine digits exactly as the
     * till does — so a customer is never silently given a second record.
     */
    const attachMember = (
        customerId?: string | null,
        name?: string | null,
        phone?: string | null,
    ) => {
        const known = customerId ? customers.find(c => c.id === customerId) : undefined;
        if (known) setSelectedCustomer(known);
        else if (name) setCustomerNameInput(name);
        if (phone) setCustomerPhone(phone);
    };

    /**
     * A reward code the customer is holding.
     *
     * Looked up first, applied as a discount, and only SPENT once the sale
     * exists — so a cashier who checks a code and then abandons the sale has
     * not burnt the customer's code. `rewardCode` carries it to that moment.
     */
    const [rewardCode, setRewardCode] = useState<string | null>(null);
    const [rewardLabel, setRewardLabel] = useState<string | null>(null);
    const [rewardBusy, setRewardBusy] = useState(false);

    const useRewardCode = async (typed: string) => {
        const code = typed.trim();
        if (!code) return;
        setRewardBusy(true);
        try {
            const found = await lookupReward(code);
            if (!found.ok || !found.reward) {
                showToast(found.reason || 'That code cannot be used.', 'warning');
                return;
            }
            // A discount the cashier keyed themselves wins: they are looking at
            // the customer and we are not.
            const keyed = parseFloat(discount) || 0;
            if (keyed > 0) {
                showToast(
                    `${found.reward.code} is good for ${found.reward.discountPercent}% off, `
                    + 'but there is already a discount on this sale. Clear it first.',
                    'warning',
                );
                return;
            }
            setDiscountType('percentage');
            setDiscount(String(found.reward.discountPercent));
            setRewardCode(found.reward.code);
            setRewardLabel(found.reward.label);
            showToast(`${found.reward.discountPercent}% off — ${found.reward.label}.`, 'success');
        } catch (err: any) {
            showToast(err?.message || 'Could not check that code.', 'error');
        } finally {
            setRewardBusy(false);
        }
    };

    const clearRewardCode = () => {
        setRewardCode(null);
        setRewardLabel(null);
        setDiscount('0');
        setDiscountType('amount');
    };

    /** Apply the reward the customer was already shown on their phone. */
    const applyOfferDiscount = (percent?: number | null, label?: string | null) => {
        const pct = Number(percent) || 0;
        if (pct <= 0) return;
        setDiscountType('percentage');
        setDiscount(String(pct));
        showToast(label || `${pct}% off applied.`, 'info');
    };

    useEffect(() => { if (posView === 'tabs') refreshTabs(); }, [posView, refreshTabs]);

    /**
     * Sales rung up with no open till belong to no shift, so they never reach
     * the end-of-day cash report. The till used to live only in the POS menu
     * with nothing asking for it; now the first visit of the day offers to open
     * it (once — "Not now" holds until tomorrow), and the top bar says when
     * it is closed.
     */
    // First-visit popups take turns: tour → receipt setup → open the till.
    // Shown together they stacked three dialogs on a brand-new shop.
    const firstRunBusy = !tourSeen || showReceiptSetup || shouldOfferReceiptSetup(storeSettings);
    useEffect(() => {
        if (posView !== 'sell') return;
        let cancelled = false;
        getCurrentSession().then(current => {
            if (cancelled) return;
            setTillOpen(!!current);
            // Still the tour's or the receipt wizard's turn: ask once they are done.
            if (current || firstRunBusy) return;
            const key = `salepilot.till.notNow.${storeSettings?.storeId || 'store'}`;
            const today = new Date().toDateString();
            let dismissed = false;
            try { dismissed = localStorage.getItem(key) === today; } catch { /* storage off */ }
            if (!dismissed) {
                setTillStartOfDay(true);
                setShowCashDrawer(true);
            }
        }).catch(() => { /* offline — say nothing rather than nag */ });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [posView, storeSettings?.storeId, firstRunBusy]);

    const closeCashDrawer = () => {
        if (tillStartOfDay && !tillOpen && !tillJustOpenedRef.current) {
            try {
                localStorage.setItem(`salepilot.till.notNow.${storeSettings?.storeId || 'store'}`, new Date().toDateString());
            } catch { /* storage off */ }
        }
        tillJustOpenedRef.current = false;
        setTillStartOfDay(false);
        setShowCashDrawer(false);
        // Re-check: the dialog may have opened or closed the till.
        getCurrentSession().then(c => setTillOpen(!!c)).catch(() => {});
    };
    const [posMenuOpen, setPosMenuOpen] = useState(false);
    const [appliedStoreCredit, setAppliedStoreCredit] = useState(0);
    const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('');
    const [cashReceived, setCashReceived] = useState<string>('');
    const [isProcessing, setIsProcessing] = useState(false);
    /** Set before any await in `processTransaction`; see the guard there. */
    const processingRef = useRef(false);
    // Sale date, so a store moving off paper books can enter past sales and have
    // them land in the right day's reports. Defaults to today, every sale.
    const todayStr = useMemo(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }, []);
    const [saleDate, setSaleDate] = useState<string>(todayStr);
    const cashInputRef = useRef<HTMLInputElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    /**
     * Return the caret to the product search box.
     *
     * The search box is where a shift is spent: it is what a USB barcode
     * scanner types into, so anything that leaves it unfocused means the next
     * scan goes nowhere and the cashier has to reach for the mouse first.
     * Deferred a frame so it wins against whatever just closed or re-rendered.
     *
     * Skipped on touch-only tills, where taking focus would raise the on-screen
     * keyboard over the product grid the cashier is actually tapping.
     */
    const focusSearch = useCallback(() => {
        try {
            if (!window.matchMedia('(pointer: fine)').matches) return;
        } catch { /* no matchMedia — fall through and focus */ }
        requestAnimationFrame(() => searchInputRef.current?.focus());
    }, []);

    // Ready to scan or type the moment the till opens, without a click first.
    useEffect(() => {
        if (posView === 'sell') focusSearch();
    }, [posView, focusSearch]);

    const [showHeldPanel, setShowHeldPanel] = useState<boolean>(false);
    const [mobileMoneyNumber, setMobileMoneyNumber] = useState('');
    // Operator transaction ID from the mobile-money SMS. Optional: a tap on the
    // MTN/Airtel tile records the sale without it.
    const [mobileMoneyTxnId, setMobileMoneyTxnId] = useState('');

    // Scan Action State
    const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
    const [verifyingMessage, setVerifyingMessage] = useState('Verifying Payment...');
    const [runTour, setRunTour] = useState(false);
    const [lencoReference, setLencoReference] = useState<string | undefined>(undefined);
    const stopPollingRef = useRef(false);

    // Out-of-Stock Modal State
    const [showOutOfStockModal, setShowOutOfStockModal] = useState(false);
    const [outOfStockProduct, setOutOfStockProduct] = useState<Product | null>(null);

    // Low Stock Alert Modal State
    const [showLowStockAlert, setShowLowStockAlert] = useState(false);
    const [lowStockProduct, setLowStockProduct] = useState<Product | null>(null);

    // Camera barcode scanner (triggered from the search bar)
    const [isCamScannerOpen, setIsCamScannerOpen] = useState(false);

    // External barcode scanner hook — paused while any modal overlapping the POS is open
    const isScannerModalOpen = showOutOfStockModal || showLowStockAlert || isCamScannerOpen || cartView === 'confirm';

    // Premium entitlement: the paid "Accept Mobile Money" add-on. Unlocked only by
    // owning the module — bringing your own Lenco key is NOT enough, so accepting
    // payments through SalePilot is always monetized via the add-on. (The store's
    // own key is still what money settles to; see the checkout flow below.)
    const isGatewayUnlocked = storeSettings.enabledModules?.includes('payment_gateway') ?? false;

    // Stable ref so the scanner callback never becomes stale
    const handleContinuousScanRef = useRef<(barcode: string) => void>(() => { });

    const stableScanCallback = useCallback((barcode: string) => {
        handleContinuousScanRef.current(barcode);
    }, []);

    const { isActive: isExternalScannerActive } = useBarcodeScanner(stableScanCallback, { paused: isScannerModalOpen });

    // Keep the selected tender tied to the store's OWN list: pick the first
    // when nothing is chosen, and re-pick when the current one is no longer
    // offered (renamed or removed in Settings while the till was open).
    // Otherwise the sale records a method the store cannot report on.
    useEffect(() => {
        const allMethods = paymentMethodsOf(storeSettings);
        if (allMethods.length === 0) return;
        const stillOffered = allMethods.some(m => m.name === selectedPaymentMethod);
        if (!stillOffered) setSelectedPaymentMethod(allMethods[0].name);
    }, [storeSettings, selectedPaymentMethod]);

    // Reset cash when payment method changes. The mobile-money fields are not
    // reset here: a tile tap changes the method in the same click that records
    // the sale, and clearCart wipes them once it has gone through.
    useEffect(() => {
        setCashReceived('');
    }, [selectedPaymentMethod]);

    // An empty cart can never be in the payment step, and the mobile sheet should close.
    useEffect(() => {
        if (cart.length === 0) {
            setCartView('cart');
            setMobileCartOpen(false);
        }
    }, [cart.length]);


    const roundQty = useCallback((q: number) => Math.round(q * 1000) / 1000, []);
    const getStepFor = useCallback((uom?: 'unit' | 'kg') => (uom === 'kg' ? 0.1 : 1), []);

    // Feedback for an add, without a toast: the cart line flashes, and a
    // screen reader hears it. A toast on every tap covered the header and
    // queued up behind fast scanning.
    const [lastAdded, setLastAdded] = useState<{ productId: string; tick: number; text: string } | null>(null);
    const markAdded = useCallback((productId: string, text: string) => {
        setLastAdded(prev => ({ productId, text, tick: (prev?.tick || 0) + 1 }));
        try { navigator.vibrate?.(8); } catch { /* not supported */ }
    }, []);

    const addToCart = useCallback((product: Product) => {
        // Adding a product returns us to the cart-building view (hides held list / payment step).
        setCartView('cart');
        const existingItem = cart.find(item => item.productId === product.id);
        const step = getStepFor(product.unitOfMeasure);
        const stockInCart = existingItem ? existingItem.quantity : 0;
        const realStock = typeof (product as any).stock === 'number'
            ? (product as any).stock
            : (parseFloat(String((product as any).stock)) || 0);
        // A made-to-order item has no stock to run out of. The kitchen keeps
        // cooking as long as there are ingredients, and nobody counts steaks
        // between tables — so treating it as a counted good would mean the till
        // refusing to sell food that is plainly available.
        //
        // The cap is a large finite number rather than Infinity because the
        // cart is written to localStorage: JSON turns Infinity into null, and
        // the clamp on reload would then read it as zero and silently empty the
        // line. `stock` keeps the product's real figure either way.
        const unlimited = product.trackStock === false;
        const availableStock = unlimited ? UNCOUNTED_CAP : realStock;

        if (stockInCart + step <= availableStock + 1e-9) {
            if (existingItem) {
                const newQty = Math.min(availableStock, roundQty(existingItem.quantity + step));
                // Option B: Move to top and update quantity
                setCart(prev => [
                    { ...existingItem, quantity: newQty },
                    ...prev.filter(item => item.productId !== product.id)
                ]);
                markAdded(product.id, `${product.name}, ${newQty} in the sale`);
            } else {
                // Prepend new item to the top
                setCart(prev => [
                    {
                        productId: product.id,
                        name: product.name,
                        sku: product.sku,
                        price: product.price,
                        quantity: step,
                        stock: availableStock,
                        // Carried on the line so the clamp survives a reload:
                        // the cart is restored from localStorage without the
                        // product beside it.
                        trackStock: !unlimited,
                        unitOfMeasure: product.unitOfMeasure,
                        costPrice: product.costPrice,
                        taxClass: product.taxClass,
                    },
                    ...prev
                ]);
                markAdded(product.id, `${product.name} added`);
            }
        } else {
            // Show out-of-stock modal instead of just snackbar
            setOutOfStockProduct(product);
            setShowOutOfStockModal(true);
        }
    }, [cart, getStepFor, roundQty, markAdded]);

    /**
     * Take a line off the sale, with a way back.
     *
     * A wrong tap on a busy till used to mean re-finding the product and
     * re-entering the quantity in front of the customer. The line is restored
     * to the position it held, not appended, so a cart the cashier is reading
     * off does not reshuffle under them.
     */
    const removeFromCart = useCallback((productId: string) => {
        const index = cart.findIndex(item => item.productId === productId);
        if (index === -1) return;
        const item = cart[index];

        setCart(prev => prev.filter(p => p.productId !== productId));
        showToast(`Removed "${item.name}"`, 'info', {
            action: {
                label: 'Undo',
                onClick: () => setCart(prev =>
                    restoreAt(prev, item, index, p => p.productId === productId)),
            },
        });
    }, [cart, showToast]);

    const updateQuantity = useCallback((productId: string, newQuantity: number) => {
        const itemToUpdate = cart.find(item => item.productId === productId);
        if (!itemToUpdate) return;

        // A made-to-order line has no ceiling to hit.
        const ceiling = itemToUpdate.trackStock === false ? UNCOUNTED_CAP : itemToUpdate.stock;
        const clamped = Math.max(0, Math.min(ceiling, roundQty(newQuantity)));

        // Counting a line down to zero is a removal, so it goes through the same
        // path — and gets the same Undo.
        if (clamped <= 0) {
            removeFromCart(productId);
            return;
        }
        if (clamped > ceiling + 1e-9) {
            showToast(`Cannot exceed available stock of ${itemToUpdate.stock}`, 'error');
            return;
        }
        setCart(prev => prev.map(item => item.productId === productId
            ? { ...item, quantity: clamped }
            : item));
    }, [cart, roundQty, removeFromCart, showToast]);

    /** Empty the till for the next customer, without announcing it. */
    const resetSale = useCallback(() => {
        setCart([]);
        setDiscount('0');
        setDiscountType('amount');
        setRewardCode(null);
        setRewardLabel(null);
        setSelectedCustomer(null);
        setCustomerPhone('');
        setCustomerNameInput('');
        setAppliedStoreCredit(0);
        setCashReceived('');
        setMobileMoneyNumber('');
        setMobileMoneyTxnId('');
        setActiveTab(null);
        // The orders stay accepted on the server: a cleared till is not a
        // decision about them, and the queue offers "Hand back" for that. Read
        // through a ref because the queue is declared further down the file.
        dropOrdersRef.current();
    }, []);

    // --- Open bills ------------------------------------------------------

    /**
     * Put what's in the cart onto a bill and clear the till.
     *
     * This is the move a restaurant makes constantly: the order is taken, it
     * goes on the table's bill, and the waiter walks away to the next table.
     * Adding to the bill the cart came from needs no name; a fresh bill asks
     * for one.
     */
    const saveCartToBill = async (label?: string) => {
        if (cart.length === 0) {
            showToast('Nothing to put on a bill yet.', 'warning');
            return;
        }
        const lines = cart.map(i => ({ productId: i.productId, quantity: i.quantity }));
        setSavingToTab(true);
        try {
            const tab = activeTab
                ? await addToTab(activeTab.id, lines)
                : await openTab({ label: (label || '').trim(), items: lines });
            setBillLabelPrompt(null);
            resetSale();
            await refreshTabs();
            showToast(`Saved to ${tab.label}.`, 'success');
        } catch (err: any) {
            showToast(tabErrorMessage(err, 'Could not save to the bill.'), 'error');
        } finally {
            setSavingToTab(false);
        }
    };

    /**
     * Bring a bill back to the till to add to it or settle it.
     *
     * Prices come off the BILL, not the catalog: the line was frozen when it
     * was ordered, so a menu reprice since then doesn't change what this table
     * is charged. Only the stock figure is read fresh, since that is the one
     * thing that genuinely moved.
     */
    const recallBill = (tab: OpenTab) => {
        if (cart.length > 0) {
            showToast('Finish or clear the current sale first.', 'warning');
            return;
        }
        if (tab.status !== 'open') {
            showToast('Another till is taking payment for this bill.', 'warning');
            return;
        }
        setCart(tab.items.map(line => {
            const product = products.find(p => p.id === line.productId);
            const tracks = line.trackStock !== false;
            return {
                productId: line.productId || '',
                name: line.name,
                sku: line.sku || product?.sku || '',
                price: line.price,
                quantity: line.quantity,
                stock: tracks ? (product?.stock ?? line.quantity) : UNCOUNTED_CAP,
                trackStock: tracks,
                unitOfMeasure: (line.unitOfMeasure as 'unit' | 'kg') || product?.unitOfMeasure,
                costPrice: line.costPrice ?? product?.costPrice,
                taxClass: (line.taxClass as CartItem['taxClass']) ?? product?.taxClass,
            } as CartItem;
        }));
        setActiveTab({ id: tab.id, label: tab.label });
        // A bill opened from a table order knows whose it is. Carrying the
        // member onto the sale is what earns them the points they signed up
        // for, and carrying the reward means the cashier does not have to be
        // told about it by the customer.
        attachMember(tab.customerId);
        applyOfferDiscount(tab.offerDiscountPercent, tab.offerLabel);
        setPosView('sell');
        setCartView('cart');
        showToast(`${tab.label} is on the till.`, 'success');
    };

    /**
     * Print the bill — what is owed, before any money changes hands.
     *
     * A restaurant's two-step: the table asks for the bill, reads it, then
     * pays. Printing the paid receipt at that point would be a receipt for a
     * payment that hasn't happened.
     */
    const printBill = async (tab: OpenTab) => {
        try {
            await printBytes(buildBillBytes(tab, storeSettings, { paperWidth: getPaperWidth() }));
            showToast(`Bill printed for ${tab.label}.`, 'success');
        } catch (err: any) {
            showToast(err?.message || 'Could not print the bill.', 'error');
        }
    };

    const voidBill = async (tab: OpenTab, reason: string) => {
        try {
            await voidTab(tab.id, reason);
            if (activeTab?.id === tab.id) setActiveTab(null);
            await refreshTabs();
            showToast(`${tab.label} written off.`, 'info');
        } catch (err: any) {
            showToast(tabErrorMessage(err, 'Could not write that bill off.'), 'error');
        }
    };

    /**
     * Keep the cart and held sales on this device, per shop, so a refresh, a
     * crash or a flat battery doesn't lose a customer's basket.
     */
    const posKey = `salepilot.pos.${storeSettings?.storeId || 'store'}`;
    const posLoadedRef = useRef<string | null>(null);
    useEffect(() => {
        if (posLoadedRef.current === posKey) return;
        posLoadedRef.current = posKey;
        try {
            const saved = JSON.parse(localStorage.getItem(posKey) || 'null');
            if (!saved) return;
            if (Array.isArray(saved.held)) setHeldSales(saved.held.filter((h: any) => Array.isArray(h?.cart)));
            if (Array.isArray(saved.cart) && saved.cart.length) {
                setCart(saved.cart);
                setDiscount(saved.discount || '0');
                setDiscountType(saved.discountType || 'amount');
                setSelectedCustomer(saved.customer || null);
                setCustomerPhone(saved.phone || '');
                setCustomerNameInput(saved.name || '');
            }
        } catch { /* storage off or corrupt: start empty */ }
    }, [posKey]);
    useEffect(() => {
        if (posLoadedRef.current !== posKey) return;
        try {
            localStorage.setItem(posKey, JSON.stringify({ cart, discount, discountType, customer: selectedCustomer, phone: customerPhone, name: customerNameInput, held: heldSales }));
        } catch { /* storage full or off */ }
    }, [posKey, cart, discount, discountType, selectedCustomer, customerPhone, customerNameInput, heldSales]);

    const clearCart = useCallback(() => {
        if (cart.length === 0) return;
        resetSale();
        showToast('Cart cleared', 'info');
    }, [cart.length, resetSale]);

    const handleHoldSale = () => {
        if (cart.length === 0) return;
        setHeldSales([...heldSales, { cart, discount, discountType, customer: selectedCustomer, phone: customerPhone, name: customerNameInput, heldAt: new Date().toISOString() }]);
        resetSale();
        showToast('Sale held for later', 'info');
    };

    const handleRecallSale = (index: number) => {
        if (cart.length > 0) {
            showToast("Please complete or hold current sale first", 'error');
            return;
        }
        const h = heldSales[index];
        setCart(h.cart);
        setDiscount(h.discount || '0');
        setDiscountType(h.discountType || 'amount');
        setSelectedCustomer(h.customer);
        setCustomerPhone(h.phone || '');
        setCustomerNameInput(h.name || '');
        setHeldSales(heldSales.filter((_, i) => i !== index));
        showToast(h.customer ? `${h.customer.name}'s sale is back` : `Held sale #${index + 1} recalled`, 'success');
    };

    /**
     * The menu sections shown as tabs, in the order the owner arranged them.
     *
     * Only sections that actually have something sellable in them: a tab that
     * opens onto an empty grid is a dead end, and a menu accumulates sections
     * for things that are off today.
     */
    const menuSections = useMemo(() => {
        if (!hospitality) return [];
        const sellable = new Set(
            products
                .filter(p => p.status === 'active' && Number(p.price) > 0 && p.categoryId)
                .map(p => p.categoryId as string),
        );
        return sortSections(categories).filter(c => !c.isHidden && sellable.has(c.id));
    }, [hospitality, products, categories]);

    // A section the owner hid, or deleted, must not keep filtering the grid.
    useEffect(() => {
        if (!hospitality || activeCategory === 'All Items') return;
        if (!menuSections.some(c => c.name === activeCategory)) setActiveCategory('All Items');
    }, [hospitality, activeCategory, menuSections]);

    const filteredProducts = useMemo(() => {
        const term = searchTerm.toLowerCase();
        const catObj = activeCategory !== 'All Items'
            ? categories.find(c => c.name === activeCategory)
            : undefined;
        // Sections the owner has taken off the till (a seasonal menu, a kitchen
        // that is closed). Searching still finds the item, so a regular's
        // "the usual" can be rung up — it is just not browsable.
        const hiddenSectionIds = hospitality
            ? new Set(categories.filter(c => c.isHidden).map(c => c.id))
            : null;

        return products.filter(p => {
            if (p.status !== 'active') return false;
            if (hiddenSectionIds && !term && p.categoryId && hiddenSectionIds.has(p.categoryId)) return false;
            // Products recorded but not yet priced are catalogue entries, not
            // sellable goods — keep them off the register until they're priced,
            // so nothing can be rung up for nothing.
            if (!(Number(p.price) > 0)) return false;
            if (activeCategory !== 'All Items' && (!catObj || (p as any).categoryId !== catObj.id)) return false;
            if (!term) return true;
            return (
                p.name.toLowerCase().includes(term) ||
                (p.sku && p.sku.toLowerCase().includes(term)) ||
                (p.barcode && p.barcode.toLowerCase().includes(term))
            );
        });
    }, [products, searchTerm, activeCategory, categories, hospitality]);

    /**
     * How many product cards the grid will actually build.
     *
     * The catalog is fetched whole and every match becomes a real card, so a
     * store on the Unlimited Products add-on can ask the register to lay out
     * thousands of them on each keystroke. Nobody shops a grid that long — past
     * a screenful or two the answer is a narrower search — so the render stops
     * at a sane number and says how many were left out.
     */
    const visibleProducts = useMemo(
        () => filteredProducts.slice(0, POS_GRID_LIMIT),
        [filteredProducts],
    );
    const hiddenProductCount = filteredProducts.length - visibleProducts.length;

    /**
     * What Enter in the search box rings up: an exact barcode or SKU first
     * (a typed code is meant precisely), else the only product left.
     * Null when Enter would be a guess — two or more matches.
     */
    const searchPick = useMemo<Product | null>(() => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return null;
        const exact = products.find(p => p.status === 'active' && Number(p.price) > 0 && (
            (p.barcode && p.barcode.toLowerCase() === term) || (p.sku && p.sku.toLowerCase() === term)));
        if (exact) return exact;
        return filteredProducts.length === 1 ? filteredProducts[0] : null;
    }, [searchTerm, products, filteredProducts]);

    const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && !e.ctrlKey) {
            if (!searchPick) return;
            e.preventDefault();
            addToCart(searchPick);
            setSearchTerm('');     // ready for the next item at once
        } else if (e.key === 'Escape' && searchTerm) {
            e.preventDefault();
            setSearchTerm('');
        }
    };

    const handleContinuousScan = useCallback(async (decodedText: string) => {
        const trimmed = decodedText.trim();

        /*
         * A membership card, not a bottle of beer.
         *
         * The card a member downloads from the table menu carries a prefixed
         * payload so the till can tell the two apart on sight, before it goes
         * looking for a product that was never going to be there. All it holds
         * is the number the till already matches people on — scanning it is
         * the same as a cashier typing it, only right first time.
         */
        if (trimmed.startsWith(MEMBER_SCAN_PREFIX)) {
            const digits = trimmed.slice(MEMBER_SCAN_PREFIX.length).replace(/\D/g, '');
            if (digits.length < 7) {
                showToast('That card could not be read. Key the number in instead.', 'warning');
                return;
            }
            // By the last nine digits, exactly as the server matches: a number
            // saved as 0977… and one saved as +260977… are one person.
            const tail = digits.slice(-9);
            const known = customers.find(c => (c.phone || '').replace(/\D/g, '').slice(-9) === tail);
            attachMember(known?.id ?? null, known?.name ?? null, known?.phone || digits);
            showToast(
                known ? `${known.name} is on this sale.` : 'Member added to this sale.',
                'success',
            );
            return;
        }

        const product = products.find(p =>
            p.status === 'active' &&
            (p.barcode === trimmed || p.sku === trimmed)
        );
        if (product && !(Number(product.price) > 0)) {
            // Scanned something we already know about but haven't priced. Say so
            // rather than falling through to an external lookup that would offer
            // to add it a second time.
            showToast(`${product.name} has no selling price yet. Set a price in Inventory before selling it.`, 'info');
            return;
        }
        if (product) {
            addToCart(product);
            // Modal popup removed for seamless continuous scanning
        } else {
            // Try external lookup
            try {
                // Check if we already have this product in local state to avoid re-fetching if just added (though products prop should update)
                const response = await api.get<any>(`/products/external-lookup/${trimmed}`);
                if (response) {
                    // Hand the looked-up details to the single Add Product form
                    // (/inv/items) instead of a POS-local duplicate form.
                    setPendingNewProduct({
                        ...response,
                        stock: 0,
                        price: 0,
                        costPrice: 0,
                        categoryId: undefined
                    });
                    showToast('Product found online! Confirm details to add it.', 'success');
                    navigate('/inv/items');
                } else {
                    showToast('No product found for scanned code', 'error');
                }
            } catch (err: any) {
                // 404 from backend means not found externally either
                if (err.message && err.message.includes('404')) {
                    showToast('No product found locally or online', 'error');
                } else {
                    showToast('No product found for scanned code', 'error');
                }
            }
        }
    }, [products, addToCart, showToast, customers]);

    // Keep ref current so stableScanCallback always delegates to latest handleContinuousScan
    useEffect(() => {
        handleContinuousScanRef.current = handleContinuousScan;
    }, [handleContinuousScan]);

    // Totals come from the shared tax engine rather than one rate on the
    // subtotal: a basket mixing zero-rated staples with standard-rated goods
    // is taxed line by line. `utils/tax.ts` mirrors the server's copy, so what
    // the customer is quoted here is what the server will charge.
    const { subtotal, discountAmount, taxAmount, total, totalBeforeCredit, finalAppliedCredit } = useMemo(() => {
        const grossSubtotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
        const discountValue = parseFloat(discount) || 0;
        const entered = discountType === 'percentage'
            ? grossSubtotal * (discountValue / 100)
            : discountValue;

        const result = computeTax(
            cart.map(item => ({
                price: item.price,
                quantity: item.quantity,
                taxClass: toTaxClass((item as any).taxClass),
            })),
            entered,
            {
                standardRatePct: storeSettings.taxRate,
                pricesIncludeTax: storeSettings.pricesIncludeTax === true,
            },
        );

        const totalBeforeCredit = result.total;
        const finalAppliedCredit = Math.min(appliedStoreCredit, totalBeforeCredit);
        return {
            // Ex-tax, so the figure sent to the server is the one it stores.
            subtotal: result.subtotal,
            discountAmount: result.discount,
            taxAmount: result.tax,
            total: totalBeforeCredit - finalAppliedCredit,
            totalBeforeCredit,
            finalAppliedCredit,
        };
    }, [cart, discount, discountType, appliedStoreCredit, storeSettings.taxRate, storeSettings.pricesIncludeTax]);

    // Cash-ness comes from the store's configured method (matched by id), so
    // renaming "CASH" in Settings doesn't silently remove the cash-received box
    // and its change calculation.
    const isCashMethod = useMemo(
        () => isCashTender(selectedPaymentMethod, storeSettings),
        [selectedPaymentMethod, storeSettings]
    );
    const cashReceivedNumber = useMemo(() => parseFloat(cashReceived || '0') || 0, [cashReceived]);
    const changeDue = useMemo(() => Math.max(0, cashReceivedNumber - total), [cashReceivedNumber, total]);

    // Keyboard shortcuts
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            // Every shortcut here is Ctrl-modified, so they are safe to honour
            // while the cashier is typing — and they have to be. The caret
            // lives in the search box or the cash field for most of a sale, so
            // bailing out on any focused input meant Ctrl+Enter almost never
            // reached this handler at the moment it was wanted.
            if (!e.ctrlKey) {
                // "/" jumps to search from anywhere that isn't a text field —
                // the web convention, and one key instead of a mouse trip.
                const t = e.target as HTMLElement | null;
                const typing = !!t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
                if (e.key === '/' && !typing && posView === 'sell') {
                    e.preventDefault();
                    searchInputRef.current?.focus();
                }
                return;
            }

            if (e.key === 'Enter' && cart.length > 0 && total >= 0 && (!isCashMethod || cashReceivedNumber >= total)) {
                e.preventDefault();
                processTransaction('paid');
            } else if (e.key.toLowerCase() === 'h' && cart.length > 0) {
                e.preventDefault();
                handleHoldSale();
            } else if (e.key.toLowerCase() === 'i' && cart.length > 0 && total >= 0 && selectedCustomer) {
                e.preventDefault();
                processTransaction('invoice');
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [cart.length, total, isCashMethod, cashReceivedNumber, selectedCustomer, posView]);

    const handleApplyStoreCredit = () => {
        if (finalAppliedCredit > 0) {
            setAppliedStoreCredit(0);
            showToast('Store credit removed', 'info');
        } else {
            const customerCredit = selectedCustomer?.storeCredit || 0;
            const creditToApply = Math.min(totalBeforeCredit, customerCredit);
            setAppliedStoreCredit(creditToApply);
            showToast(`${formatCurrency(creditToApply, storeSettings)} store credit applied`, 'success');
        }
    };

    /**
     * Record the sale.
     *
     * `tender` is what the cashier tapped on the payment step — the method and,
     * for cash, the amount handed over. It is passed in rather than read from
     * state because the tap that picks the tender is the same tap that
     * completes the sale, before any state update has rendered. Without it the
     * till's current selection is used (Ctrl+Enter, the typed-cash path, the
     * mobile-money gateway callbacks).
     */
    const processTransaction = async (
        type: 'paid' | 'invoice',
        reference?: string,
        tender?: { method: string; cashReceived?: number },
    ) => {
        if (cart.length === 0) {
            showToast('Cart is empty', 'error');
            return;
        }

        // The ref is what actually holds the line. `isProcessing` is state, so
        // the copy this closure captured is still false for a second click that
        // lands before React re-renders — and this one finalises a sale.
        if (isProcessing || processingRef.current) return;
        processingRef.current = true;

        const method = tender?.method ?? selectedPaymentMethod;
        const isCash = isCashTender(method, storeSettings);
        // A tapped cash tile with no amount means exact cash.
        const cashGiven = tender
            ? (tender.cashReceived ?? total)
            : cashReceivedNumber;
        if (type === 'paid' && isCash && cashGiven < total) {
            showToast('Cash received is less than the total', 'error');
            return;
        }
        const change = isCash ? Math.max(0, cashGiven - total) : 0;
        if (tender) setSelectedPaymentMethod(tender.method);
        // Declared out here so the catch can hold it while a manager is asked.
        let saleData: Partial<Sale> | undefined;
        setIsProcessing(true);

        try {
            // A backdated sale is stamped at midday on the chosen date: far
            // enough from either midnight that the store's local day and the
            // stored UTC instant can't land on different dates.
            const saleTimestamp = (!saleDate || saleDate === todayStr)
                ? new Date().toISOString()
                : new Date(`${saleDate}T12:00:00`).toISOString();

            const baseSaleData = {
                timestamp: saleTimestamp,
                cart: cart.map(item => ({ ...item, returnedQuantity: 0 })),
                total,
                subtotal,
                tax: taxAmount,
                discount: discountAmount,
                storeCreditUsed: finalAppliedCredit,
                customerId: selectedCustomer?.id,
                // A name typed at the till but not yet saved (offline, or the
                // save was refused) still travels with the sale, so the
                // customer the server writes carries the name the cashier was
                // given rather than "Customer 09…".
                customerName: selectedCustomer?.name || customerNameInput.trim() || undefined,
                // Collected number wins; fall back to the mobile-money number so
                // gateway payments auto-capture the customer's phone too.
                customerPhone: (customerPhone.trim() || mobileMoneyNumber.trim()) || undefined,
                attendedBy: user?.name,
                refundStatus: 'none' as const,
                cashReceived: isCash ? cashGiven : undefined,
                changeDue: isCash ? change : undefined,
                // Which bill this came off, frozen onto the sale so the receipt
                // and the sales history still say "Table 4" long after the bill
                // itself has been settled and put away.
                tabLabel: activeTab?.label,
            };

            saleData = {} as Partial<Sale>;

            if (type === 'invoice') {
                // Terms run from the sale date, so a backdated invoice is
                // already the right number of days into its 30.
                const dueDate = new Date(saleTimestamp);
                dueDate.setDate(dueDate.getDate() + 30);
                saleData = {
                    ...baseSaleData,
                    paymentStatus: 'unpaid',
                    amountPaid: 0,
                    dueDate: dueDate.toISOString(),
                    payments: [],
                };
            } else {
                // Mobile money is recorded on the tap, like any other tender: the
                // customer has sent it to the store's own till. The operator's
                // transaction ID goes on the sale when the cashier typed one
                // (More options); otherwise it is stamped MANUAL- so it can be
                // matched up later. The automated Lenco prompt is still offered
                // from More options and arrives here with its own reference.
                if (!reference && isMobileMoneyMethod(method)) {
                    reference = manualMobileMoneyReference(mobileMoneyTxnId);
                }

                saleData = {
                    ...baseSaleData,
                    paymentStatus: 'paid',
                    amountPaid: total,
                    payments: [{
                        amount: total,
                        method,
                        id: Date.now().toString(),
                        date: saleTimestamp,
                        reference: reference
                    } as Payment]
                };
            }

            await submitSale(saleData as Sale, type);
        } catch (error) {
            // Refused for want of a manager rather than broken: hold the sale
            // and ask, instead of telling the cashier to try again at something
            // that will refuse them identically.
            const needed = overrideRequestFrom(error);
            if (needed && saleData) {
                setPendingApproval({ ...needed, sale: saleData as Sale });
                return;
            }
            console.error('Transaction failed:', error);
            showToast('Transaction failed. Please try again.', 'error');
        } finally {
            processingRef.current = false;
            setIsProcessing(false);
        }
    };

    const handleLencoVerification = useCallback(async (reference: string, retries: number = 0) => {
        if (retries === 0) {
            setIsVerifyingPayment(true);
            setVerifyingMessage('Initiating verification...');
            stopPollingRef.current = false;
        }

        if (stopPollingRef.current) {
            console.log('Verification stopped by user');
            return;
        }

        try {
            console.log(`Verifying Lenco payment (attempt ${retries + 1}):`, reference);
            const verificationResult = await api.post<any>('/payments/lenco/verify', { reference });

            if (verificationResult.status) {
                if (verificationResult.pending) {
                    if (retries < 20) { // Poll for ~1 minute (3s * 20)
                        setVerifyingMessage(verificationResult.message || 'Waiting for confirmation...');
                        console.log('Payment still pending, retrying in 3s...');
                        setTimeout(() => handleLencoVerification(reference, retries + 1), 3000);
                    } else {
                        showToast('Payment confirmation timed out. Please check your transaction history later.', 'warning');
                        setIsVerifyingPayment(false);
                    }
                } else {
                    setVerifyingMessage('Payment verified!');
                    showToast('Payment verified successfully!', 'success');
                    setIsVerifyingPayment(false);
                    processTransaction('paid', reference);
                }
            } else {
                showToast(verificationResult.message || 'Payment verification failed', 'error');
                setIsVerifyingPayment(false);
            }
        } catch (err: any) {
            console.error('Lenco verification error:', err);
            showToast('Failed to verify payment. Please contact support.', 'error');
            setIsVerifyingPayment(false);
        }
    }, [processTransaction, showToast]);

    // Manual confirmation from the prompt step — the store collected on its own till.
    const handleManualMobileMoneyConfirm = (manualRef?: string) => {
        processTransaction('paid', manualMobileMoneyReference(manualRef));
    };

    /** Open the automated Lenco prompt step for a mobile-money tender. */
    const openPaymentPrompt = (method: string) => {
        setSelectedPaymentMethod(method);
        setLencoReference(storeSettings.lencoPublicKey ? `SP-${Date.now()}` : undefined);
        setCartView('confirm');
    };

    const handleCancelVerification = async () => {
        if (!lencoReference) return;

        try {
            stopPollingRef.current = true;
            setIsVerifyingPayment(false);
            showToast('Cancelling transaction...', 'info');

            const response = await api.post<any>('/payments/lenco/cancel', { reference: lencoReference });
            if (response.status) {
                showToast('Transaction cancelled successfully. If a USSD prompt appears on your phone, please decline it manually.', 'success');
            } else {
                showToast(response.message || 'Error notifying backend of cancellation', 'warning');
            }
        } catch (err) {
            console.error('Error cancelling Lenco verification:', err);
            // Even if the API call fails, we've already stopped UI polling
        }
    };

    /* The till's places, always one tap away in the header (they used to hide
       in the menu among printer and scanner settings). */
    type PosView = typeof posView;
    const showOrders = queue.enabled || queue.pendingCount > 0 || canSeeOnline;
    const viewItems: SubNavItem<PosView>[] = [
        { id: 'sell', label: 'Till', icon: 'point_of_sale' },
        ...(hospitality ? [{ id: 'tabs' as PosView, label: `Open ${billNoun.many}`, icon: 'table_restaurant', count: openTabs.length }] : []),
        ...(showOrders ? [{ id: 'orders' as PosView, label: 'Orders', icon: 'receipt', count: queue.pendingCount }] : []),
        { id: 'history', label: 'History', icon: 'receipt_long' },
        // Apps that live inside the till (Quotes & invoices…). The desktop
        // sidebar lists them under Till; on a phone that sidebar is gone, so
        // they ride at the end of this row, as in every other app.
        ...(launcher.inside.get('pos') || []).map(a => ({
            id: `go-${a.route}` as PosView,
            label: a.shortName || a.name,
            icon: a.iconName,
            phoneOnly: true,
            onClick: () => navigate(`/${a.route}`),
        })),
    ];
    const goView = (v: PosView) => {
        if (v === 'orders' && !queue.enabled && queue.pendingCount === 0) setOrdersTab('online');
        if (v !== 'sell') setMobileCartOpen(false);
        setPosView(v);
    };

    return (
        <div className="sale">
            {/* Announces each add to screen readers (the visual cue is the cart flash). */}
            <span className="sr-only" role="status" aria-live="polite">{lastAdded ? `${lastAdded.text}.` : ''}</span>
            {/* ── Top bar ── */}
            <header className="sale__topbar">
                <AppSwitcher user={user} currentRoute="pos" triggerClassName="sale__menu" />
                <div className="sale__brand">
                    <img src={Logo} alt="SalePilot" className="sale__brand-logo" />
                    <h1 className="sale__title sr-only">{posView === 'history' ? 'Sales History' : 'Till'}</h1>
                </div>

                <div className="sale__views">
                    <SubNav items={viewItems} value={posView} onChange={goView} ariaLabel="Till sections" sticky={false} className="sp-subnav--flush" />
                </div>

                <div className="sale__topactions">
                    <SyncStatusPill />

                    {posView === 'sell' && tillOpen === false && (
                        <button
                            type="button"
                            className="sale__scanbadge"
                            style={{ cursor: 'pointer', border: 'none', background: 'var(--v2-color-accent-soft, #ffdbc9)', color: '#7a2e00' }}
                            onClick={() => { setTillStartOfDay(false); setShowCashDrawer(true); }}
                            title="Sales made now won't appear in the end-of-day cash report"
                        >
                            <PosIcon name="point_of_sale" size={16} /> Till closed · Open
                        </button>
                    )}

                    {isExternalScannerActive && (
                        <span className="sale__scanbadge" title="External barcode scanner is active">
                            <span className="sale__scanbadge-dot" />
                            Scanner Active
                        </span>
                    )}


                    {/* Parked sales, visible at a glance instead of only as a menu badge. */}
                    {heldSales.length > 0 && (
                        <button type="button" className="sale__heldchip" onClick={() => setShowHeldPanel(true)} aria-label={`Held sales: ${heldSales.length}`}>
                            <PosIcon name="history" size={18} />
                            <span className="sale__heldchip-label">Held</span>
                            <span className="sale__heldchip-count">{heldSales.length}</span>
                        </button>
                    )}

                    {/* Tools menu — the places are tabs now; this holds the rest. */}
                    <div className="sale__menuwrap">
                        <button
                            type="button"
                            id="pos-menu-btn"
                            className="sale__iconbtn sale__menubtn"
                            aria-label="Open till tools menu"
                            aria-haspopup="menu"
                            aria-expanded={posMenuOpen}
                            onClick={() => setPosMenuOpen(v => !v)}
                        >
                            <PosIcon name="menu" size={22} />
                        </button>
                        {posMenuOpen && (
                            <>
                                <div className="sale__menu-backdrop" onClick={() => setPosMenuOpen(false)} />
                                <div className="sale__menu-pop" role="menu">
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="sale__menu-item"
                                        onClick={() => { setShowHeldPanel(true); setPosMenuOpen(false); }}
                                    >
                                        <PosIcon name="history" size={20} />
                                        Held Sales
                                        {heldSales.length > 0 && <span className="sale__menu-count">{heldSales.length}</span>}
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="sale__menu-item"
                                        onClick={() => { setRunTour(true); setPosMenuOpen(false); }}
                                    >
                                        <PosIcon name="help" size={20} />
                                        Till tour
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="sale__menu-item"
                                        onClick={() => { setShowReceiptSetup(true); setPosMenuOpen(false); }}
                                    >
                                        <PosIcon name="receipt" size={20} />
                                        Receipt Details
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="sale__menu-item"
                                        onClick={() => { setShowPrinterSettings(true); setPosMenuOpen(false); }}
                                    >
                                        <PosIcon name="print" size={20} />
                                        Receipt Printer
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="sale__menu-item"
                                        onClick={() => { setShowScannerSettings(true); setPosMenuOpen(false); }}
                                    >
                                        <PosIcon name="barcode_scanner" size={20} />
                                        Barcode Scanner
                                    </button>
                                    {/* The way back to a receipt when this till is set to print
                                        silently or skip the dialog — so the quiet modes never
                                        mean a customer cannot be given their receipt. */}
                                    {lastSale && (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="sale__menu-item"
                                            onClick={() => { setShowReceiptModal(true); setPosMenuOpen(false); }}
                                        >
                                            <PosIcon name="receipt_long" size={20} />
                                            Last Receipt
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="sale__menu-item"
                                        onClick={() => { setShowCashDrawer(true); setPosMenuOpen(false); }}
                                    >
                                        <PosIcon name="point_of_sale" size={20} />
                                        Cash Drawer
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="sale__menu-item"
                                        onClick={() => { setShowSwitchCashier(true); setPosMenuOpen(false); }}
                                    >
                                        <PosIcon name="switch_account" size={20} />
                                        Switch cashier
                                    </button>
                                    <div className="sale__menu-sep" />

                                    {onLogout && (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="sale__menu-item"
                                            onClick={() => { onLogout(); setPosMenuOpen(false); }}
                                        >
                                            <PosIcon name="logout" size={20} />
                                            Logout
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                </div>

                {posView === 'sell' && (
                    <div className="sale__search">
                        <PosIcon name="search" size={20} className="sale__search-icon" />
                        <input
                            ref={searchInputRef}
                            id="pos-search"
                            type="text"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            onKeyDown={onSearchKeyDown}
                            placeholder="Search products or scan barcode"
                            aria-label="Search products"
                            aria-describedby={searchPick ? 'pos-search-hint' : undefined}
                            enterKeyHint="go"
                            autoComplete="off"
                        />
                        {/* Says what Enter will do before you press it. */}
                        {searchPick && (
                            <span id="pos-search-hint" className="sale__search-hint" aria-live="polite">
                                <kbd>↵</kbd> add {searchPick.name}
                            </span>
                        )}
                        <div className="sale__search-actions">
                            {searchTerm && (
                                <button
                                    type="button"
                                    className="sale__search-clear"
                                    aria-label="Clear search"
                                    onClick={() => { setSearchTerm(''); searchInputRef.current?.focus(); }}
                                >
                                    <PosIcon name="close" size={16} />
                                </button>
                            )}
                            <button
                                type="button"
                                className="sale__search-scan"
                                aria-label="Scan barcode"
                                onClick={() => setIsCamScannerOpen(true)}
                            >
                                <PosIcon name="barcode_scanner" size={20} />
                            </button>
                        </div>
                    </div>
                )}
            </header>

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
            ) : posView === 'orders' ? (
                <div className="flex flex-col h-full min-h-0">
                    {canSeeOnline && (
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
                        {ordersTab === 'online' && canSeeOnline ? (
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
                    <main className="sale__browse">
                        {/* Menu sections, in the order the owner arranged them.
                            A restaurant till is navigated by section, not by
                            typing a dish name. A shop has no sections and this
                            strip never renders. */}
                        {hospitality && menuSections.length > 0 && (
                            <div className="sale__sections" role="tablist" aria-label="Menu sections">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeCategory === 'All Items'}
                                    className={`sale__section${activeCategory === 'All Items' ? ' sale__section--active' : ''}`}
                                    onClick={() => setActiveCategory('All Items')}
                                >
                                    All
                                </button>
                                {menuSections.map(c => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={activeCategory === c.name}
                                        className={`sale__section${activeCategory === c.name ? ' sale__section--active' : ''}`}
                                        onClick={() => setActiveCategory(c.name)}
                                    >
                                        {c.name}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="sale__grid" id="pos-product-list" role="region" aria-label="Product catalog">
                            {isLoading ? (
                                Array.from({ length: 10 }).map((_, i) => (
                                    <div key={i} className="prodcard" style={{ height: 210, opacity: 0.4, pointerEvents: 'none' }} />
                                ))
                            ) : filteredProducts.length === 0 ? (
                                products.length === 0 && !searchTerm ? (
                                    /* First run: nothing to sell yet — guide, don't dead-end. */
                                    <div className="sale__empty">
                                        <PosIcon name="inventory_2" size={40} />
                                        <p style={{ fontWeight: 700 }}>Add products to start selling</p>
                                        <p style={{ marginTop: 4 }}>Your catalog is empty. Add your first product and it will appear here, ready to ring up.</p>
                                        <button
                                            type="button"
                                            className="v2-btn v2-btn--primary"
                                            style={{ marginTop: 16, minHeight: 48 }}
                                            onClick={() => navigate('/inv/items')}
                                        >
                                            <PosIcon name="add" size={20} /> Add your first product
                                        </button>
                                    </div>
                                ) : (
                                    <div className="sale__empty">
                                        <PosIcon name="search_off" size={40} />
                                        <p>
                                            {searchTerm
                                                ? `No products match “${searchTerm}”.`
                                                : 'No active products in this category yet.'}
                                        </p>
                                    </div>
                                )
                            ) : (
                                visibleProducts.map(product => {
                                    const cartItem = cart.find(item => item.productId === product.id);
                                    return (
                                        <ProductCard
                                            key={product.id}
                                            product={product}
                                            cartItem={cartItem}
                                            storeSettings={storeSettings}
                                            addToCart={addToCart}
                                            onLowStockAlert={(p) => {
                                                setLowStockProduct(p);
                                                setShowLowStockAlert(true);
                                            }}
                                            menuStyle={hospitality}
                                        />
                                    );
                                })
                            )}
                        </div>
                        {hiddenProductCount > 0 && (
                            <p className="sale__gridmore" role="status">
                                Showing the first {visibleProducts.length} of {filteredProducts.length} products.
                                {' '}Keep typing, or scan a barcode, to find the rest.
                            </p>
                        )}
                    </main>

                    {/* ── Cart / Payment (progressive disclosure) ── */}
                    <aside id="pos-cart" className={`cart${mobileCartOpen ? ' cart--open' : ''}`} aria-label="Current sale">
                        {/* Which bill is on the till. Stated at the top of the
                            cart because every button below it — Charge included
                            — now applies to this table, and a cashier must
                            never have to remember that. */}
                        {activeTab && (
                            <div className="cart__billbar">
                                <PosIcon name="table_restaurant" size={18} />
                                <span className="cart__billbar-label">{activeTab.label}</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const tab = openTabs.find(t => t.id === activeTab.id);
                                        if (tab) printBill(tab);
                                        else showToast('Reload the bills, then print.', 'warning');
                                    }}
                                >
                                    <PosIcon name="print" size={18} /> Bill
                                </button>
                                <button
                                    type="button"
                                    title="Leave this bill open and clear the till"
                                    onClick={() => { resetSale(); refreshTabs(); }}
                                >
                                    <PosIcon name="close" size={18} />
                                </button>
                            </div>
                        )}
                        {cartView === 'confirm' ? (
                            <ConfirmPaymentPanel
                                storeSettings={storeSettings}
                                totalAmount={total}
                                customerEmail={selectedCustomer?.email || 'guest@salepilot.com'}
                                customerName={selectedCustomer?.name || 'Guest'}
                                customerPhone={mobileMoneyNumber || selectedCustomer?.phone || ''}
                                reference={lencoReference}
                                merchantPublicKey={storeSettings.lencoPublicKey}
                                isGatewayUnlocked={isGatewayUnlocked}
                                paymentMethodLabel={selectedPaymentMethod}
                                onLencoSuccess={(response) => {
                                    if (storeSettings.lencoPublicKey) {
                                        processTransaction('paid', response.reference);
                                        showToast('Payment confirmed via Merchant Account', 'success');
                                    } else {
                                        handleLencoVerification(response.reference);
                                    }
                                }}
                                onConfirmationPending={(response) => {
                                    if (storeSettings.lencoPublicKey) {
                                        setCartView('payment');
                                        showToast('Payment initiated. Please confirm on your device.', 'info');
                                    } else {
                                        handleLencoVerification(response.reference);
                                    }
                                }}
                                onManualConfirm={handleManualMobileMoneyConfirm}
                                onUpgrade={() => showToast('Payment Gateway is a premium add-on — manage it from Settings → Subscription.', 'info')}
                                onBack={() => setCartView('payment')}
                                onCloseMobile={() => setMobileCartOpen(false)}
                            />
                        ) : cartView === 'payment' ? (
                            <PaymentPanel
                                cart={cart}
                                storeSettings={storeSettings}
                                total={total}
                                subtotal={subtotal}
                                taxAmount={taxAmount}
                                finalAppliedCredit={finalAppliedCredit}
                                selectedCustomer={selectedCustomer}
                                onApplyStoreCredit={handleApplyStoreCredit}
                                cashReceived={cashReceived}
                                setCashReceived={setCashReceived}
                                cashInputRef={cashInputRef as React.RefObject<HTMLInputElement>}
                                changeDue={changeDue}
                                mobileMoneyNumber={mobileMoneyNumber}
                                setMobileMoneyNumber={setMobileMoneyNumber}
                                mobileMoneyTxnId={mobileMoneyTxnId}
                                setMobileMoneyTxnId={setMobileMoneyTxnId}
                                onOpenPaymentPrompt={openPaymentPrompt}
                                processTransaction={processTransaction}
                                isProcessing={isProcessing}
                                onBack={() => setCartView('cart')}
                                onCloseMobile={() => setMobileCartOpen(false)}
                                saleDate={saleDate}
                                setSaleDate={setSaleDate}
                                today={todayStr}
                            />
                        ) : (
                            <>
                                <div className="cart__head">
                                    <div>
                                        <h2>Current Sale</h2>
                                        <p className="cart__meta tnum">
                                            {cart.length > 0
                                                ? `${cart.length} ${cart.length === 1 ? 'item' : 'items'} · ${formatCurrency(subtotal, storeSettings)}`
                                                : 'Walk-in Customer'}
                                            {selectedCustomer ? ` · ${selectedCustomer.name}` : ''}
                                        </p>
                                    </div>
                                    <div className="cart__head-actions">
                                        {/* The one way in to a customer's name and
                                            number, labelled rather than left as a
                                            bare glyph: capturing details is a thing
                                            a cashier has to be able to find. */}
                                        <button
                                            type="button"
                                            className={`cart__customer-btn${selectedCustomer ? ' cart__method--active' : ''}`}
                                            aria-label={selectedCustomer ? `Customer: ${selectedCustomer.name}` : 'Add customer name and phone'}
                                            aria-expanded={showCustomerPicker}
                                            onClick={() => setShowCustomerPicker(v => !v)}
                                        >
                                            <PosIcon name={selectedCustomer ? 'person' : 'person_add'} size={18} />
                                            <span>{selectedCustomer ? selectedCustomer.name : 'Customer'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="cart__close"
                                            aria-label="Close cart"
                                            onClick={() => setMobileCartOpen(false)}
                                        >
                                            <PosIcon name="close" size={20} />
                                        </button>
                                    </div>
                                </div>

                                {/* The sale date is chosen at the payment step but
                                    sticks for the next sale, which is what makes
                                    typing up a day of paper books bearable. This
                                    banner is the standing reminder that the till
                                    is not on today, with one tap back to today. */}
                                {saleDate !== todayStr && (
                                    <div className="cart__backdate">
                                        <PosIcon name="event" size={18} />
                                        <span>
                                            Recording sales for {new Date(`${saleDate}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                                        </span>
                                        <button type="button" onClick={() => setSaleDate(todayStr)}>Back to today</button>
                                    </div>
                                )}

                                {showCustomerPicker && (
                                    <div className="cart__customer">
                                        <CustomerSelect
                                            customers={customers}
                                            selectedCustomer={selectedCustomer}
                                            onSelectCustomer={(c) => {
                                                setSelectedCustomer(c);
                                                setAppliedStoreCredit(0);
                                            }}
                                            customerPhone={customerPhone}
                                            onCustomerPhoneChange={setCustomerPhone}
                                            customerName={customerNameInput}
                                            onCustomerNameChange={setCustomerNameInput}
                                            onCreateCustomer={onCreateCustomer}
                                        />
                                    </div>
                                )}

                                {cart.length > 0 ? (
                                    <CartPanel
                                        cart={cart}
                                        storeSettings={storeSettings}
                                        updateQuantity={updateQuantity}
                                        removeFromCart={removeFromCart}
                                        lastAdded={lastAdded}
                                    />
                                ) : heldSales.length > 0 ? (
                                    <div className="cart__lines">
                                        <div className="cart__held-head">Held Sales <span>{heldSales.length}</span></div>
                                        {heldSales.map((held, i) => {
                                            const hc = held.cart;
                                            const heldTotal = hc.reduce((a, it) => a + it.price * it.quantity, 0);
                                            const heldUnits = hc.reduce((a, it) => a + it.quantity, 0);
                                            return (
                                                <div className="heldcard" key={i}>
                                                    <div className="heldcard__info">
                                                        <span className="heldcard__title">{held.customer?.name || held.phone || `Held #${i + 1}`}</span>
                                                        <span className="heldcard__sub tnum">
                                                            {heldUnits} {heldUnits === 1 ? 'item' : 'items'} · {formatCurrency(heldTotal, storeSettings)}
                                                        </span>
                                                    </div>
                                                    <button type="button" className="v2-btn v2-btn--secondary" onClick={() => handleRecallSale(i)}>
                                                        <PosIcon name="restore" size={18} /> Recall
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="cart__lines">
                                        <div className="cart__empty">
                                            <PosIcon name="shopping_cart" size={34} />
                                            <p>Add items to start a sale</p>
                                            <span>Tap any product on the left to add it here.</span>
                                        </div>
                                    </div>
                                )}

                                {/* A reward code the customer is holding.
                                    Beside the cart, not buried in the payment
                                    step: a cashier is told about it while the
                                    order is being rung up, not after. */}
                                {cart.length > 0 && (
                                    <RewardCodeBar
                                        code={rewardCode}
                                        label={rewardLabel}
                                        busy={rewardBusy}
                                        onUse={useRewardCode}
                                        onClear={clearRewardCode}
                                    />
                                )}

                                {cart.length > 0 && (
                                    <CheckoutActions
                                        storeSettings={storeSettings}
                                        total={total}
                                        subtotal={subtotal}
                                        taxAmount={taxAmount}
                                        discountAmount={discountAmount}
                                        discount={discount}
                                        setDiscount={setDiscount}
                                        discountType={discountType}
                                        setDiscountType={setDiscountType}
                                        finalAppliedCredit={finalAppliedCredit}
                                        onProcessPayment={() => setCartView('payment')}
                                        onHoldSale={handleHoldSale}
                                        clearCart={clearCart}
                                        onSaveToBill={hospitality
                                            ? () => {
                                                // Adding to the bill the cart came
                                                // from needs no name; a fresh one
                                                // has to be told which table.
                                                if (activeTab) saveCartToBill();
                                                else setBillLabelPrompt('');
                                            }
                                            : undefined}
                                        billNoun={billNoun.one}
                                        activeBillLabel={activeTab?.label}
                                        savingToBill={savingToTab}
                                    />
                                )}
                            </>
                        )}
                    </aside>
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
            <SwitchCashierModal isOpen={showSwitchCashier} onClose={() => setShowSwitchCashier(false)} currentName={user?.name} />
            <HeldSalesModal
                isOpen={showHeldPanel}
                onClose={() => setShowHeldPanel(false)}
                heldSales={heldSales.map(h => h.cart)}
                onRecallSale={handleRecallSale}
                storeSettings={storeSettings}
            />

            <PrinterSettingsModal
                isOpen={showPrinterSettings}
                onClose={() => setShowPrinterSettings(false)}
            />
            <ScannerSettingsModal
                isOpen={showScannerSettings}
                onClose={() => setShowScannerSettings(false)}
            />

            <ReceiptSetupWizard
                isOpen={showReceiptSetup}
                // Closing counts as an answer. A shopkeeper who waves this away
                // has decided; re-offering it on the next render would be the
                // wizard nagging rather than helping.
                onClose={() => { markReceiptSetupDone(storeSettings?.storeId); setShowReceiptSetup(false); }}
                settings={storeSettings}
                onSaved={onSettingsSaved}
            />

            <CashDrawerModal
                isOpen={showCashDrawer}
                onClose={closeCashDrawer}
                storeSettings={storeSettings}
                startOfDay={tillStartOfDay}
                onOpened={() => { tillJustOpenedRef.current = true; setTillOpen(true); }}
            />

            {/* Naming a new bill. A table number typed in a hurry, so it is one
                field and Enter saves — nothing a waiter has to read. */}
            <Modal
                open={billLabelPrompt !== null}
                onClose={() => setBillLabelPrompt(null)}
                size="sm"
                title={`New ${billNoun.one.toLowerCase()}`}
                // Above the cart sheet (z-index 80 on a phone-width till),
                // which is where this is opened FROM — at the default z-50 the
                // dialog renders behind it and the waiter is left tapping a
                // button that appears to do nothing.
                zIndexClass="z-[210]"
                sheet
            >
                <p className="text-sm text-brand-text-muted">
                    Give it a name so anyone can find it — a table number, or the customer’s name.
                </p>
                <input
                    className="w-full mt-3 bg-surface border border-brand-border rounded-lg px-3 py-3 text-base text-brand-text outline-none focus:border-primary"
                    placeholder={`${billNoun.one} 4`}
                    value={billLabelPrompt ?? ''}
                    onChange={e => setBillLabelPrompt(e.target.value)}
                    onKeyDown={e => {
                        if (e.key === 'Enter' && (billLabelPrompt || '').trim()) saveCartToBill(billLabelPrompt || '');
                    }}
                    autoFocus
                />
                <div className="flex gap-2 mt-5">
                    <button
                        type="button"
                        className="v2-btn v2-btn--primary flex-1"
                        style={{ minHeight: 48 }}
                        disabled={!(billLabelPrompt || '').trim() || savingToTab}
                        onClick={() => saveCartToBill(billLabelPrompt || '')}
                    >
                        {savingToTab ? 'Saving…' : 'Save the order'}
                    </button>
                    <button
                        type="button"
                        className="v2-btn v2-btn--ghost"
                        style={{ minHeight: 48 }}
                        onClick={() => setBillLabelPrompt(null)}
                    >
                        Cancel
                    </button>
                </div>
            </Modal>

            <ManagerOverrideModal
                isOpen={!!pendingApproval}
                action={pendingApproval?.action ?? null}
                amount={pendingApproval?.amount ?? 0}
                storeSettings={storeSettings}
                onCancel={() => setPendingApproval(null)}
                onApproved={async (overrideId, authorizedBy) => {
                    const held = pendingApproval;
                    setPendingApproval(null);
                    if (!held) return;
                    setIsProcessing(true);
                    try {
                        await submitSale({ ...held.sale, overrideId });
                        showToast(`Approved by ${authorizedBy}`, 'success');
                    } catch (e) {
                        console.error('Approved sale still failed:', e);
                        showToast('That approval was not accepted. Ask a manager again.', 'error');
                    } finally {
                        processingRef.current = false;
                        setIsProcessing(false);
                    }
                }}
            />

            {showReceiptModal && lastSale && (
                <ReceiptModal
                    isOpen={showReceiptModal}
                    onClose={() => { setShowReceiptModal(false); focusSearch(); }}
                    saleData={lastSale}
                    storeSettings={storeSettings}
                />
            )}

            <OutOfStockModal
                isOpen={showOutOfStockModal}
                onClose={() => {
                    setShowOutOfStockModal(false);
                    setOutOfStockProduct(null);
                }}
                product={outOfStockProduct}
            />

            <LowStockAlertModal
                isOpen={showLowStockAlert}
                onClose={() => {
                    setShowLowStockAlert(false);
                    setLowStockProduct(null);
                }}
                product={lowStockProduct}
                user={user}
                storeSettings={storeSettings}
            />

            {/* Verification Loading Overlay */}
            {isVerifyingPayment && (
                <div className="payverify">
                    <div className="payverify__card">
                        <div className="payverify__spinner" />
                        <h3 className="payverify__title">{verifyingMessage}</h3>
                        <p className="payverify__sub">Please wait while we confirm your transaction with the payment gateway.</p>
                        <button type="button" onClick={handleCancelVerification} className="payverify__cancel">
                            Cancel Transaction
                        </button>
                    </div>
                </div>
            )}

            {isCamScannerOpen && (
                <Suspense fallback={null}>
                    <UnifiedScannerModal
                        isOpen={isCamScannerOpen}
                        onClose={() => setIsCamScannerOpen(false)}
                        onScanSuccess={(code) => {
                            setIsCamScannerOpen(false);
                            handleContinuousScan(code);
                        }}
                        title="Scan Product"
                    />
                </Suspense>
            )}

            {/* First-visit walkthrough — only while the register (its targets) is on screen */}
            {posView === 'sell' && (
                <TourGuide
                    user={user}
                    run={runTour}
                    onTourEnd={() => { setRunTour(false); setTourSeen(true); }}
                />
            )}
        </div>
    );
};

/**
 * The reward code bar.
 *
 * Collapsed to one line until it is needed, because most sales do not involve
 * one and a till with a field for every occasional thing is a till nobody can
 * read. Once a code is on, it says which one and what it was worth, with one
 * tap to take it off again — a cashier who applied the wrong code should not
 * have to clear the whole sale.
 */
const RewardCodeBar: React.FC<{
    code: string | null;
    label: string | null;
    busy: boolean;
    onUse: (code: string) => void;
    onClear: () => void;
}> = ({ code, label, busy, onUse, onClear }) => {
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState('');

    if (code) {
        return (
            <div className="cart__reward cart__reward--on">
                <PosIcon name="redeem" size={18} />
                <span className="cart__reward-text">
                    <strong>{code}</strong>
                    {label && <em>{label}</em>}
                </span>
                <button type="button" onClick={onClear}>Remove</button>
            </div>
        );
    }

    if (!open) {
        return (
            <button type="button" className="cart__reward cart__reward--ask" onClick={() => setOpen(true)}>
                <PosIcon name="redeem" size={18} />
                <span>Customer has a reward code?</span>
            </button>
        );
    }

    return (
        <form
            className="cart__reward"
            onSubmit={e => { e.preventDefault(); onUse(typed); setTyped(''); }}
        >
            <PosIcon name="redeem" size={18} />
            <input
                autoFocus
                className="cart__reward-input"
                value={typed}
                disabled={busy}
                placeholder="WELCOME-7KQ2"
                aria-label="Reward code"
                // Read off a phone and typed in by somebody else: never fight
                // them over case or the dash.
                onChange={e => setTyped(e.target.value.toUpperCase())}
            />
            <button type="submit" disabled={busy || !typed.trim()}>{busy ? 'Checking…' : 'Use'}</button>
            <button type="button" onClick={() => { setOpen(false); setTyped(''); }}>Cancel</button>
        </form>
    );
};

export default SalesPage;
