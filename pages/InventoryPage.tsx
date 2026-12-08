import React, { useState, useMemo, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { Product, Category, Supplier, StoreSettings, User, Account, PurchaseOrder } from '../types';

import ProductList from '../components/ProductList';
import { useConfirm } from '../components/ui/useConfirm';
import {
    BulkActionBar,
    BulkCategoryModal,
    BulkPriceModal,
    PriceChange,
    applyPriceChange,
} from '../components/inventory/BulkActions';
import CategoryList from '../components/CategoryList';
import CategoryFormModal from '../components/CategoryFormModal';
import StockAdjustmentModal, { ReceiveLink } from '../components/StockAdjustmentModal';
import ReorderSheet from '../components/purchase-orders/ReorderSheet';
import LabelPrintModal from '../components/LabelPrintModal';
import ProductDetailView from '../components/products/ProductDetailView';
import ProductEditForm from '../components/products/ProductEditForm';
import ProductImportModal from '../components/products/ProductImportModal';
import { buildProductCsv, downloadCsv } from '../components/products/csv';
import { takePendingNewProduct } from '../utils/pendingProduct';
import CategoryDetailView from '../components/products/CategoryDetailView';
import { api } from '../services/api';
import Pagination from '../components/ui/Pagination';
import InventoryHeader from '../components/inventory/InventoryHeader';
import InventoryMobileShell from '../components/inventory/InventoryMobileShell';
import InventoryEmptyState from '../components/inventory/InventoryEmptyState';
import InventoryOnboardingHelpers from '../components/inventory/InventoryOnboardingHelpers';


// Lazy-loaded: the @zxing scanner bundle (~424 kB) loads only on first scan.
const UnifiedScannerModal = lazy(() => import('../components/UnifiedScannerModal'));
import LoadingSpinner from '../components/LoadingSpinner';

import { barcodeService } from '../services/barcodeService';
import BarcodeLookupModal from '../components/BarcodeLookupModal';
import { logEvent } from '../src/utils/analytics';
import { generateLowStockPDF } from '../utils/pdfExport';
import { useToast } from '../contexts/ToastContext';
import { useOnboarding } from '../contexts/OnboardingContext';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { ONBOARDING_ACTIONS } from '../services/onboardingService';
import { blankProduct } from '../components/products/productModel';

interface InventoryPageProps {
    products: Product[];
    categories: Category[];
    suppliers: Supplier[];
    accounts?: Account[];
    purchaseOrders: PurchaseOrder[];
    onSaveProduct: (product: Product | Omit<Product, 'id'>) => Promise<Product>;
    onDeleteProduct: (productId: string) => void;
    onArchiveProduct: (productId: string) => void;
    onStockChange: (productId: string, newStock: number) => void;
    onAdjustStock: (productId: string, newQuantity: number, reason: string) => void;
    onReceivePOItems?: (poId: string, items: { productId: string, quantity: number }[]) => Promise<unknown> | void;
    onSavePurchaseOrder?: (po: PurchaseOrder) => void;
    onSaveCategory?: (category: Category) => void | Promise<unknown>;
    onDeleteCategory?: (categoryId: string) => void;
    isLoading: boolean;
    error: string | null;
    onOpenSidebar?: () => void;
    storeSettings: StoreSettings;
    currentUser: User;
    /** True when hosted inside the standalone Inventory app (hides the duplicate mobile header). */
    embedded?: boolean;
    /** Re-pull products + categories — used after a bulk CSV import writes many rows. */
    onRefreshCatalog?: () => void | Promise<void>;
    /** Reload everything (orders included) after a reorder is placed. */
    onRefreshData?: () => void;
}

const InventoryPage: React.FC<InventoryPageProps> = ({
    products,
    categories,
    suppliers,
    accounts = [],
    purchaseOrders = [],
    onSaveProduct,
    onDeleteProduct,
    onArchiveProduct,
    onStockChange,
    onAdjustStock,
    onReceivePOItems,
    onSavePurchaseOrder,
    onSaveCategory,
    onDeleteCategory,
    isLoading,
    error,
    // onOpenSidebar is accepted for API compatibility but no longer used: the
    // desktop toolbar has no menu button and mobile uses InventoryMobileShell.
    storeSettings,
    currentUser,
    embedded = false,
    onRefreshCatalog,
    onRefreshData,
}) => {
    const { showToast } = useToast();
    const [importOpen, setImportOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [isEditingProduct, setIsEditingProduct] = useState(false); // Inline edit mode
    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
    const [showArchived, setShowArchived] = useState(false);
    const [categoryFilter, setCategoryFilter] = useState<string>('all'); // mobile category chip filter ('all' or category id)
    const [isStockModalOpen, setIsStockModalOpen] = useState(false);
    const [stockAdjustProduct, setStockAdjustProduct] = useState<Product | null>(null);
    const [stockAdjustInitialReason, setStockAdjustInitialReason] = useState<string | undefined>(undefined);
    // Product being reordered from its page (Reorder sheet).
    const [reorderProduct, setReorderProduct] = useState<Product | null>(null);
    const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
    const [productToPrint, setProductToPrint] = useState<Product | null>(null);
    const [isScanModalOpen, setIsScanModalOpen] = useState(false);
    const [isManualLookupOpen, setIsManualLookupOpen] = useState(false);



    // Category Management State
    const [activeTab, setActiveTab] = useState<'products' | 'categories'>('products');

    // Analytics for tab change
    useEffect(() => {
        logEvent('Inventory', 'navigate_tab', activeTab);
    }, [activeTab]);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<Category | null>(null);
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
    const [showFilters, setShowFilters] = useState(false);

    const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

    // ── Bulk selection ──
    const { confirm } = useConfirm();
    const [bulkIds, setBulkIds] = useState<Set<string>>(new Set());
    const [bulkPriceOpen, setBulkPriceOpen] = useState(false);
    const [bulkCategoryOpen, setBulkCategoryOpen] = useState(false);
    const [bulkBusy, setBulkBusy] = useState(false);

    const toggleBulkSelect = useCallback((productId: string) => {
        setBulkIds(prev => {
            const next = new Set(prev);
            if (next.has(productId)) next.delete(productId); else next.add(productId);
            return next;
        });
    }, []);

    const clearBulk = useCallback(() => setBulkIds(new Set()), []);

    /**
     * `?product=<id>` opens straight onto one product.
     *
     * This is how the command palette hands a search result over, so a match
     * lands on the record itself rather than dropping the user at the top of
     * the catalog to go looking for it a second time. Watched rather than read
     * once, because picking a second product from the palette while already on
     * this page changes the URL without remounting.
     */
    const { search } = useLocation();
    useEffect(() => {
        const id = new URLSearchParams(search).get('product');
        if (id) setSelectedProductId(id);
    }, [search]);
    const [detailedProduct, setDetailedProduct] = useState<Product | null>(null);
    const [detailIsLoading, setDetailIsLoading] = useState(false);
    const [detailError, setDetailError] = useState<string | null>(null);

    const isProductFormDirtyRef = useRef(false);

    const categoryMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
    const supplierMap = useMemo(() => new Map(suppliers.map(s => [s.id, s])), [suppliers]);

    // Superadmin counts as a manager here — in Store Mode they act as the store's admin.
    const canManageProducts = currentUser.role === 'admin' || currentUser.role === 'inventory_manager' || currentUser.role === 'superadmin';
    const { completeAction } = useOnboarding();

    // First-run CTAs (empty states own the "add your first X" guidance). Only
    // offered when the catalog is truly empty — never on a filtered/search miss.
    const handleAddFirstProduct = () => {
        handleOpenAddModal();
        completeAction(ONBOARDING_ACTIONS.ADDED_FIRST_PRODUCT);
    };
    const handleAddFirstCategory = () => {
        handleOpenAddCategoryModal();
        completeAction(ONBOARDING_ACTIONS.CREATED_FIRST_CATEGORY);
    };

    // Search Debouncing
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedSearchTerm(searchTerm);
            if (searchTerm.length > 2) {
                logEvent('Inventory', 'search', searchTerm);
            }
        }, 500);

        return () => clearTimeout(handler);
    }, [searchTerm]);

    useEffect(() => {
        if (selectedProductId) {
            const fetchProduct = async () => {
                setDetailIsLoading(true);
                setDetailError(null);
                try {
                    const product = await api.get<Product>(`/products/${selectedProductId}`);
                    setDetailedProduct(product);
                } catch (err: any) {
                    // Fallback to local state first
                    const local = products.find(p => p.id === selectedProductId) || null;
                    if (local) {
                        setDetailedProduct(local);
                        setDetailError(null);
                    } else {
                        // Lazy-load from IndexedDB as a deeper fallback
                        try {
                            const { dbService } = await import('../services/dbService');
                            const cached = await dbService.get<Product>('products', selectedProductId);
                            if (cached) {
                                setDetailedProduct(cached);
                                setDetailError(null);
                            } else {
                                setDetailedProduct(null);
                                setDetailError(err.message || 'Product details unavailable offline');
                            }
                        } catch (e: any) {
                            setDetailedProduct(null);
                            setDetailError(err.message || e?.message || 'Product details unavailable offline');
                        }
                    }
                } finally {
                    setDetailIsLoading(false);
                }
            };
            fetchProduct();
        } else {
            setDetailedProduct(null);
        }
    }, [selectedProductId, products]);

    const detailedCategory = useMemo(() => {
        if (!selectedCategoryId) return null;
        return categories.find(c => c.id === selectedCategoryId) || null;
    }, [selectedCategoryId, categories]);

    const subcategories = useMemo(() => {
        if (!selectedCategoryId) return [];
        return categories.filter(c => c.parentId === selectedCategoryId);
    }, [selectedCategoryId, categories]);

    const handleOpenAddModal = (initialValues?: Partial<Omit<Product, 'id'>>) => {
        const newProduct: Product = {
            // Empty ID signifies creation.
            id: '',
            ...blankProduct(storeSettings.skuPrefix),
            ...initialValues,
        };
        setEditingProduct(newProduct);
        setIsEditingProduct(true);
        setSelectedProductId(null);
    };

    const handleOpenEditModal = (product: Product) => {
        // Use inline edit form instead of modal
        setEditingProduct(product);
        setIsEditingProduct(true);
    };

    // When another app hands off a new product (e.g. a POS barcode scan of an
    // uncatalogued item), open the single Add Product form pre-filled on arrival.
    useEffect(() => {
        if (!canManageProducts) return;
        const pending = takePendingNewProduct();
        if (pending) {
            setActiveTab('products');
            handleOpenAddModal(pending);
        }
        // Run once on mount; handoff is consumed and cleared by takePendingNewProduct.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);



    /**
     * Write a few fields of an existing product to the server, then sync the
     * screen. The server's PUT keeps every column the body leaves out, so a
     * patch of just `{ price }` is safe. `onSaveProduct` alone only updates
     * local state for a product that already has an id (the full edit form
     * saves itself first), so it must not be the write.
     */
    const saveProductPatch = async (product: Product, patch: Partial<Product>): Promise<Product> => {
        const res = await api.put<Product>(`/products/${product.id}`, patch);
        const saved: Product = (res as any)?.offline || !(res as any)?.id
            ? { ...product, ...patch }
            : { ...product, ...(res as Product) };
        await onSaveProduct(saved);
        setDetailedProduct(prev => (prev && prev.id === product.id ? saved : prev));
        return saved;
    };

    const handleCloseEditForm = () => {
        setIsEditingProduct(false);
        setEditingProduct(null);
    };

    const handleSave = async (productData: Product | Omit<Product, 'id'>, opts?: { addAnother?: boolean }) => {
        try {
            const savedProduct = await onSaveProduct(productData);
            if (opts?.addAnother) {
                // Straight into the next one. Category and unit carry over: a
                // run of new products is usually a delivery of the same kind.
                handleOpenAddModal({
                    categoryId: savedProduct.categoryId,
                    unitOfMeasure: savedProduct.unitOfMeasure,
                });
            } else {
                handleCloseEditForm();
            }
            setSearchTerm('');
            setPage(1);

            if (detailedProduct && detailedProduct.id === savedProduct.id) {
                setDetailedProduct(savedProduct);
            }
            const eventType = 'id' in productData ? 'update_product' : 'create_product';
            logEvent('Inventory', eventType, savedProduct.name);
        } catch (error) {
            console.error("Failed to save product:", error);
        }
    };

    const handleOpenStockModal = (product: Product, initialReason?: string) => {
        setStockAdjustProduct(product);
        setStockAdjustInitialReason(initialReason);
        setIsStockModalOpen(true);
    };

    const handleCloseStockModal = () => {
        setIsStockModalOpen(false);
        setStockAdjustProduct(null);
        setStockAdjustInitialReason(undefined);
    };

    /** Open POs a reception of this product could be booked against. */
    const openPurchaseOrdersFor = (product: Product | null): PurchaseOrder[] =>
        !product || !onReceivePOItems ? [] : purchaseOrders.filter(po =>
            (po.status === 'ordered' || po.status === 'partially_received') &&
            po.items.some(item => item.productId === product.id));

    /** Supplier a fresh "received" PO record would be raised against, if any. */
    const newPoSupplierFor = (product: Product | null): Supplier | undefined =>
        !product || !onSavePurchaseOrder ? undefined
            : product.supplierId ? suppliers.find(s => s.id === product.supplierId) : suppliers[0];

    const handleSaveStockAdjustment = (productId: string, newQuantity: number, reason: string, link?: ReceiveLink) => {
        // Receptions carry their purchase-order choice from the sheet itself.
        // For "Receiving Stock", newQuantity is the delta, not the total.
        if (reason === 'Receiving Stock' && newQuantity > 0 && link && link.kind !== 'none') {
            const product = products.find(p => p.id === productId);
            if (product) {
                if (link.kind === 'po') receiveAgainstPO(product, newQuantity, link.po);
                else createReceivedPO(product, newQuantity);
                logEvent('Inventory', 'adjust_stock', reason);
                handleCloseStockModal();
                return;
            }
        }

        onAdjustStock(productId, newQuantity, reason);
        if (detailedProduct && detailedProduct.id === productId) {
            setDetailedProduct(prev => {
                if (!prev) return null;
                // API stock can arrive as a string (Postgres numeric) — coerce before
                // arithmetic, and keep kg at two decimals to avoid float noise.
                const isKg = prev.unitOfMeasure === 'kg';
                const current = Number(prev.stock) || 0;
                let nextStock = reason === 'Stock Count'
                    ? newQuantity
                    : Math.max(0, current + newQuantity);
                nextStock = isKg ? Math.round(nextStock * 100) / 100 : Math.round(nextStock);
                return { ...prev, stock: nextStock };
            });
        }
        logEvent('Inventory', 'adjust_stock', reason);
        handleCloseStockModal();
    };

    /** Book a reception against an open purchase order (the server moves the stock). */
    const receiveAgainstPO = (product: Product, quantity: number, po: PurchaseOrder) => {
        onReceivePOItems?.(po.id, [{ productId: product.id, quantity }]);
        applyLocalStockDelta(product.id, quantity);
    };

    /**
     * Record a reception as a fresh, already-received purchase order.
     *
     * A purchase order MUST reference a supplier (the column is NOT NULL with a
     * foreign key). Prefer the product's own supplier, then the store's first
     * supplier; with neither, the goods are received as a plain adjustment.
     */
    const createReceivedPO = (product: Product, quantity: number) => {
        const supplier = newPoSupplierFor(product);
        if (!supplier || !onSavePurchaseOrder) {
            showToast('No supplier is set for this product, so a purchase order can’t be created. Recorded the goods as a stock reception.', 'info');
            onAdjustStock(product.id, quantity, 'Receiving Stock');
            applyLocalStockDelta(product.id, quantity);
            return;
        }

        const cost = product.costPrice || 0;
        // Created as fully received: the PO carries the reception, and the stock +
        // GR/IR journal are posted by the "Receiving Stock" adjustment below.
        const newPO: PurchaseOrder = {
            id: `new_${Date.now()}`,
            poNumber: `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            supplierId: supplier.id,
            supplierName: supplier.name,
            status: 'received',
            items: [{
                productId: product.id,
                productName: product.name,
                sku: product.sku,
                quantity,
                costPrice: cost,
                receivedQuantity: quantity
            }],
            createdAt: new Date().toISOString(),
            orderedAt: new Date().toISOString(),
            receivedAt: new Date().toISOString(),
            subtotal: cost * quantity,
            shippingCost: 0,
            tax: 0,
            total: cost * quantity,
        };

        onSavePurchaseOrder(newPO);
        // Record the goods themselves as a signed DELTA — the backend adds it to
        // the current stock for every reason except 'Stock Count'.
        onAdjustStock(product.id, quantity, 'Receiving Stock');
        applyLocalStockDelta(product.id, quantity);
    };

    /** Optimistically mirror a stock delta on the open detail view (numeric-safe:
     *  API stock can arrive as a string, and kg stays at two decimals). */
    const applyLocalStockDelta = (productId: string, delta: number) => {
        setDetailedProduct(prev => {
            if (!prev || prev.id !== productId) return prev;
            const isKg = prev.unitOfMeasure === 'kg';
            const next = Math.max(0, (Number(prev.stock) || 0) + delta);
            return { ...prev, stock: isKg ? Math.round(next * 100) / 100 : Math.round(next) };
        });
    };

    const handleOpenAddCategoryModal = () => {
        setEditingCategory(null);
        setIsCategoryModalOpen(true);
    };

    const handleOpenEditCategoryModal = (category: Category) => {
        setEditingCategory(category);
        setIsCategoryModalOpen(true);
    };

    const handleCloseCategoryModal = () => {
        setIsCategoryModalOpen(false);
        setEditingCategory(null);
    };

    const handleSaveCategoryInternal = async (category: Category) => {
        if (onSaveCategory) {
            // Close only once it is saved: a refused save keeps what was typed.
            const ok = await onSaveCategory(category);
            if (ok === false) return;
            logEvent('Inventory', category.id ? 'update_category' : 'create_category', category.name);
        }
        handleCloseCategoryModal();
    };

    const handleOpenPrintModal = (product: Product) => {
        setProductToPrint(product);
        setIsPrintModalOpen(true);
        logEvent('Inventory', 'print_label', product.sku);
    };

    const handleClosePrintModal = () => {
        setIsPrintModalOpen(false);
        setProductToPrint(null);
    };

    const handleOpenDeleteModal = async (product: Product) => {
        const ok = await confirm({
            title: 'Delete Product',
            message: <p>Are you sure you want to permanently delete "<strong>{product.name}</strong>"? This action cannot be undone.</p>,
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!ok) return;
        onDeleteProduct(product.id);
        logEvent('Inventory', 'delete_product', product.id);
        handleBackToList();
    };

    const handleSelectProduct = async (product: Product) => {
        if (isEditingProduct && editingProduct && !editingProduct.id && isProductFormDirtyRef.current) {
            // A half-filled new product is the only thing here worth asking
            // about: switching away loses it, and nothing else does.
            const ok = await confirm({
                title: 'Discard New Product?',
                message: 'Are you sure you want to discard this new product? Any unsaved changes will be lost.',
                confirmLabel: 'Discard and View Details',
                danger: true,
            });
            if (!ok) return;
        }
        setSelectedProductId(product.id);
        setIsEditingProduct(false);
        setEditingProduct(null);
    };

    const handleSelectCategory = (categoryId: string) => {
        setSelectedCategoryId(categoryId);
    };

    const handleBackToList = () => {
        setSelectedProductId(null);
        setSelectedCategoryId(null);
        setSearchTerm('');
    };

    // Async because the export fetches the store logo before drawing.
    const handleExportLowStock = async () => {
        // Find all unarchived products below or at reorder point
        const lowStockProducts = products.filter(p => {
            if (p.status === 'archived') return false;
            const threshold = p.reorderPoint ?? storeSettings.lowStockThreshold;
            const currentStock = typeof p.stock === 'number' ? p.stock : parseFloat(p.stock as unknown as string) || 0;
            return currentStock <= threshold;
        });

        if (lowStockProducts.length === 0) {
            showToast('No products are currently low on stock', 'info');
            return;
        }

        try {
            await generateLowStockPDF(lowStockProducts, categories, storeSettings);
            showToast('Low stock report generated successfully', 'success');
            logEvent('Inventory', 'export_low_stock_pdf');
        } catch (err: any) {
            console.error('PDF Generation failed:', err);
            showToast(err.message || 'Failed to generate PDF', 'error');
        }
    };

    const filteredProducts = useMemo(() => {
        return products.filter(product => {
            if (!showArchived && product.status === 'archived') {
                return false;
            }

            if (categoryFilter !== 'all' && product.categoryId !== categoryFilter) {
                return false;
            }

            if (debouncedSearchTerm.trim() === '') return true;

            const term = debouncedSearchTerm.toLowerCase();
            const category = product.categoryId ? categoryMap.get(product.categoryId) : null;
            const supplier = product.supplierId ? supplierMap.get(product.supplierId) : null;

            return (
                product.name.toLowerCase().includes(term) ||
                product.sku.toLowerCase().includes(term) ||
                (product.barcode && product.barcode.toLowerCase().includes(term)) ||
                (category && category.name.toLowerCase().includes(term)) ||
                (supplier && supplier.name.toLowerCase().includes(term)) ||
                (product.brand && product.brand.toLowerCase().includes(term))
            );
        });
    }, [products, showArchived, categoryFilter, debouncedSearchTerm, categoryMap, supplierMap]);

    type SortBy = 'name' | 'price' | 'stock' | 'category' | 'sku';
    type SortOrder = 'asc' | 'desc';
    const [sortBy] = useState<SortBy>('name');
    const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

    const sortedProducts = useMemo(() => {
        const arr = [...filteredProducts];
        const getCategoryName = (p: Product) => (p.categoryId ? (categoryMap.get(p.categoryId)?.name || '') : '');
        arr.sort((a, b) => {
            let cmp = 0;
            switch (sortBy) {
                case 'price':
                    cmp = (a.price || 0) - (b.price || 0);
                    break;
                case 'stock':
                    cmp = (Number(a.stock) || 0) - (Number(b.stock) || 0);
                    break;
                case 'category':
                    cmp = getCategoryName(a).localeCompare(getCategoryName(b));
                    break;
                case 'sku':
                    cmp = (a.sku || '').localeCompare(b.sku || '');
                    break;
                case 'name':
                default:
                    cmp = (a.name || '').localeCompare(b.name || '');
            }
            return sortOrder === 'asc' ? cmp : -cmp;
        });
        return arr;
    }, [filteredProducts, sortBy, sortOrder, categoryMap]);

    /**
     * Writes the products currently in view to a CSV using the importer's own
     * columns, so the file can be edited and imported straight back — the same
     * round-trip used to move a catalogue between stores or bulk-edit prices.
     */
    const handleExportCsv = () => {
        if (sortedProducts.length === 0) {
            showToast('No products to export', 'info');
            return;
        }
        const csv = buildProductCsv(
            sortedProducts,
            id => (id ? categoryMap.get(id)?.name || '' : ''),
        );
        const stamp = new Date().toISOString().slice(0, 10);
        downloadCsv(`salepilot-products-${stamp}.csv`, csv);
        showToast(`Exported ${sortedProducts.length} product${sortedProducts.length === 1 ? '' : 's'}`, 'success');
        logEvent('Inventory', 'export_products_csv');
    };

    // ── Bulk edit ──

    /** The ticked products, in the order they appear on screen. */
    const bulkProducts = useMemo(
        () => sortedProducts.filter(p => bulkIds.has(p.id)),
        [sortedProducts, bulkIds],
    );

    /**
     * Write one change across every ticked product.
     *
     * Sequential on purpose. These go through the same per-product endpoint the
     * single edit form uses, which keeps the offline queue, the optimistic cache
     * and the audit trail behaving exactly as they already do — and firing forty
     * parallel writes at a small VM to save a second is a poor trade.
     *
     * A failure part-way does not roll back what already succeeded: the ones
     * that landed are correct, so the honest thing is to report the count and
     * leave the failures ticked to try again.
     */
    const runBulk = async (
        label: string,
        patchFor: (product: Product) => Partial<Product> | null,
    ) => {
        setBulkBusy(true);
        const failed: string[] = [];
        let done = 0;

        for (const product of bulkProducts) {
            const patch = patchFor(product);
            if (!patch) continue;
            try {
                await saveProductPatch(product, patch);
                done++;
            } catch {
                failed.push(product.id);
            }
        }

        setBulkBusy(false);
        setBulkIds(new Set(failed));
        await onRefreshCatalog?.();

        if (failed.length === 0) {
            showToast(`${label} ${done} product${done === 1 ? '' : 's'}`, 'success');
        } else {
            showToast(
                `${label} ${done}, but ${failed.length} failed — those are still selected.`,
                failed.length === bulkProducts.length ? 'error' : 'warning',
            );
        }
        logEvent('Inventory', 'bulk_edit', label);
    };

    const applyBulkPrice = async (change: PriceChange) => {
        setBulkPriceOpen(false);
        await runBulk('Repriced', product => applyPriceChange(product, change));
    };

    const applyBulkCategory = async (categoryId: string) => {
        setBulkCategoryOpen(false);
        await runBulk('Moved', () => ({ categoryId }));
    };

    /**
     * Put archived products back on the shelf.
     *
     * The archive endpoint takes an explicit `targetStatus`, so this is
     * idempotent — unlike the bare call, which toggles and would re-archive
     * anything that had already come back.
     */
    const restoreProducts = async (ids: string[]) => {
        const results = await Promise.allSettled(
            ids.map(id => api.patch(`/products/${id}/archive`, { targetStatus: 'active' })),
        );
        const failed = results.filter(r => r.status === 'rejected').length;
        await onRefreshCatalog?.();
        if (failed === 0) {
            showToast(`Restored ${ids.length} product${ids.length === 1 ? '' : 's'}`, 'success');
        } else {
            showToast(`Restored ${ids.length - failed}, but ${failed} could not be brought back.`, 'error');
        }
    };

    const archiveBulk = async () => {
        const ids = bulkProducts.map(p => p.id);
        const ok = await confirm({
            title: `Archive ${ids.length} product${ids.length === 1 ? '' : 's'}?`,
            message: 'Archived products stop appearing at the till. Their sales history is kept.',
            confirmLabel: 'Archive',
            danger: true,
        });
        if (!ok) return;

        setBulkBusy(true);
        for (const id of ids) onArchiveProduct(id);
        setBulkBusy(false);
        clearBulk();
        await onRefreshCatalog?.();
        showToast(`Archived ${ids.length} product${ids.length === 1 ? '' : 's'}`, 'success', {
            action: { label: 'Undo', onClick: () => { void restoreProducts(ids); } },
        });
        logEvent('Inventory', 'bulk_edit', 'archive');
    };

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(12);
    const totalPages = Math.max(1, Math.ceil(sortedProducts.length / pageSize));

    const paginatedProducts = useMemo(() => {
        const start = (page - 1) * pageSize;
        return sortedProducts.slice(start, start + pageSize);
    }, [sortedProducts, page, pageSize]);

    useEffect(() => {
        setPage(1);
    }, [debouncedSearchTerm, showArchived, sortBy, sortOrder]);

    useEffect(() => {
        if (page > totalPages) setPage(totalPages);
    }, [totalPages, page]);

    const selectedProductCategory = useMemo(() => {
        if (!detailedProduct || !detailedProduct.categoryId) return undefined;
        return categories.find(c => c.id === detailedProduct.categoryId);
    }, [detailedProduct, categories]);

    const selectedProductSupplier = useMemo(() => {
        if (!detailedProduct || !detailedProduct.supplierId) return undefined;
        return suppliers.find(s => s.id === detailedProduct.supplierId);
    }, [detailedProduct, suppliers]);


    // Desktop: Two-panel layout with left having header + products, right having full-height details
    const selectedItem = activeTab === 'products' ? (selectedProductId || (isEditingProduct && editingProduct)) : selectedCategoryId;
    // On a wide screen an open product sits beside the list rather than over
    // it, so moving to the next product is one tap — no "Back to list" first.
    // The edit form still takes the full width. 1280px, not 1024: the app's own
    // side rail takes ~256px, and below this the product page gets too narrow
    // for its stat grid.
    const isWide = useMediaQuery('(min-width: 1280px)');
    const isSplit = isWide && activeTab === 'products' && !!selectedProductId && !isEditingProduct;

    /**
     * The categories list, built once and rendered in two places — the desktop
     * content column and the phone's Categories tab. Declared here rather than
     * inline so the phone cannot end up with a second, divergent one; that is
     * how the phone lost the rest of the toolbar in the first place.
     */
    const categoriesPanel = (
        <CategoryList
            categories={categories}
            products={products}
            searchTerm={searchTerm}
            onEdit={handleOpenEditCategoryModal}
            onDelete={onDeleteCategory || (() => { })}
            isLoading={isLoading}
            error={error}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={handleSelectCategory}
            onAddCategory={canManageProducts ? handleAddFirstCategory : undefined}
        />
    );

    return (
        <div className="h-[100dvh] w-full bg-background flex flex-col overflow-hidden relative selection:bg-primary/30">
            {/* Skip to content link for accessibility */}
            <a
                href="#inventory-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:bg-primary focus:text-white focus:rounded-lg focus:text-sm focus:font-bold focus:shadow-lg focus:outline-none"
            >
                Skip to inventory content
            </a>
            {/* Desktop toolbar — flat Velocity structural header.
                Arrangement: section tabs · flexible search · action cluster.
                (Mobile uses InventoryMobileShell, so this is desktop-only.) */}
            <header className={`${isEditingProduct ? 'hidden' : 'hidden md:flex'} items-center gap-4 h-16 px-4 lg:px-6 border-b border-brand-border bg-surface shrink-0 z-50`}>
                {/* Section tabs — segmented control (navy = active) */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-variant shrink-0" role="tablist" aria-label="Inventory section">
                    {(['products', 'categories'] as const).map((tab) => (
                        <button
                            key={tab}
                            role="tab"
                            aria-selected={activeTab === tab}
                            onClick={() => setActiveTab(tab)}
                            className={`px-4 h-9 rounded-md text-sm font-bold capitalize transition-colors ${activeTab === tab ? 'bg-surface text-primary shadow-sm' : 'text-brand-text-muted hover:text-brand-text'}`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>

                {/* Search (with inline scan) + primary "New" action.
                    Scan-in-search mirrors CrmCustomers; orange 2px focus accent per DESIGN.md. */}
                <div className="flex-1 flex items-center gap-3 min-w-0">
                    <div className="flex-1 max-w-md flex items-center h-11 px-3 rounded-lg bg-surface-variant border-2 border-transparent transition-colors focus-within:bg-surface focus-within:border-secondary">
                        <svg className="w-4 h-4 text-brand-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder={activeTab === 'products' ? 'Search products, SKU, barcode…' : 'Search categories…'}
                            aria-label="Search inventory"
                            className="w-full bg-transparent border-none outline-none focus:ring-0 text-sm mx-2 text-brand-text placeholder:text-brand-text-muted"
                        />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm('')}
                                className="shrink-0 w-6 h-6 flex items-center justify-center rounded-full text-brand-text-muted hover:text-brand-text active:scale-90 transition"
                                aria-label="Clear search"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        )}
                        {activeTab === 'products' && (
                            <>
                                <span className="shrink-0 w-px h-5 bg-brand-border mx-1" />
                                <button
                                    type="button"
                                    onClick={() => setIsScanModalOpen(true)}
                                    className="shrink-0 -mr-1 w-7 h-7 flex items-center justify-center rounded-md text-brand-text-muted hover:text-primary hover:bg-surface active:scale-90 transition"
                                    aria-label="Scan barcode"
                                    title="Scan a barcode to find a product"
                                >
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 8V6a2 2 0 0 1 2-2h2M17 4h2a2 2 0 0 1 2 2v2M21 16v2a2 2 0 0 1-2 2h-2M7 20H5a2 2 0 0 1-2-2v-2M7 12h10" />
                                    </svg>
                                </button>
                            </>
                        )}
                    </div>

                    {canManageProducts && activeTab === 'products' && (
                        <button
                            type="button"
                            onClick={() => setImportOpen(true)}
                            className="shrink-0 flex items-center gap-1.5 h-11 pl-3 pr-4 rounded-lg border border-primary/40 text-primary text-sm font-bold transition active:scale-95 hover:bg-primary/5"
                            title="Import products from a CSV file"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0l-3 3m3-3l3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z" />
                            </svg>
                            <span className="hidden lg:inline">Import CSV</span>
                        </button>
                    )}
                    {activeTab === 'products' && (
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            className="shrink-0 flex items-center gap-1.5 h-11 pl-3 pr-4 rounded-lg border border-primary/40 text-primary text-sm font-bold transition active:scale-95 hover:bg-primary/5"
                            title="Export these products to a CSV file you can re-import"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                            </svg>
                            <span className="hidden lg:inline">Export CSV</span>
                        </button>
                    )}
                    {canManageProducts && (
                        <button
                            type="button"
                            onClick={() => (activeTab === 'products' ? handleOpenAddModal() : handleOpenAddCategoryModal())}
                            className="shrink-0 flex items-center gap-1.5 h-11 pl-3 pr-4 rounded-lg bg-primary hover:bg-primary/90 text-white text-sm font-bold transition active:scale-95"
                            title={activeTab === 'products' ? 'New product' : 'New category'}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                            </svg>
                            <span className="hidden lg:inline">{activeTab === 'products' ? 'New Product' : 'New Category'}</span>
                        </button>
                    )}
                </div>

                {/* Utility actions (barcode lookup · archived · view mode · export) — products tab only */}
                {activeTab === 'products' && (
                    <div className="shrink-0">
                        <InventoryHeader
                            activeTab={activeTab}
                            setActiveTab={setActiveTab}
                            viewMode={viewMode}
                            setViewMode={setViewMode}
                            showFilters={showFilters}
                            setShowFilters={setShowFilters}
                            showArchived={showArchived}
                            setShowArchived={setShowArchived}
                            setIsManualLookupOpen={setIsManualLookupOpen}
                            canManageProducts={canManageProducts}
                            onOpenAddProduct={handleOpenAddModal}
                            onOpenAddCategory={handleOpenAddCategoryModal}
                            onExportLowStock={handleExportLowStock}
                        />
                    </div>
                )}
            </header>

            {/* Cross-navigation nudges. Imported but never rendered since the
                onboarding rework, so the one hint it carries — a shop with
                products and no suppliers, pointed at Suppliers — had quietly
                stopped appearing. It renders nothing unless that is the case. */}
            <InventoryOnboardingHelpers
                products={products}
                suppliers={suppliers}
                activeTab={activeTab}
            />

            {/* Mobile inventory — exact v2 mobile layout (logic preserved) */}
            {!selectedItem && (
                <InventoryMobileShell
                    products={sortedProducts}
                    categories={categories}
                    storeSettings={storeSettings}
                    user={currentUser}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                    categoryFilter={categoryFilter}
                    setCategoryFilter={setCategoryFilter}
                    sortOrder={sortOrder}
                    onToggleSort={() => setSortOrder(o => (o === 'asc' ? 'desc' : 'asc'))}
                    onSelectProduct={handleSelectProduct}
                    selectedProductId={selectedProductId}
                    onAddProduct={handleOpenAddModal}
                    onScan={() => setIsScanModalOpen(true)}
                    onQuickStock={canManageProducts ? (p) => handleOpenStockModal(p) : undefined}
                    canManage={canManageProducts}
                    isLoading={isLoading}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    categoriesSlot={categoriesPanel}
                    onManualLookup={() => setIsManualLookupOpen(true)}
                    showArchived={showArchived}
                    setShowArchived={setShowArchived}
                    onImportCsv={canManageProducts ? () => setImportOpen(true) : undefined}
                    onExportCsv={handleExportCsv}
                    onExportLowStock={handleExportLowStock}
                    onAddCategory={canManageProducts ? handleOpenAddCategoryModal : undefined}
                    embedded={embedded}
                />
            )}



            <div className={`flex-1 ${selectedItem ? 'flex' : 'hidden'} md:flex overflow-hidden w-full relative z-10`} id="inventory-content">
                {/* Left Panel: List View — a narrow column beside an open product on
                    wide screens; otherwise hidden while a product/category is open
                    (the back button returns here). */}
                <div
                    className={`flex-col h-full overflow-hidden transition-all duration-500 ease-out bg-transparent hidden md:flex ${isSplit
                        ? 'w-[340px] 2xl:w-[400px] flex-none border-r border-brand-border'
                        : `${(isEditingProduct || selectedItem) ? '!hidden' : ''} md:w-full`}`}
                >
                    <div className="flex-1 overflow-hidden relative">
                        {activeTab === 'products' ? (
                            <div className="h-full flex flex-col">
                                <div className="flex-1 overflow-y-auto scroll-smooth p-2 md:p-4 pb-[100px] md:pb-24">
                                    <ProductList
                                        products={paginatedProducts}
                                        categories={categories}
                                        onSelectProduct={handleSelectProduct}
                                        onStockChange={onStockChange}
                                        onAdjustStock={canManageProducts ? (p) => handleOpenStockModal(p) : undefined}
                                        isLoading={isLoading}
                                        error={error}
                                        storeSettings={storeSettings}
                                        userRole={currentUser.role as any}
                                        viewMode={isSplit ? 'list' : viewMode}
                                        selectedProductId={selectedProductId}
                                        onAddProduct={products.length === 0 && canManageProducts ? handleAddFirstProduct : undefined}
                                        bulkSelectedIds={bulkIds}
                                        onToggleBulkSelect={canManageProducts ? toggleBulkSelect : undefined}
                                    />
                                </div>
                                <BulkActionBar
                                    count={bulkIds.size}
                                    busy={bulkBusy}
                                    onClear={clearBulk}
                                    onChangePrice={() => setBulkPriceOpen(true)}
                                    onChangeCategory={() => setBulkCategoryOpen(true)}
                                    onArchive={archiveBulk}
                                />
                                {/* Pagination hidden on mobile as per request */}
                                <div className="hidden md:block">
                                    <Pagination
                                        total={sortedProducts.length}
                                        page={page}
                                        pageSize={pageSize}
                                        onPageChange={setPage}
                                        onPageSizeChange={setPageSize}
                                        label="products"
                                        className="border-t border-brand-border bg-surface sticky bottom-0 z-10 pb-[100px] md:pb-4 pt-4 px-4"
                                        compact={true}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="h-full overflow-y-auto scroll-smooth pb-[100px] md:pb-24 p-2 md:p-4">
                                {categoriesPanel}
                            </div>
                        )}
                    </div>
                </div>

                {/* Detail View — full screen whenever a product/category is open;
                    fully hidden otherwise (the list owns the whole width). */}
                <div
                    className={`flex-col bg-surface h-full relative z-20 overflow-hidden transition-all duration-500 ease-out ${!selectedItem ? 'hidden' : 'flex flex-1 w-full'}`}
                >
                    {selectedItem ? (
                        <div className="h-full overflow-y-auto scroll-smooth">
                            {activeTab === 'products' ? (
                                <div className="h-full">
                                    {(isEditingProduct && editingProduct) ? (
                                        <ProductEditForm
                                            product={editingProduct}
                                            categories={categories}
                                            suppliers={suppliers}
                                            storeSettings={storeSettings}
                                            onSave={handleSave}
                                            onCancel={handleCloseEditForm}
                                            onAddCategory={handleOpenAddCategoryModal}
                                            onDirtyChange={(isDirty) => { isProductFormDirtyRef.current = isDirty; }}
                                        />
                                    ) : detailIsLoading ? (
                                        <LoadingSpinner fullScreen={false} text="Loading product details..." className="py-20" />
                                    ) : detailError ? (
                                        <div className="text-center p-10 bg-danger-muted rounded-xl border border-danger/20 m-6">
                                            <p className="text-danger font-medium">Error loading product</p>
                                            <p className="text-danger/80 text-sm mt-1">{detailError}</p>
                                        </div>
                                    ) : detailedProduct ? (
                                        <ProductDetailView
                                            product={detailedProduct}
                                            category={selectedProductCategory}
                                            supplier={selectedProductSupplier}
                                            storeSettings={storeSettings}
                                            user={currentUser}
                                            onEdit={handleOpenEditModal}
                                            onDelete={handleOpenDeleteModal}
                                            onArchive={(id) => {
                                                logEvent('Inventory', 'archive_product', id);
                                                onArchiveProduct(id);
                                                showToast(
                                                    `Archived "${detailedProduct.name}"`,
                                                    'success',
                                                    { action: { label: 'Undo', onClick: () => { void restoreProducts([id]); } } },
                                                );
                                            }}
                                            onPrintLabel={handleOpenPrintModal}
                                            onAdjustStock={handleOpenStockModal}
                                            onPersonalUse={(p) => handleOpenStockModal(p, 'Personal Use')}
                                            onReorder={canManageProducts ? setReorderProduct : undefined}
                                            onQuickEdit={canManageProducts ? async (patch) => {
                                                await saveProductPatch(detailedProduct, patch);
                                                logEvent('Inventory', 'quick_edit', Object.keys(patch).join(','));
                                            } : undefined}
                                            onBack={handleBackToList}
                                        />
                                    ) : null}
                                </div>
                            ) : (
                                <div className="h-full">
                                    {detailedCategory ? (
                                        <CategoryDetailView
                                            category={detailedCategory}
                                            subcategories={subcategories}
                                            storeSettings={storeSettings}
                                            user={currentUser}
                                            onEdit={handleOpenEditCategoryModal}
                                            onDelete={(cat: Category) => onDeleteCategory?.(cat.id)}
                                            onBack={handleBackToList}
                                        />
                                    ) : (
                                        <div className="flex items-center justify-center h-full text-brand-text-muted font-medium">
                                            Category not found
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ) : (
                        <InventoryEmptyState activeTab={activeTab} />
                    )}
                </div>
            </div>

            {/* Modals */}
            {canManageProducts && isStockModalOpen && (
                <StockAdjustmentModal
                    isOpen={isStockModalOpen}
                    onClose={handleCloseStockModal}
                    onSave={handleSaveStockAdjustment}
                    product={stockAdjustProduct}
                    initialReason={stockAdjustInitialReason}
                    openPurchaseOrders={openPurchaseOrdersFor(stockAdjustProduct)}
                    newPoSupplierName={newPoSupplierFor(stockAdjustProduct)?.name}
                />
            )}

            {canManageProducts && reorderProduct && (
                <ReorderSheet
                    isOpen={!!reorderProduct}
                    product={reorderProduct}
                    onClose={() => setReorderProduct(null)}
                    suppliers={suppliers}
                    purchaseOrders={purchaseOrders}
                    products={products}
                    storeSettings={storeSettings}
                    onPlaced={() => onRefreshData?.()}
                    onSaveProduct={async (prod) => {
                        await onSaveProduct(prod);
                        setDetailedProduct(prev => (prev && prev.id === prod.id ? { ...prev, supplierId: prod.supplierId } : prev));
                    }}
                />
            )}

            {canManageProducts && (
                <CategoryFormModal
                    isOpen={isCategoryModalOpen}
                    onClose={handleCloseCategoryModal}
                    onSave={handleSaveCategoryInternal}
                    categoryToEdit={editingCategory}
                    allCategories={categories}
                    accounts={accounts}
                />
            )}

            <LabelPrintModal
                isOpen={isPrintModalOpen}
                onClose={handleClosePrintModal}
                product={productToPrint}
                storeSettings={storeSettings}
            />

            <ProductImportModal
                isOpen={importOpen}
                onClose={() => setImportOpen(false)}
                onImported={async (result) => {
                    // The import writes straight to the database, so the page's
                    // product list has to be re-pulled rather than patched.
                    await onRefreshCatalog?.();
                    showToast(
                        `${result.created} product${result.created === 1 ? '' : 's'} imported`
                        + (result.updated ? ` · ${result.updated} updated` : '')
                        + (result.skipped ? ` · ${result.skipped} skipped` : ''),
                        'success',
                    );
                }}
            />

            {isScanModalOpen && (
                <Suspense fallback={null}>
                    <UnifiedScannerModal
                        isOpen={isScanModalOpen}
                        onClose={() => setIsScanModalOpen(false)}
                        onScanSuccess={async (code) => {
                            const scannedProduct = products.find(p =>
                                p.sku === code ||
                                p.barcode === code ||
                                (p.variants && p.variants.some(v => v.sku === code))
                            );

                            if (scannedProduct) {
                                setSelectedProductId(scannedProduct.id);
                                setIsScanModalOpen(false);
                                logEvent('Inventory', 'scan_barcode', 'success');
                            } else {
                                // Product not found locally, try to look it up using API
                                setIsScanModalOpen(false);
                                showToast(`Searching for product details (Code: ${code})...`, 'info');
                                try {
                                    const scannedData = await barcodeService.lookupProduct(code);

                                    if (scannedData) {
                                        showToast(`Product found via ${scannedData.source}!`, 'success');
                                        // Product found in API, open add modal with prefilled data
                                        handleOpenAddModal({
                                            name: scannedData.name || '',
                                            description: scannedData.description || '',
                                            barcode: code,
                                            imageUrls: scannedData.imageUrls || [],
                                            brand: scannedData.brand || '',
                                            weight: scannedData.weight || 0,
                                            unitOfMeasure: scannedData.unitOfMeasure || 'unit',
                                            // Try to match category tags if possible, otherwise leave empty
                                        });
                                    } else {
                                        showToast('Product details not found. Opening form to add manually.', 'info');
                                        // Product not found in API either, open add modal with just barcode
                                        handleOpenAddModal({
                                            barcode: code
                                        });
                                    }
                                } catch (error) {
                                    console.error("Error looking up barcode:", error);
                                    showToast('Search failed. Please enter details manually.', 'error');
                                    // Fallback to just opening modal with barcode
                                    handleOpenAddModal({
                                        barcode: code
                                    });
                                }
                            }
                        }}
                    />
                </Suspense>
            )}

            <BarcodeLookupModal
                isOpen={isManualLookupOpen}
                onClose={() => setIsManualLookupOpen(false)}
                onSearch={async (code) => {
                    // Logic duplicates scan success
                    const scannedProduct = products.find(p =>
                        p.sku === code ||
                        p.barcode === code ||
                        (p.variants && p.variants.some(v => v.sku === code))
                    );

                    if (scannedProduct) {
                        setSelectedProductId(scannedProduct.id);
                        setIsManualLookupOpen(false);
                    } else {
                        // Product not found locally, try to look it up using API
                        setIsManualLookupOpen(false);
                        showToast(`Searching for product details (Code: ${code})...`, 'info');
                        try {
                            const scannedData = await barcodeService.lookupProduct(code);

                            if (scannedData) {
                                showToast(`Product found via ${scannedData.source}!`, 'success');
                                // Product found in API, open add modal with prefilled data
                                handleOpenAddModal({
                                    name: scannedData.name || '',
                                    description: scannedData.description || '',
                                    barcode: code,
                                    imageUrls: scannedData.imageUrls || [],
                                    brand: scannedData.brand || '',
                                    weight: scannedData.weight || 0,
                                    unitOfMeasure: scannedData.unitOfMeasure || 'unit',
                                });
                            } else {
                                showToast('Product details not found. Opening form to add manually.', 'info');
                                // Product not found in API either, open add modal with just barcode
                                handleOpenAddModal({
                                    barcode: code
                                });
                            }
                        } catch (error) {
                            console.error("Error looking up barcode:", error);
                            showToast('Search failed. Please enter details manually.', 'error');
                            handleOpenAddModal({
                                barcode: code
                            });
                        }
                    }
                }}
            />

            <BulkPriceModal
                open={bulkPriceOpen}
                onClose={() => setBulkPriceOpen(false)}
                products={bulkProducts}
                storeSettings={storeSettings}
                onApply={applyBulkPrice}
                busy={bulkBusy}
            />
            <BulkCategoryModal
                open={bulkCategoryOpen}
                onClose={() => setBulkCategoryOpen(false)}
                count={bulkProducts.length}
                categories={categories}
                onApply={applyBulkCategory}
                busy={bulkBusy}
            />

        </div>
    );
};

// Onboarding Helpers Component


export default InventoryPage;