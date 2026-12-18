import React from 'react';
import { Product } from '@/types.ts';
import {
    ArrowLeftIcon,
} from '@/components/icons';

interface ProductDetailHeaderProps {
    product: Product;
    onBack?: () => void;
}

const ProductDetailHeader: React.FC<ProductDetailHeaderProps> = ({
    product,
    onBack
}) => {
    return (
        <header className="sp-detailhead flex-none px-3 sm:px-6 h-14 md:h-16 bg-surface border-b border-brand-border flex items-center gap-2 sticky top-0 z-30 w-full">
            {/* The detail view is full-screen, so the back button shows on every
                breakpoint — it's the only way back to the product list. */}
            {onBack && (
                <button
                    onClick={onBack}
                    className="shrink-0 w-11 h-11 -ml-1 flex items-center justify-center rounded-full text-brand-text-muted hover:bg-surface-variant active:scale-90 transition-colors"
                    aria-label="Back to product list"
                    title="Back to product list"
                >
                    <ArrowLeftIcon className="w-6 h-6" />
                </button>
            )}
            <div className="min-w-0">
                <h1 className="text-base md:text-lg font-bold text-brand-text truncate leading-tight">
                    {product.name}
                </h1>
                <p className="text-xs text-brand-text-muted truncate">SKU: {product.sku || 'N/A'}</p>
            </div>
        </header>
    );
};

export default ProductDetailHeader;
