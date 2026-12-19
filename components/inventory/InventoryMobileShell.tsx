import React, { useState } from 'react';
import InventoryViewTabs, { InventoryView, ViewsInUse } from './InventoryViewTabs';
import { useNavigate } from 'react-router-dom';
import { Product, Category, StoreSettings, User } from '../../types';
import Logo from '../../assets/logo.png';
import ProductRow from './ProductRow';
import InventoryActionsSheet, { InventoryAction } from './InventoryActionsSheet';

interface InventoryMobileShellProps {
    products: Product[]; // already filtered + sorted
    categories: Category[];
    storeSettings: StoreSettings;
    user: User;
    searchTerm: string;
    setSearchTerm: (s: string) => void;
    categoryFilter: string; // 'all' or a category id
    setCategoryFilter: (id: string) => void;
    /** Which half of the app the phone is looking at. */
    activeTab: 'products' | 'categories';
    /** Which optional views (Sizes, Expiry) this shop uses. */
    viewsInUse?: ViewsInUse;
    /** The section's four views; sizes and expiry arrive ready-made in depthSlot. */
    view?: InventoryView;
    onViewChange?: (v: InventoryView) => void;
    depthSlot?: React.ReactNode;
    topSlot?: React.ReactNode;
    setActiveTab: (tab: 'products' | 'categories') => void;
    /**
     * The categories list, rendered when that tab is on.
     *
     * Passed in rather than built here so the phone shows the very same
     * `CategoryList` the desktop does — the alternative was a second
     * category list that would have drifted from the first.
     */
    categoriesSlot?: React.ReactNode;
    sortOrder: 'asc' | 'desc';
    onToggleSort: () => void;
    onSelectProduct: (product: Product) => void;
    selectedProductId?: string | null;
    onAddProduct: () => void;
    onScan: () => void;
    /** Opens the stock sheet from a card; omit to hide the + Stock button. */
    onQuickStock?: (product: Product) => void;
    canManage: boolean;
    isLoading: boolean;
    /** Opens the type-a-barcode lookup. */
    onManualLookup: () => void;
    showArchived: boolean;
    setShowArchived: (show: boolean) => void;
    onImportCsv?: () => void;
    onExportCsv: () => void;
    onExportLowStock: () => void;
    onAddCategory?: () => void;
    onWholesale?: () => void;
    /** Stock-health / category / sort filters, built by the page (shared with desktop). */
    filterBar?: React.ReactNode;
    /** When rendered inside the standalone Inventory app (which already has a top
     *  bar), hide this shell's brand row so there's only one mobile header. */
    embedded?: boolean;
}

/** A 24×24 stroked path, the icon shape every row in the actions sheet uses. */
const Glyph: React.FC<{ d: string }> = ({ d }) => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d} />
    </svg>
);

/**
 * Everything that is not search, scan or Add: the same list on a phone and on
 * desktop, behind one More button, so the toolbar holds three things.
 */
export function buildInventoryActions({ onManualLookup, showArchived, setShowArchived, onExportLowStock, onExportCsv, onImportCsv, onAddCategory, onWholesale, canManage }: {
    onManualLookup: () => void; showArchived: boolean; setShowArchived: (v: boolean) => void;
    onExportLowStock: () => void; onExportCsv: () => void; onImportCsv?: () => void; onAddCategory?: () => void; onWholesale?: () => void; canManage: boolean;
}): InventoryAction[] {
const actions: InventoryAction[] = [
    {
        id: 'lookup',
        label: 'Look up a barcode',
        hint: 'Type a barcode to find the product',
        icon: <Glyph d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 13.5 9.375v-4.5ZM13.5 13.5h.75v.75h-.75v-.75ZM19.5 13.5h.75v.75h-.75v-.75ZM13.5 19.5h.75v.75h-.75v-.75ZM19.5 19.5h.75v.75h-.75v-.75Z" />,
        onClick: onManualLookup,
    },
    {
        id: 'archived',
        label: showArchived ? 'Hide archived products' : 'Show archived products',
        icon: <Glyph d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0-3-3m3 3 3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />,
        onClick: () => setShowArchived(!showArchived),
        active: showArchived,
    },
    {
        id: 'low-stock',
        label: 'Low-stock report',
        hint: 'A PDF of everything running out',
        icon: <Glyph d="M12 10v6m0 0-3-3m3 3 3-3m2 8H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2Z" />,
        onClick: onExportLowStock,
    },
    {
        id: 'export-csv',
        label: 'Export to CSV',
        hint: 'These products, as a spreadsheet',
        icon: <Glyph d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />,
        onClick: onExportCsv,
    },
];

if (canManage && onWholesale) {
    actions.unshift({
        id: 'wholesale',
        label: 'Wholesale prices',
        hint: 'Set wholesale and carton prices for all products',
        icon: <Glyph d="m20.25 7.5-8.25 4.5-8.25-4.5m16.5 0L12 3 3.75 7.5m16.5 0v9L12 21m0-9v9m0 0-8.25-4.5v-9" />,
        onClick: onWholesale,
    });
}

if (canManage && onImportCsv) {
    actions.push({
        id: 'import-csv',
        label: 'Import from CSV',
        hint: 'Add or update products in bulk',
        icon: <Glyph d="M12 16.5V9.75m0 0-3 3m3-3 3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z" />,
        onClick: onImportCsv,
    });
}

if (canManage && onAddCategory) {
    actions.push({
        id: 'new-category',
        label: 'New category',
        icon: <Glyph d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z" />,
        onClick: onAddCategory,
    });
}

    return actions;
}

