import type { ActiveBill } from '@/components/sales/till/billModel';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/contexts/ToastContext';
import { useState, useMemo, useRef, useEffect } from 'react';
import { CartItem, Sale, Customer } from '@/types';
import { isHospitality, billNounFor } from '@/utils/hospitality';
import { hasSeenPosTour } from '@/components/TourGuide';
import { shouldOfferReceiptSetup } from '@/components/receipts/ReceiptSetupWizard';
import { OverrideAction } from '@/services/overrides';
import { useRoomyChrome } from '@/components/standalone/GlobalNav';
import { useLauncherApps } from '@/components/standalone/useLauncherApps';
import { canAccessPage } from '@/utils/rbac';
import { PosView, SalesPageProps } from '@/components/sales/till/tillTypes';

/** A held sale keeps everything about the customer, not just the items. */
type HeldSale = {
    /** The open bill this sale pays, so that recalling it still closes the bill. */
    bill?: ActiveBill | null; cart: CartItem[]; discount: string; discountType: 'amount' | 'percentage'; customer: Customer | null; phone: string; name?: string; heldAt: string };

/** Which part of the till is showing, whose sale it is, and which dialogs are open. */
export const useTillScreen = (
    { user, storeSettings, initialView, initialOrdersTab }: SalesPageProps,
) => {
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

    // One prompt per visit. Chaining tour → receipt wizard → open-till still
    // meant three dialogs back to back on a new shop's first visit, so a visit
    // that showed the tour stops there; the others wait for the next visit
    // (receipt setup is also on the home checklist and in the Tools menu).
    const [tourShownThisVisit] = useState(() => !hasSeenPosTour(user.id));

    useEffect(() => {
        if (tourSeen && !tourShownThisVisit && shouldOfferReceiptSetup(storeSettings)) setShowReceiptSetup(true);
    }, [storeSettings, tourSeen, tourShownThisVisit]);

    // A sale the server refused for want of a manager, held so it can be sent
    // again with the approval rather than rung up a second time.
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

    const [posView, setPosView] = useState<PosView>(initialView || 'sell');

    // One Orders screen, two kinds: table (QR) orders and online-shop orders.
    const [ordersTab, setOrdersTab] = useState<'table' | 'online'>(
        initialOrdersTab ?? 'table');

    const canSeeOnline = canAccessPage(user?.role, 'orders');

    // Keep the view in sync when the route flips between /pos and /pos/history
    // (same component instance, different prop).
    useEffect(() => { setPosView(initialView || 'sell'); }, [initialView]);

    // Open bills are optional: a shop without them is sent to the till, even
    // from a bookmark or an old link to /pos/bills.
    useEffect(() => {
        if (posView === 'tabs' && storeSettings && !hospitality) setPosView('sell');
    }, [posView, storeSettings, hospitality]);

    return {
        navigate, showToast, cart, setCart, searchTerm, setSearchTerm, activeCategory, setActiveCategory,
        hospitality, billNoun, discount, setDiscount, discountType, setDiscountType, heldSales, setHeldSales,
        showReceiptModal, setShowReceiptModal, showPrinterSettings, setShowPrinterSettings,
        showScannerSettings, setShowScannerSettings, showReceiptSetup, setShowReceiptSetup, showCashDrawer,
        setShowCashDrawer, showSwitchCashier, setShowSwitchCashier, tillOpen, setTillOpen, tillStartOfDay,
        setTillStartOfDay, tillJustOpenedRef, tourSeen, setTourSeen, tourShownThisVisit, pendingApproval,
        setPendingApproval, lastSale, setLastSale, selectedCustomer, setSelectedCustomer, customerPhone,
        setCustomerPhone, customerNameInput, setCustomerNameInput, showCustomerPicker, setShowCustomerPicker,
        cartView, setCartView, mobileCartOpen, setMobileCartOpen, launcher, posView, setPosView, ordersTab,
        setOrdersTab, canSeeOnline,
    };
};

export type TillScreen = ReturnType<typeof useTillScreen>;
