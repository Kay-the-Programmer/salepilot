import { Sale, Payment } from '@/types';
import { claimUnchangedTab, tabErrorMessage, releaseTab, closeTab } from '@/services/tabs';
import { redeemReward } from '@/services/qrOrdering';
import {
    getReceiptBehaviour,
    getPrinterStatus,
    reconnect,
    printBytes,
    getPaperWidth,
    getOpenDrawer,
    PrinterError,
} from '@/services/thermalPrinter';
import { receiptWhatsAppLink } from '@/utils/receiptWhatsApp';
import { niceDate } from '@/utils/date';
import { formatCurrency, isCashMethod as isCashTender, isMobileMoneyMethod } from '@/utils/currency';
import { fetchZraReceipt } from '@/services/zraReceipt';
import { buildReceiptBytes } from '@/utils/receiptEscPos';
import { useMemo, useEffect, useCallback } from 'react';
import { computeTax, toTaxClass } from '@/utils/tax';
import { overrideRequestFrom } from '@/services/overrides';
import { api } from '@/services/api';
import { SubNavItem } from '@/components/standalone/SubNav';
import { PosView, SalesPageProps } from '@/components/sales/till/tillTypes';
import type { TillScreen } from '@/components/sales/till/useTillScreen';
import type { TillOrders } from '@/components/sales/till/useTillOrders';
import type { TillDesk } from '@/components/sales/till/useTillDesk';
import type { TillCart } from '@/components/sales/till/useTillCart';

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

/** The total, taking the money, recording the sale and handing over the receipt. */
export const useTillPayment = (
    { user, onProcessSale, storeSettings }: SalesPageProps,
    till: TillScreen & TillOrders & TillDesk & TillCart,
) => {
    const {
        navigate, showToast, cart, hospitality, billNoun, discount, discountType, setShowReceiptModal,
        setPendingApproval, setLastSale, selectedCustomer, customerPhone, customerNameInput, setCartView,
        setMobileCartOpen, launcher, posView, setPosView, setOrdersTab, canSeeOnline, openTabs, activeTab,
        refreshTabs, queue, rewardCode, setRewardCode, setRewardLabel, appliedStoreCredit,
        setAppliedStoreCredit, selectedPaymentMethod, setSelectedPaymentMethod, cashReceived, isProcessing,
        setIsProcessing, processingRef, todayStr, saleDate, searchInputRef, focusSearch, mobileMoneyNumber,
        mobileMoneyTxnId, setIsVerifyingPayment, setVerifyingMessage, lencoReference, setLencoReference,
        stopPollingRef, resetSale, handleHoldSale, setShowPayLater,
    } = till;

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
                await claimUnchangedTab(settlingTab);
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
            showToast(`${selectedCustomer?.name} owes ${formatCurrency(newSale.total ?? saleData.total, storeSettings)}, due ${niceDate(saleData.dueDate!)}`, 'success');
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
                // Opens "Pay later" rather than recording: it needs a due date.
                e.preventDefault();
                setCartView('payment');
                setShowPayLater(true);
                setMobileCartOpen(true);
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
        /** When the customer will pay, YYYY-MM-DD. Every credit sale has one. */
        dueDate?: string,
    ) => {
        if (cart.length === 0) {
            showToast('Cart is empty', 'error');
            return;
        }
        if (type === 'invoice' && !dueDate) {
            showToast('Choose when the customer will pay.', 'warning');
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
            processingRef.current = false;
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
                saleData = {
                    ...baseSaleData,
                    paymentStatus: 'unpaid',
                    amountPaid: 0,
                    dueDate,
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
    const showOrders = queue.enabled || queue.pendingCount > 0 || canSeeOnline;

    const viewItems: SubNavItem<PosView>[] = [
        { id: 'sell', label: 'Till', icon: 'point_of_sale' },
        ...(hospitality ? [{ id: 'tabs' as PosView, label: `Open ${billNoun.many}`, icon: 'table_restaurant', count: openTabs.length }] : []),
        ...(showOrders ? [{ id: 'orders' as PosView, label: 'Orders', icon: 'receipt', count: queue.pendingCount }] : []),
        { id: 'collect', label: 'Collect', icon: 'payments' },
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

    return {
        submitSale, subtotal, discountAmount, taxAmount, total, finalAppliedCredit, changeDue,
        handleApplyStoreCredit, processTransaction, handleLencoVerification, handleManualMobileMoneyConfirm,
        openPaymentPrompt, handleCancelVerification, viewItems, goView,
    };
};

export type TillPayment = ReturnType<typeof useTillPayment>;