export const InventoryMobileShell: React.FC<InventoryMobileShellProps> = ({
    products,
    categories,
    storeSettings,
    user,
    searchTerm,
    setSearchTerm,
    activeTab,
    setActiveTab,
    categoriesSlot,
    onSelectProduct,
    selectedProductId,
    onAddProduct,
    onScan,
    onQuickStock,
    canManage,
    isLoading,
    onManualLookup,
    showArchived,
    setShowArchived,
    onImportCsv,
    onExportCsv,
    onExportLowStock,
    onAddCategory,
    onWholesale,
    embedded = false,
    view,
    viewsInUse,
    onViewChange,
    depthSlot,
    topSlot,
    filterBar,
}) => {
    const navigate = useNavigate();
    const [actionsOpen, setActionsOpen] = useState(false);
    const onProducts = activeTab === 'products';

    const categoryName = (id?: string) => (id ? (categories.find(c => c.id === id)?.name || 'Uncategorized') : 'Uncategorized');

    const initials = (user?.name || user?.email || 'U')
        .replace(/[^a-zA-Z ]/g, '').trim().split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase() || 'U';

    // Everything the desktop toolbar offers that will not fit on a phone's
    // top row. The view-mode toggle is deliberately absent: the phone has one
    // view, cards, so there is nothing to toggle between.
    const actions = buildInventoryActions({ onManualLookup, showArchived, setShowArchived, onExportLowStock, onExportCsv, onImportCsv, onAddCategory, onWholesale, canManage });

    return (
        // ONE scroller for the whole view. The tabs and category chips scroll
        // away with the list and only the search row stays pinned, so a short
        // phone gives the products the room, not three stacked header rows.
        <div className="md:hidden flex-1 min-h-0 overflow-y-auto bg-background">
            {!embedded && (
            <header className="bg-surface px-4 py-3">
                {!embedded && (
                    <div className="flex items-center justify-between">
                        <img src={Logo} alt="SalePilot" className="h-8 w-auto object-contain" />
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => navigate('/notify')}
                                className="relative p-2 text-brand-text-muted rounded-full hover:bg-surface-variant active:scale-90 transition-transform"
                                aria-label="Notifications"
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
                            </button>
                            <div className="w-8 h-8 rounded-full bg-success-muted text-primary flex items-center justify-center text-xs font-bold">
                                {initials}
                            </div>
                        </div>
                    </div>
                )}
            </header>
            )}

            {/* The section's views — Products, Categories, Sizes, Expiry. */}
            <div className="bg-surface px-4 border-b border-brand-border">
                <InventoryViewTabs inUse={viewsInUse} value={view ?? activeTab} onChange={v => (onViewChange ? onViewChange(v) : (v === 'products' || v === 'categories') && setActiveTab(v))} />
            </div>

            {depthSlot ? <div className="pb-32">{depthSlot}</div> : <>
            {topSlot && <div className="[&>*]:!my-0 px-3 pt-3">{topSlot}</div>}
            <div className="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-brand-border px-4 py-2 flex flex-col gap-2">

                {/* Search (with inline scan) + Add */}
                <div className="flex items-center gap-2">
                    <div className="flex-1 flex items-center h-11 px-3 rounded-lg bg-surface-variant border-2 border-transparent transition-colors focus-within:bg-surface focus-within:border-secondary">
                    <svg className="w-4 h-4 text-brand-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder={onProducts ? 'Search products or SKUs…' : 'Search categories…'}
                        aria-label={onProducts ? 'Search products' : 'Search categories'}
                        className="w-full bg-transparent border-none outline-none focus:ring-0 text-sm mx-2 text-brand-text placeholder:text-brand-text-muted"
                    />
                    {searchTerm && (
                        <button
                            onClick={() => setSearchTerm('')}
                            className="shrink-0 w-6 h-6 flex items-center justify-center rounded-full text-brand-text-muted active:scale-90 transition"
                            aria-label="Clear search"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    )}
                    {onProducts && (
                        <>
                            <span className="shrink-0 w-px h-5 bg-brand-border mx-1" />
                            <button
                                type="button"
                                onClick={onScan}
                                className="shrink-0 -mr-1 w-7 h-7 flex items-center justify-center rounded-md text-brand-text-muted active:scale-90 transition"
                                aria-label="Scan barcode"
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8V6a2 2 0 0 1 2-2h2" /><path d="M17 4h2a2 2 0 0 1 2 2v2" /><path d="M21 16v2a2 2 0 0 1-2 2h-2" /><path d="M7 20H5a2 2 0 0 1-2-2v-2" /><path d="M7 12h10" /></svg>
                            </button>
                        </>
                    )}
                    </div>
                    {/* The rest of the desktop toolbar, one tap away. */}
                    {onProducts && (
                        <button
                            type="button"
                            onClick={() => setActionsOpen(true)}
                            className={`shrink-0 w-11 h-11 flex items-center justify-center rounded-lg border transition-transform active:scale-95 ${showArchived
                                ? 'bg-primary/10 border-primary/40 text-primary'
                                : 'bg-surface-variant border-brand-border text-brand-text-muted'}`}
                            aria-label="More inventory actions"
                            aria-haspopup="dialog"
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                <circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" />
                            </svg>
                        </button>
                    )}
                    {canManage && (
                        <button
                            onClick={onProducts ? onAddProduct : (onAddCategory ?? onAddProduct)}
                            className="shrink-0 w-11 h-11 flex items-center justify-center rounded-lg bg-primary text-on-primary active:scale-95 transition-transform"
                            aria-label={onProducts ? 'Add product' : 'Add category'}
                        >
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /><path d="M12 5v14" /></svg>
                        </button>
                    )}
                </div>

            </div>

            {/* Categories — the very same list the desktop renders, handed in
                by the page rather than rebuilt here. */}
            {!onProducts && (
                <main className="p-3 pb-32">
                    {categoriesSlot}
                </main>
            )}

            {/* Products — filters scroll away, the search row stays pinned. */}
            {onProducts && (
            <main className="px-4 pt-3 pb-32">
                {filterBar && <div className="mb-3">{filterBar}</div>}

                {isLoading ? (
                    <div className="bg-surface rounded-xl border border-brand-border divide-y divide-brand-border overflow-hidden" aria-busy="true">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} className="flex items-center gap-3 px-3 py-3 h-[72px]">
                                <div className="w-12 h-12 rounded-lg bg-surface-variant animate-pulse" />
                                <div className="flex-1 space-y-2"><div className="h-3.5 w-2/3 rounded bg-surface-variant animate-pulse" /><div className="h-3 w-1/3 rounded bg-surface-variant animate-pulse" /></div>
                                <div className="h-4 w-14 rounded bg-surface-variant animate-pulse" />
                            </div>
                        ))}
                    </div>
                ) : products.length === 0 ? (
                    <div className="flex flex-col items-center justify-center text-center py-14 px-6 bg-surface rounded-xl border border-dashed border-brand-border">
                        <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.27 9 5.15" /><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.27 6.96 8.73 5.05 8.73-5.05" /><path d="M12 22.08V12" /></svg>
                        </div>
                        <p className="text-base font-semibold text-brand-text">{searchTerm ? 'No matches' : 'No products here'}</p>
                        <p className="text-sm text-brand-text-muted mt-1">{searchTerm ? `Nothing matches “${searchTerm}”.` : 'Try another filter, or add a product.'}</p>
                        {searchTerm ? (
                            <button type="button" onClick={() => setSearchTerm('')} className="mt-4 h-11 px-5 rounded-lg border border-brand-border text-sm font-semibold text-brand-text active:scale-95 transition">Clear search</button>
                        ) : canManage && (
                            <button type="button" onClick={onAddProduct} className="mt-4 h-11 px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold active:scale-95 transition">Add product</button>
                        )}
                    </div>
                ) : (
                    <div className="bg-surface rounded-xl border border-brand-border divide-y divide-brand-border overflow-hidden">
                        {products.map(p => (
                            <ProductRow
                                key={p.id}
                                product={p}
                                categoryName={categoryName(p.categoryId)}
                                storeSettings={storeSettings}
                                isSelected={selectedProductId === p.id}
                                onSelect={() => onSelectProduct(p)}
                                onQuickStock={onQuickStock ? () => onQuickStock(p) : undefined}
                            />
                        ))}
                    </div>
                )}
            </main>
            )}
            </>}

            <InventoryActionsSheet
                open={actionsOpen}
                onClose={() => setActionsOpen(false)}
                actions={actions}
            />
        </div>
    );
};

export default InventoryMobileShell;
