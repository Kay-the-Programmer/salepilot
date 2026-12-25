import React from 'react';
import { Category } from '../../types';
import { InventoryFilter } from './stockStatus';

/**
 * The product list's filters, shared by the phone shell and the desktop page:
 * stock health (with counts — the fastest way to find what needs restocking),
 * category, and sort. Every chip is a 36px+ tap target and the rows scroll
 * sideways on a phone instead of wrapping.
 */

/** 'fix' is everything utils/productChecks flags; NeedsLook switches it on. */
export type StockFilter = InventoryFilter | 'fix';
export type ProductSort = 'name-asc' | 'name-desc' | 'stock-asc' | 'price-desc' | 'price-asc';

export const SORT_LABELS: Record<ProductSort, string> = {
    'name-asc': 'Name A–Z',
    'name-desc': 'Name Z–A',
    'stock-asc': 'Lowest stock',
    'price-desc': 'Price high–low',
    'price-asc': 'Price low–high',
};

const STATUS_CHIPS: Array<{ key: InventoryFilter; label: string; dot?: string }> = [
    { key: 'all', label: 'All' },
    { key: 'low', label: 'Low', dot: 'bg-warning' },
    { key: 'out', label: 'Out', dot: 'bg-danger' },
    // Reached from a link; on the page itself NeedsLook covers it.
    { key: 'unpriced', label: 'No price', dot: 'bg-primary' },
    // By kind (utils/itemKind): shown only when the shop has any.
    { key: 'made', label: 'Made to order', dot: 'bg-secondary' },
    { key: 'ingredient', label: 'Ingredients', dot: 'bg-brand-text-muted' },
];

const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={on}
        className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap border transition active:scale-95 ${on
            ? 'bg-primary text-on-primary border-primary'
            : 'bg-surface text-brand-text border-brand-border hover:border-primary/40'}`}
    >
        {children}
    </button>
);

const ProductFilterBar: React.FC<{
    categories: Category[];
    categoryFilter: string;
    setCategoryFilter: (id: string) => void;
    stockFilter: StockFilter;
    setStockFilter: (f: StockFilter) => void;
    /** How many products fall under each stock chip (before the stock filter). */
    counts: Record<InventoryFilter, number>;
    sort: ProductSort;
    setSort: (s: ProductSort) => void;
    /** Shown count, after every filter. */
    total: number;
    /** The needs-a-look panel already offers these. */
    hideUnpriced?: boolean;
    className?: string;
}> = ({ categories, categoryFilter, setCategoryFilter, stockFilter, setStockFilter, counts, sort, setSort, total, hideUnpriced, className = '' }) => {
    const filtered = stockFilter !== 'all' || categoryFilter !== 'all';
    return (
        <div className={`space-y-2.5 ${className}`}>
            {/* Stock health, on one scrolling row */}
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
                {STATUS_CHIPS.filter(c => c.key === 'all' || stockFilter === c.key || (counts[c.key] > 0 && !(c.key === 'unpriced' && hideUnpriced))).map(c => (
                    <Chip key={c.key} on={stockFilter === c.key} onClick={() => setStockFilter(c.key)}>
                        {c.dot && <span aria-hidden className={`w-2 h-2 rounded-full ${c.dot}`} />}
                        {c.label}
                        <span className={`tabular-nums text-xs ${stockFilter === c.key ? 'opacity-80' : 'text-brand-text-muted'}`}>{counts[c.key]}</span>
                    </Chip>
                ))}
            </div>

            {/* Category · clear · sort. The count is on the chips and the pager. */}
            <div className="flex items-center justify-between gap-2">
                <p className="sr-only" role="status">{total} {total === 1 ? 'product' : 'products'} shown</p>
                <div className="flex items-center gap-2 min-w-0">
                    {categories.length > 0 && (
                        <label className="relative min-w-0">
                            <span className="sr-only">Category</span>
                            <select
                                value={categoryFilter}
                                onChange={(e) => setCategoryFilter(e.target.value)}
                                className={`appearance-none h-9 pl-3.5 pr-8 rounded-full text-[16px] md:text-[13px] max-w-full truncate font-semibold border cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary ${categoryFilter !== 'all'
                                    ? 'bg-primary text-on-primary border-primary'
                                    : 'bg-surface text-brand-text border-brand-border'}`}
                            >
                                <option value="all">All categories</option>
                                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <svg aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-70" viewBox="0 0 20 20" fill="currentColor"><path d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" /></svg>
                        </label>
                    )}
                    {filtered && (
                        <button
                            type="button"
                            onClick={() => { setStockFilter('all'); setCategoryFilter('all'); }}
                            className="shrink-0 h-9 px-1 text-xs text-primary font-bold hover:underline"
                        >
                            Clear
                        </button>
                    )}
                </div>
                <label className="relative shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-brand-text-muted">
                    <svg aria-hidden className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M3 6h13M3 12h9M3 18h5M17 8v12m0 0-3-3m3 3 3-3" /></svg>
                    <span className="sr-only">Sort by</span>
                    <select
                        value={sort}
                        onChange={(e) => setSort(e.target.value as ProductSort)}
                        className="appearance-none bg-transparent h-9 pr-1 text-[16px] md:text-xs font-semibold text-brand-text outline-none cursor-pointer"
                    >
                        {(Object.keys(SORT_LABELS) as ProductSort[]).map(k => <option key={k} value={k}>{SORT_LABELS[k]}</option>)}
                    </select>
                </label>
            </div>
        </div>
    );
};

export default ProductFilterBar;
