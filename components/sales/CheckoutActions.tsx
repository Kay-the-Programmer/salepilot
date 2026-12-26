import React, { useState } from 'react';
import { StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { taxLabel } from '../../utils/receiptEscPos';
import PosIcon from './PosIcon';

interface CheckoutActionsProps {
    storeSettings: StoreSettings;
    total: number;
    subtotal: number;
    taxAmount: number;
    /**
     * The discount in money, ex-tax — the figure the shared tax engine worked
     * out and the one stored on the sale, so the column on screen tallies
     * (subtotal − discount + tax = total) and matches the receipt. Not the
     * number the cashier typed, which for a tax-inclusive shop is gross.
     */
    discountAmount: number;
    discount: string;
    setDiscount: (val: string) => void;
    discountType: 'amount' | 'percentage';
    setDiscountType: (val: 'amount' | 'percentage') => void;
    finalAppliedCredit: number;
    onProcessPayment: () => void;
    onHoldSale: () => void;
    clearCart: () => void;
    /**
     * Hospitality only. Puts the order on an open bill instead of taking money
     * now — the move a restaurant makes constantly, where Hold Sale (one
     * device, one stack, no name) cannot help: the waiter who took the order is
     * not the only person who will add to the bill or settle it.
     *
     * Undefined for a shop, which renders no such button.
     */
    onSaveToBill?: () => void;
    /** What this venue calls a bill: "Table", "Tab" or "Order". */
    billNoun?: string;
    /** The bill this cart came off, if any — so Save reads as "add to it". */
    activeBillLabel?: string | null;
    savingToBill?: boolean;
}

/**
 * Cart-building foot.
 *
 * One action, and nothing competing with it. Charge is the only filled button
 * a cashier sees while ringing up a sale; the three things they occasionally
 * need — a discount, holding the sale, emptying the cart — sit on a single
 * quiet line underneath, and the discount field is not on screen until it is
 * asked for. A till that shows a field for every occasional thing is a till
 * nobody can read at speed.
 *
 * Nothing is hidden that carries information: a figure only appears once it
 * says something (no "Tax (0%) K0.00" at a shop that charges none), and an
 * applied discount or store credit shows as its own row, with one tap to take
 * the discount back off.
 *
 * The payment-method picker lives in the separate PaymentPanel step.
 */
export const CheckoutActions: React.FC<CheckoutActionsProps> = ({
    storeSettings,
    total,
    subtotal,
    taxAmount,
    discountAmount,
    discount,
    setDiscount,
    discountType,
    setDiscountType,
    finalAppliedCredit,
    onProcessPayment,
    onHoldSale,
    clearCart,
    onSaveToBill,
    billNoun = 'Table',
    activeBillLabel,
    savingToBill,
}) => {
    const discountValue = parseFloat(discount) || 0;
    // Open whenever a discount is actually on, so it can never be applied and
    // then hidden from the person at the till.
    const [discountOpen, setDiscountOpen] = useState(false);
    const showDiscountField = discountOpen || discountValue > 0;

    const clearDiscount = () => {
        setDiscount('');
        setDiscountOpen(false);
    };

    return (
        <div className="cart__foot">
            {/* Totals — only the lines that say something */}
            <dl className="cart__totals">
                <div><dt>Subtotal</dt><dd className="tnum">{formatCurrency(subtotal, storeSettings)}</dd></div>
                {discountAmount > 0 && (
                    <div className="cart__discount-row">
                        <dt>Discount{discountType === 'percentage' ? ` (${discountValue}%)` : ''}</dt>
                        <dd className="tnum">−{formatCurrency(discountAmount, storeSettings)}</dd>
                    </div>
                )}
                {finalAppliedCredit > 0 && (
                    <div className="cart__discount-row"><dt>Store credit</dt><dd className="tnum">−{formatCurrency(finalAppliedCredit, storeSettings)}</dd></div>
                )}
                {taxAmount > 0 && (
                    <div><dt>{taxLabel({ subtotal, discount: discountAmount, tax: taxAmount }, storeSettings)}</dt><dd className="tnum">{formatCurrency(taxAmount, storeSettings)}</dd></div>
                )}
            </dl>

            {/* Discount — asked for, not permanently on screen */}
            {showDiscountField && (
                <div className="cart__discount">
                    <PosIcon name="sell" size={18} className="cart__discount-icon" />
                    <select
                        className="cart__discount-type"
                        value={discountType}
                        onChange={e => setDiscountType(e.target.value as 'amount' | 'percentage')}
                        aria-label="Discount type"
                    >
                        <option value="amount">{storeSettings.currency.symbol}</option>
                        <option value="percentage">%</option>
                    </select>
                    <input
                        type="number"
                        min="0"
                        autoFocus={discountOpen}
                        value={discount}
                        onChange={e => setDiscount(e.target.value)}
                        placeholder="Discount"
                        aria-label="Discount amount"
                    />
                    <button
                        type="button"
                        className="cart__discount-off"
                        aria-label="Remove discount"
                        onClick={clearDiscount}
                    >
                        <PosIcon name="close" size={16} />
                    </button>
                </div>
            )}

            {/* The one action */}
            <button
                id="pos-process-btn"
                type="button"
                className="cart__charge"
                disabled={total < 0}
                onClick={onProcessPayment}
                aria-label={`Process payment ${formatCurrency(total, storeSettings)}`}
            >
                <span className="cart__charge-label">
                    <PosIcon name="point_of_sale" size={22} fill={1} />
                    Charge
                </span>
                <span className="cart__charge-total tnum">{formatCurrency(total, storeSettings)}</span>
            </button>

            {/* A venue's commonest action after taking an order is NOT taking
                money — it is walking away with the bill left open. So it keeps a
                button of its own, outlined rather than filled: Charge stays the
                only thing on this panel painted in a colour. */}
            {onSaveToBill && (
                <button
                    type="button"
                    className="cart__savebill"
                    disabled={!!savingToBill}
                    onClick={onSaveToBill}
                >
                    <PosIcon name="table_restaurant" size={20} />
                    {savingToBill
                        ? 'Saving…'
                        : activeBillLabel
                            ? `Add to ${activeBillLabel}`
                            : `Save to ${billNoun.toLowerCase()}`}
                </button>
            )}

            {/* Everything else, on one quiet line */}
            <div className="cart__quietrow">
                {!showDiscountField && (
                    <button
                        type="button"
                        className="cart__quiet"
                        onClick={() => setDiscountOpen(true)}
                    >
                        <PosIcon name="sell" size={16} /> Discount
                    </button>
                )}
                {/* Hold Sale is a shop's tool — one device, one stack, no name.
                    A venue uses open bills instead, so it isn't offered both. */}
                {!onSaveToBill && (
                    <button
                        id="pos-hold-btn"
                        type="button"
                        className="cart__quiet"
                        onClick={onHoldSale}
                    >
                        <PosIcon name="pause" size={16} /> Hold
                    </button>
                )}
                <button
                    type="button"
                    className="cart__quiet cart__quiet--danger"
                    onClick={clearCart}
                >
                    <PosIcon name="delete" size={16} /> Clear
                </button>
            </div>
        </div>
    );
};
