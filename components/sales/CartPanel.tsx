import { lineIdOf } from '@/components/sales/till/billModel';
import React, { useState } from 'react';
import { CartItem, Product, StoreSettings } from '../../types';
import { buildAssetUrl } from '@/services/api';
import { formatCurrency } from '../../utils/currency';
import { cleanPacks } from '../../utils/wholesalePricing';
import PosIcon from './PosIcon';

interface CartPanelProps {
    cart: CartItem[];
    storeSettings: StoreSettings;
    updateQuantity: (lineId: string, quantity: number) => void;
    removeFromCart: (lineId: string) => void;
    /** The line most recently added to, and a counter that changes on every add,
     *  so the same line can flash again for a second tap. */
    lastAdded?: { productId: string; tick: number } | null;
    /** Passed when the shop sells wholesale: offers each line by the carton. */
    products?: Product[];
    /** Enter in a quantity box: the line is done, on to the next item. */
    onQuantityDone?: () => void;
}

/** The most this line can hold: what is in stock, or no limit when nothing is counted. */
const ceilingOf = (item: CartItem) => (item.trackStock === false ? Infinity : item.stock);

const REASON = { wholesale: 'Wholesale price', break: 'Bulk price', pack: 'Pack price' } as const;

/**
 * The quantity, typed. 240 of something is one entry, not 240 taps.
 *
 * Each keystroke that makes a real quantity is applied at once, so the total is
 * right even when the sale is taken with Ctrl+Enter while the box has focus.
 * Clearing the box changes nothing; leaving it at 0 removes the line, with the
 * usual Undo.
 */
const QtyInput: React.FC<{ item: CartItem; onSet: (q: number) => void; onDone?: () => void }> = ({ item, onSet, onDone }) => {
    const [draft, setDraft] = useState<string | null>(null);
    const byWeight = item.unitOfMeasure === 'kg';
    const shown = draft ?? String(item.quantity);
    return (
        <input
            className="cart__qty cart__qty-input tnum"
            type="text"
            inputMode={byWeight ? 'decimal' : 'numeric'}
            aria-label={`Quantity of ${item.name}`}
            style={{ width: `${Math.max(3, shown.length) + 2}ch` }}
            value={shown}
            onFocus={e => e.currentTarget.select()}
            onChange={e => {
                const text = byWeight ? e.target.value.replace(/[^\d.]/g, '') : e.target.value.replace(/\D/g, '');
                const n = parseFloat(text);
                // Past what is in stock, the line shows what it was held to.
                setDraft(n > ceilingOf(item) ? null : text);
                if (n > 0) onSet(n);
            }}
            onBlur={() => {
                if (draft && parseFloat(draft) === 0) onSet(0);
                setDraft(null);
            }}
            onKeyDown={e => {
                if (e.key !== 'Escape' && (e.key !== 'Enter' || e.ctrlKey)) return;
                e.currentTarget.blur();
                if (e.key === 'Enter') onDone?.();
            }}
        />
    );
};

/**
 * Cart line list — faithful port of the `.cart__lines` region from
 * salepilot_web_v2/src/pages/pos/Sale.tsx.
 */
export const CartPanel: React.FC<CartPanelProps> = ({
    cart,
    storeSettings,
    updateQuantity,
    removeFromCart,
    lastAdded,
    products,
    onQuantityDone,
}) => {
    const getStepFor = (uom?: 'unit' | 'kg') => (uom === 'kg' ? 0.1 : 1);

    if (cart.length === 0) {
        return (
            <div id="pos-cart-items" className="cart__lines">
                <div className="cart__empty">
                    <PosIcon name="shopping_cart" size={34} />
                    <p>Add items to start a sale</p>
                    <span>Tap any product on the left to add it here.</span>
                </div>
            </div>
        );
    }

    return (
        <div id="pos-cart-items" className="cart__lines">
            {cart.map(item => {
                const step = getStepFor(item.unitOfMeasure);
                const img = (item as any).imageUrls?.[0];
                const packs = products ? cleanPacks(products.find(p => p.id === item.productId)?.sellPacks) : [];
                return (
                    <div className="cart__line" key={lineIdOf(item)}>
                        {/* A quiet "got it": a brief wash over the line that
                            changed, instead of a toast on every tap. */}
                        {lastAdded?.productId === item.productId && (
                            <span key={lastAdded.tick} className="cart__line-flash" aria-hidden="true" />
                        )}
                        <div className="cart__art">
                            {img
                                ? <img src={buildAssetUrl(img)} alt={item.name} />
                                : <PosIcon name="inventory_2" size={24} />}
                        </div>
                        <div className="cart__line-main">
                            <div className="cart__line-top">
                                <span className="cart__name">{item.name}</span>
                                <span className="cart__line-price tnum">
                                    {formatCurrency(item.price * item.quantity, storeSettings)}
                                </span>
                            </div>
                            <p className="cart__line-sub tnum">
                                {item.soldAs && <>{item.soldAs} · avg </>}
                                {formatCurrency(item.price, storeSettings)}
                                {item.unitOfMeasure === 'kg' ? ' / kg' : ' each'}
                                {item.priceReason && <span className="cart__reason">{REASON[item.priceReason]}</span>}
                            </p>
                            <div className="cart__stepper">
                                <button
                                    type="button"
                                    className="v2-iconbtn v2-iconbtn--sm"
                                    aria-label="Decrease"
                                    onClick={() => updateQuantity(lineIdOf(item), item.quantity - step)}
                                >
                                    <PosIcon name="remove" size={18} />
                                </button>
                                <QtyInput item={item} onSet={q => updateQuantity(lineIdOf(item), q)} onDone={onQuantityDone} />
                                <button
                                    type="button"
                                    className="v2-iconbtn v2-iconbtn--sm"
                                    aria-label="Increase"
                                    onClick={() => updateQuantity(lineIdOf(item), item.quantity + step)}
                                >
                                    <PosIcon name="add" size={18} />
                                </button>
                                <button
                                    type="button"
                                    className="cart__remove"
                                    aria-label={`Remove ${item.name}`}
                                    onClick={() => removeFromCart(lineIdOf(item))}
                                >
                                    <PosIcon name="delete" size={18} />
                                </button>
                            </div>
                            {packs.length > 0 && (
                                <div className="cart__packs">
                                    {packs.map(p => (
                                        <button
                                            key={p.units}
                                            type="button"
                                            className="cart__pack tnum"
                                            disabled={item.quantity + p.units > ceilingOf(item) + 1e-9}
                                            onClick={() => updateQuantity(lineIdOf(item), item.quantity + p.units)}
                                        >
                                            + {p.name} ({p.units})
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};
