import { shouldOfferReceiptSetup } from '@/components/receipts/ReceiptSetupWizard';
import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { getCurrentSession } from '@/services/cashSession';
import { Product } from '@/types';
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner';
import { paymentMethodsOf } from '@/utils/currency';
import { SalesPageProps } from '@/components/sales/till/tillTypes';
import type { TillScreen } from '@/components/sales/till/useTillScreen';

/** The cash drawer, the payment being taken, and the barcode scanner. */
export const useTillDesk = (
    { products, storeSettings }: SalesPageProps,
    till: TillScreen,
) => {
    const {
        cart, showReceiptSetup, setShowCashDrawer, tillOpen, setTillOpen, tillStartOfDay, setTillStartOfDay,
        tillJustOpenedRef, tourSeen, tourShownThisVisit, cartView, setCartView, setMobileCartOpen, posView,
    } = till;

    /**
     * Sales rung up with no open till belong to no shift, so they never reach
     * the end-of-day cash report. The till used to live only in the POS menu
     * with nothing asking for it; now the first visit of the day offers to open
     * it (once — "Not now" holds until tomorrow), and the top bar says when
     * it is closed.
     */
    // First-visit popups take turns: tour → receipt setup → open the till.
    // Shown together they stacked three dialogs on a brand-new shop.
    // Also waits for a catalogue: there is nothing to ring up on an empty till.
    const firstRunBusy = !tourSeen || tourShownThisVisit || showReceiptSetup || shouldOfferReceiptSetup(storeSettings) || products.length === 0;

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

    /** "Pay later" is open on the payment step, waiting for a due date. */
    const [showPayLater, setShowPayLater] = useState(false);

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

    // Leaving the payment step forgets it, so the next sale starts at "paid".
    useEffect(() => {
        if (cartView === 'cart') setShowPayLater(false);
    }, [cartView]);

    return {
        closeCashDrawer, posMenuOpen, setPosMenuOpen, showPayLater, setShowPayLater, appliedStoreCredit, setAppliedStoreCredit,
        selectedPaymentMethod, setSelectedPaymentMethod, cashReceived, setCashReceived, isProcessing,
        setIsProcessing, processingRef, todayStr, saleDate, setSaleDate, cashInputRef, searchInputRef,
        focusSearch, showHeldPanel, setShowHeldPanel, mobileMoneyNumber, setMobileMoneyNumber,
        mobileMoneyTxnId, setMobileMoneyTxnId, isVerifyingPayment, setIsVerifyingPayment, verifyingMessage,
        setVerifyingMessage, runTour, setRunTour, lencoReference, setLencoReference, stopPollingRef,
        showOutOfStockModal, setShowOutOfStockModal, outOfStockProduct, setOutOfStockProduct,
        showLowStockAlert, setShowLowStockAlert, lowStockProduct, setLowStockProduct, isCamScannerOpen,
        setIsCamScannerOpen, isGatewayUnlocked, handleContinuousScanRef, isExternalScannerActive,
    };
};

export type TillDesk = ReturnType<typeof useTillDesk>;
