import React from 'react';
import { Product, CartItem, StoreSettings } from '../../types';
import { buildAssetUrl } from '@/services/api';
import { formatCurrency } from '../../utils/currency';
import PosIcon from './PosIcon';
import { ProductPlaceholderIcon, productImageUrl } from '../products/productImage';

interface ProductCardProps {
    product: Product;
    cartItem?: CartItem;
    storeSettings: StoreSettings;
    addToCart: (product: Product) => void;
    onLowStockAlert: (product: Product) => void;
    /**
     * Render as a MENU tile: the dish name large, the price beside it, and no
     * picture.
     *
     * A menu has no photographs. Left as the ordinary product tile, a
     * restaurant's grid is a hundred identical grey placeholder squares with
     * the one thing that matters — the name — shrunk into a caption underneath.
     */
    menuStyle?: boolean;
}

/**
 * The thing a cashier taps to sell something.
 *
 * Styled entirely by the till's own stylesheet (`.prodcard` / `.menutile` in
 * pages/sale-v2.css), which is driven by the --v2-* tokens — so the card, its
 * price chip, its in-cart ring and its + follow the theme instead of carrying
 * their own colours. There were two further variants here, a glass "list" row
 * and a "mobile" tile, each with a hand-written light palette; neither was
 * rendered anywhere, and both were a standing invitation to ship a card that
 * ignores dark mode. The till renders this one, at every width.
 */
export const ProductCard: React.FC<ProductCardProps> = ({
    product,
    cartItem,
    storeSettings,
    addToCart,
    onLowStockAlert,
    menuStyle,
}) => {
    const numericStock = parseFloat(String((product as any).stock)) || 0;
    /**
     * Does this item count stock?
     *
     * A made-to-order menu item sits at zero forever, and the card treats zero
     * as sold out — so without this a restaurant's whole menu would render
     * greyed out and unclickable. Nothing to count also means nothing to warn
     * about, so the low-stock bell is withheld too.
     */
    const counted = product.trackStock !== false;
    const isSoldOut = counted && numericStock === 0;
    const isLowStock = counted && numericStock > 0 && numericStock <= (product.reorderPoint || storeSettings.lowStockThreshold);
    const img = productImageUrl(product);

    if (menuStyle) {
        return (
            <button
                type="button"
                onClick={() => !isSoldOut && addToCart(product)}
                disabled={isSoldOut}
                className={`menutile${cartItem ? ' menutile--incart' : ''}${isSoldOut ? ' menutile--soldout' : ''}`}
            >
                <span className="menutile__name">{product.name}</span>
                <span className="menutile__foot">
                    <span className="menutile__price tnum">{formatCurrency(product.price, storeSettings)}</span>
                    {cartItem && <span className="menutile__qty">{cartItem.quantity}</span>}
                    {isSoldOut && <span className="menutile__tag">Sold out</span>}
                    {isLowStock && <span className="menutile__tag menutile__tag--low">{numericStock} left</span>}
                </span>
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={() => !isSoldOut && addToCart(product)}
            disabled={isSoldOut}
            className={`prodcard${cartItem ? ' prodcard--incart' : ''}${isSoldOut ? ' prodcard--soldout' : ''}`}
        >
            <div className="prodcard__art">
                {img
                    ? <img src={buildAssetUrl(img)} alt={product.name} />
                    : <ProductPlaceholderIcon style={{ width: 40, height: 40 }} />}
                <span className="prodcard__price tnum">{formatCurrency(product.price, storeSettings)}</span>
                {isSoldOut ? (
                    <span className="prodcard__tag prodcard__tag--soldout">Sold Out</span>
                ) : isLowStock ? (
                    <span
                        className="prodcard__tag prodcard__tag--low"
                        role="button"
                        title="Alert about low stock"
                        onClick={(e) => { e.stopPropagation(); onLowStockAlert(product); }}
                    >
                        <PosIcon name="notifications_active" size={12} fill={1} /> {numericStock} left
                    </span>
                ) : null}
            </div>

            <div className="prodcard__body">
                <h3>{product.name}</h3>
                {product.sku && <p>{product.sku}</p>}
            </div>

            {cartItem ? (
                <span className="prodcard__qty tnum">{cartItem.quantity}</span>
            ) : (
                <span className="prodcard__add">
                    <PosIcon name="add" size={20} weight={700} />
                </span>
            )}
        </button>
    );
};

export default ProductCard;
