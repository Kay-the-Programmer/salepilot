import React from 'react';
import { Product } from '../../types';
import { buildAssetUrl } from '../../services/api';
import { ProductPlaceholderIcon, productImageUrl } from '../products/productImage';

/**
 * Photo, name, SKU and one badge — the card the till's stock dialogs show so
 * the cashier can see they are talking about the right product.
 *
 * The Low Stock and Out of Stock dialogs each held their own copy, identical
 * down to the placeholder icon and the 16×16 image box. Only the badge
 * differed: "3 left" in amber against "0 in stock" in red. So the badge is
 * the prop and the rest is shared.
 *
 * Painted in the app's semantic tokens, not fixed slate, so it reads in dark
 * mode as well as light.
 */
export const ProductSummaryCard: React.FC<{
    product: Product;
    /** The stock badge, and anything else that belongs beside it. */
    badge?: React.ReactNode;
}> = ({ product, badge }) => (
    <div className="bg-surface-variant rounded-xl p-4 border border-brand-border">
        <div className="flex items-center gap-3">
            {productImageUrl(product) ? (
                <img
                    src={buildAssetUrl(productImageUrl(product)!)}
                    alt={product.name}
                    className="w-16 h-16 object-cover rounded-lg"
                />
            ) : (
                <div className="w-16 h-16 bg-surface rounded-lg border border-brand-border flex items-center justify-center">
                    <ProductPlaceholderIcon className="w-8 h-8 text-brand-text-muted" />
                </div>
            )}
            <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-brand-text text-sm">{product.name}</h4>
                <p className="text-xs text-brand-text-muted mt-0.5">SKU: {product.sku || 'N/A'}</p>
                {badge && <div className="mt-1 flex items-center gap-2 flex-wrap">{badge}</div>}
            </div>
        </div>
    </div>
);

export default ProductSummaryCard;
