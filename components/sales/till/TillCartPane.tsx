import PosIcon from '@/components/sales/PosIcon';
import { ConfirmPaymentPanel } from '@/components/sales/ConfirmPaymentPanel';
import { PaymentPanel } from '@/components/sales/PaymentPanel';
import React, { useState } from 'react';
import { formatCurrency } from '@/utils/currency';
import { getCurrentUser } from '@/services/authService';
import CustomerSelect from '@/components/sales/CustomerSelect';
import { CartPanel } from '@/components/sales/CartPanel';
import { CheckoutActions } from '@/components/sales/CheckoutActions';
import type { Till } from '@/components/sales/till/useTill';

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
                <span>Customer has a code?</span>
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
                aria-label="Reward or member code"
                // Read off a phone and typed in by somebody else: never fight
                // them over case or the dash.
                onChange={e => setTyped(e.target.value.toUpperCase())}
            />
            <button type="submit" disabled={busy || !typed.trim()}>{busy ? 'Checking…' : 'Use'}</button>
            <button type="button" onClick={() => { setOpen(false); setTyped(''); }}>Cancel</button>
        </form>
    );
};

/** The sale being rung up: cart, then payment, then confirmation. */
export const TillCartPane = ({ till }: { till: Till }) => {
    const {
        customers, storeSettings, onCreateCustomer, onSetWholesaleBuyer, focusSearch, showToast, cart, hospitality, billNoun, discount,
        setDiscount, discountType, setDiscountType, heldSales, selectedCustomer, setSelectedCustomer,
        customerPhone, setCustomerPhone, customerNameInput, setCustomerNameInput, showCustomerPicker,
        setShowCustomerPicker, cartView, setCartView, mobileCartOpen, setMobileCartOpen, openTabs, activeTab,
        savingToTab, setBillLabelPrompt, refreshTabs, rewardCode, rewardLabel, rewardBusy, useRewardCode,
        clearRewardCode, setAppliedStoreCredit, selectedPaymentMethod, cashReceived, setCashReceived,
        isProcessing, todayStr, saleDate, setSaleDate, cashInputRef, mobileMoneyNumber, setMobileMoneyNumber,
        mobileMoneyTxnId, setMobileMoneyTxnId, lencoReference, isGatewayUnlocked, lastAdded, removeFromCart,
        products, updateQuantity, resetSale, saveCartToBill, printBill, clearCart, handleHoldSale, handleRecallSale,
        subtotal, discountAmount, taxAmount, total, finalAppliedCredit, changeDue, handleApplyStoreCredit,
        processTransaction, handleLencoVerification, handleManualMobileMoneyConfirm, openPaymentPrompt,
        showPayLater, setShowPayLater,
    } = till;

    return (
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
                                discountAmount={discountAmount}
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
                                // The server refuses a cashier's sale from more than 14 days ago.
                                minSaleDate={getCurrentUser()?.role === 'staff'
                                    ? new Date(Date.parse(todayStr) - 13 * 86400000).toISOString().slice(0, 10)
                                    : undefined}
                                setSaleDate={setSaleDate}
                                today={todayStr}
                                payLaterOpen={showPayLater}
                                onPayLaterOpen={setShowPayLater}
                                onChooseCustomer={() => { setCartView('cart'); setShowCustomerPicker(true); }}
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
                                            wholesale={storeSettings.wholesaleEnabled === true}
                                            onSetWholesaleBuyer={['admin', 'superadmin'].includes(getCurrentUser()?.role ?? '') ? onSetWholesaleBuyer : undefined}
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
                                        onQuantityDone={focusSearch}
                                        products={storeSettings.wholesaleEnabled ? products : undefined}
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
    );
};
