import SwitchCashierModal from '@/components/sales/SwitchCashierModal';
import HeldSalesModal from '@/components/sales/HeldSalesModal';
import PrinterSettingsModal from '@/components/sales/PrinterSettingsModal';
import ScannerSettingsModal from '@/components/sales/ScannerSettingsModal';
import ReceiptSetupWizard, { markReceiptSetupDone } from '@/components/receipts/ReceiptSetupWizard';
import CashDrawerModal from '@/components/sales/CashDrawerModal';
import { Modal } from '@/components/ui/Modal';
import ManagerOverrideModal from '@/components/sales/ManagerOverrideModal';
import ReceiptModal from '@/components/sales/ReceiptModal';
import OutOfStockModal from '@/components/sales/OutOfStockModal';
import LowStockAlertModal from '@/components/sales/LowStockAlertModal';
import { Suspense, lazy } from 'react';
import TourGuide from '@/components/TourGuide';
import type { Till } from '@/components/sales/till/useTill';

// Lazy-loaded: the @zxing scanner bundle (~424 kB) is fetched only when the
// scanner is actually opened, keeping it out of the POS page's initial load.
const UnifiedScannerModal = lazy(() => import('@/components/UnifiedScannerModal'));

/** Everything that opens on top of the till. */
export const TillDialogs = ({ till }: { till: Till }) => {
    const {
        user, storeSettings, onSettingsSaved, showToast, billNoun, heldSales, showReceiptModal,
        setShowReceiptModal, showPrinterSettings, setShowPrinterSettings, showScannerSettings,
        setShowScannerSettings, showReceiptSetup, setShowReceiptSetup, showCashDrawer, showSwitchCashier,
        setShowSwitchCashier, setTillOpen, tillStartOfDay, tillJustOpenedRef, setTourSeen, pendingApproval,
        setPendingApproval, lastSale, posView, savingToTab, billLabelPrompt, setBillLabelPrompt,
        closeCashDrawer, setIsProcessing, processingRef, focusSearch, showHeldPanel, setShowHeldPanel,
        isVerifyingPayment, verifyingMessage, runTour, setRunTour, showOutOfStockModal,
        setShowOutOfStockModal, outOfStockProduct, setOutOfStockProduct, showLowStockAlert,
        setShowLowStockAlert, lowStockProduct, setLowStockProduct, isCamScannerOpen, setIsCamScannerOpen,
        saveCartToBill, handleRecallSale, handleContinuousScan, submitSale, handleCancelVerification,
    } = till;

    return (
        <>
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
        </>
    );
};
