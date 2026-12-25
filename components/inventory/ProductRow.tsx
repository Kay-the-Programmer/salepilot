import React from 'react';
import { Product, StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { buildAssetUrl } from '../../services/api';
import { productImageUrl } from '../products/productImage';
import { asNumber, stockStatus, StockKey } from './stockStatus';
import QuickStockButton from './QuickStockButton';
import { isCounted } from '../../utils/itemKind';
import type { ProductIssue } from '../../utils/productChecks';

/**
 * ONE product row for every inventory list — the phone shell and the desktop
 * table render this same component, so the two can't drift apart.
 *
 * Below `lg` (and always when `table` is off) it is a compact two-line row:
 * thumbnail · name/meta · price/stock. With `table` on, from `lg` up it lays
 * its cells on the same grid as <ProductTableHead>, so columns line up.
 */

/** Grid template shared by the table head and every table row. */
const cols = (showProfit: boolean) => (showProfit
    ? 'lg:grid lg:grid-cols-[minmax(0,2.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_112px]'
    : 'lg:grid lg:grid-cols-[minmax(0,2.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_112px]');

export const STOCK_TONE: Record<StockKey, { text: string; dot: string; chip: string }> = {
    unpriced: { text: 'text-primary', dot: 'bg-primary', chip: 'bg-primary/10 text-primary' },
    out: { text: 'text-danger', dot: 'bg-danger', chip: 'bg-danger-muted text-danger' },
    low: { text: 'text-warning', dot: 'bg-warning', chip: 'bg-warning-muted text-warning' },
    ok: { text: 'text-brand-text-muted', dot: 'bg-success', chip: 'bg-success-muted text-primary' },
    made: { text: 'text-brand-text-muted', dot: 'bg-secondary', chip: 'bg-secondary/10 text-brand-text' },
};

const initialsOf = (name: string) =>
    name.replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';

/** Square product thumbnail; falls back to the name's initials. */
export const ProductThumb: React.FC<{ product: Product; size?: 'sm' | 'md' }> = ({ product, size = 'md' }) => {
    const [err, setErr] = React.useState(false);
    const url = React.useMemo(() => {
        const u = productImageUrl(product);
        if (!u) return null;
        return u.startsWith('data:') || /^https?:\/\//i.test(u) ? u : buildAssetUrl(u);
    }, [product.imageUrls]);
    React.useEffect(() => setErr(false), [url]);
    const box = size === 'sm' ? 'w-10 h-10 text-xs' : 'w-12 h-12 text-sm';
    return (
        <div className={`${box} shrink-0 rounded-lg overflow-hidden bg-surface-variant flex items-center justify-center font-bold text-brand-text-muted`}>
            {url && !err
                ? <img src={url} alt="" loading="lazy" onError={() => setErr(true)} className="w-full h-full object-cover" />
                : <span aria-hidden>{initialsOf(product.name)}</span>}
        </div>
    );
};

const BulkTick: React.FC<{ checked: boolean; onToggle: () => void; label: string }> = ({ checked, onToggle, label }) => (
    // A 44px hit area around a small box; stops short of the row, which would open the product.
    <label
        onClick={(e) => e.stopPropagation()}
        className="shrink-0 -ml-2 w-9 h-11 flex items-center justify-center cursor-pointer"
    >
        <input
            type="checkbox"
            checked={checked}
            aria-label={`Select ${label}`}
            onChange={(e) => { e.stopPropagation(); onToggle(); }}
            className="h-4 w-4 cursor-pointer accent-primary"
        />
    </label>
);

export interface ProductRowProps {
    product: Product;
    categoryName: string;
    storeSettings: StoreSettings;
    onSelect: () => void;
    isSelected?: boolean;
    onQuickStock?: () => void;
    bulkChecked?: boolean;
    onToggleBulk?: () => void;
    /** Lay out as table cells from `lg` up (desktop list). */
    table?: boolean;
    /** Cost and profit are the owner's business, not every cashier's. */
    showProfit?: boolean;
    /** The thing to put right on this product, said on the row. */
    issue?: ProductIssue;
    onFix?: () => void;
}

const ProductRow: React.FC<ProductRowProps> = React.memo(({
    product, categoryName, storeSettings, onSelect, isSelected, onQuickStock, bulkChecked, onToggleBulk, table, showProfit = false, issue, onFix,
}) => {
    // On a narrow row, what is wrong needs the width more than a picture does.
    const roomForWhy = !!issue && !table;
    const stock = asNumber(product.stock);
    const status = stockStatus(product, storeSettings);
    const tone = STOCK_TONE[status.key];
    const unit = product.unitOfMeasure === 'kg' ? 'kg' : stock === 1 ? 'unit' : 'units';
    const archived = product.status === 'archived';
    const price = asNumber(product.price);
    const cost = asNumber(product.costPrice);

    const priceText = price > 0
        ? <>{formatCurrency(price, storeSettings)}{product.unitOfMeasure === 'kg' && <span className="text-xs font-medium text-brand-text-muted">/kg</span>}</>
        : <span className="text-primary text-sm">Set price</span>;

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onSelect}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
            aria-current={isSelected ? 'true' : undefined}
            className={`group relative flex items-center gap-3 px-3 sm:px-4 py-3 min-h-[72px] cursor-pointer outline-none transition-colors
                hover:bg-surface-variant/50 active:bg-surface-variant focus-visible:bg-surface-variant/70
                ${isSelected ? 'bg-primary/5' : ''} ${archived ? 'opacity-60' : ''}
                ${table ? `${cols(showProfit)} lg:gap-4 lg:min-h-[64px] lg:py-2.5` : ''}`}
        >
            {isSelected && <span aria-hidden className="absolute left-0 inset-y-2 w-[3px] rounded-r bg-primary" />}

            {/* Product: thumb + name + meta */}
            <div className="flex items-center gap-3 min-w-0 flex-1">
                {onToggleBulk && !roomForWhy && <BulkTick checked={!!bulkChecked} onToggle={onToggleBulk} label={product.name} />}
                {!roomForWhy && <ProductThumb product={product} />}
                <div className="min-w-0 flex-1">
                    <h3 className={`text-[15px] font-semibold leading-snug line-clamp-2 break-words ${table ? 'lg:line-clamp-1' : ''} ${isSelected ? 'text-primary' : 'text-brand-text'}`}>
                        {product.name}
                    </h3>
                    {issue ? (
                        <p className={`mt-0.5 text-xs font-semibold ${issue.id === 'loss' || issue.id === 'extra-zero' ? 'text-danger' : 'text-warning'}`}>{issue.text}</p>
                    ) : (
                        <p className="mt-0.5 text-xs text-brand-text-muted truncate">
                            {archived && <span className="font-semibold">Archived · </span>}
                            {product.itemKind === 'ingredient' && <span className="font-semibold">Ingredient · </span>}
                            {categoryName}
                        </p>
                    )}
                </div>
            </div>

            {/* Compact (phone / narrow) trailing block: price over stock. */}
            <div className={`shrink-0 text-right ${table ? 'lg:hidden' : ''}`}>
                <p className="text-[15px] font-bold tabular-nums text-brand-text leading-snug">{priceText}</p>
                <p className={`mt-0.5 inline-flex items-center gap-1.5 text-xs tabular-nums font-medium ${tone.text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} aria-hidden />
                    {status.key === 'made' || status.label === 'Sold out' ? status.label : status.key === 'out' ? 'Out of stock' : `${stock} ${unit}`}
                </p>
            </div>

            {/* Table cells (desktop) */}
            {table && <>
                <span className="hidden lg:block text-sm font-bold tabular-nums text-brand-text text-right">{priceText}</span>
                {showProfit && (
                    <span className={`hidden lg:block text-sm tabular-nums text-right ${price > 0 && cost > price ? 'text-danger font-semibold' : 'text-brand-text-muted'}`}>
                        {price > 0 && cost > 0
                            ? <>{formatCurrency(price - cost, storeSettings)} <span className="text-xs">({Math.round(((price - cost) / price) * 100)}%)</span></>
                            : '—'}
                    </span>
                )}
                <span className="hidden lg:flex items-center justify-end gap-2 text-sm tabular-nums text-right">
                    {isCounted(product)
                        ? <>
                            {status.key !== 'ok' && status.key !== 'unpriced' && <span className={`px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap ${tone.chip}`}>{status.key === 'out' ? 'Out' : 'Low'}</span>}
                            <span className="font-semibold text-brand-text">{stock}{product.unitOfMeasure === 'kg' && ' kg'}</span>
                        </>
                        : <span className="text-xs font-medium text-brand-text-muted">{status.label === 'Sold out' ? 'Sold out' : 'Not counted'}</span>}
                </span>
            </>}

            {issue && onFix ? (
                <button type="button" onClick={(e) => { e.stopPropagation(); onFix(); }} onKeyDown={e => e.stopPropagation()}
                    aria-label={`Fix ${product.name}`}
                    className="shrink-0 justify-self-end h-9 min-w-[56px] px-3 rounded-lg bg-primary text-on-primary text-xs font-bold active:scale-95 transition">
                    Fix
                </button>
            ) : onQuickStock
                ? <QuickStockButton productName={product.name} onClick={onQuickStock} className="justify-self-end" />
                : table && <span className="hidden lg:block" />}
        </div>
    );
});

/** Column labels for the desktop table; same grid as the rows. */
export const ProductTableHead: React.FC<{ hasBulk: boolean; showProfit: boolean }> = ({ hasBulk, showProfit }) => (
    <div className={`hidden ${cols(showProfit)} lg:gap-4 items-center px-4 h-10 border-b border-brand-border bg-surface-variant/40 text-xs font-semibold text-brand-text-muted`}>
        <span className={hasBulk ? 'pl-[24px]' : ''}>Product</span>
        <span className="text-right">Sells for</span>
        {showProfit && <span className="text-right">You make</span>}
        <span className="text-right">In stock</span>
        <span />
    </div>
);

export default ProductRow;
