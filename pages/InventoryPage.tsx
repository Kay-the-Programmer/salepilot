import React, { useState, useMemo, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
import FixPastSalesSheet from '../components/products/FixPastSales';
import ProductImportModal from '../components/products/ProductImportModal';
import { buildProductCsv, downloadCsv } from '../components/products/csv';
import { takePendingNewProduct } from '../utils/pendingProduct';
import CategoryDetailView from '../components/products/CategoryDetailView';
import { api } from '../services/api';
import Pagination from '../components/ui/Pagination';
import InventoryActionsSheet from '../components/inventory/InventoryActionsSheet';
import InventoryMobileShell, { buildInventoryActions, MAIN_ACTIONS } from '../components/inventory/InventoryMobileShell';
import { ExpiryScreen, VariantsScreen } from '../components/inventory-app/InventoryDepth';
import InventoryEmptyState from '../components/inventory/InventoryEmptyState';
import ProductFilterBar, { ProductSort, StockFilter } from '../components/inventory/ProductFilterBar';
import { stockStatus, matchesInventoryFilter, InventoryFilter } from '../components/inventory/stockStatus';
import NeedsLook from '../components/inventory/NeedsLook';
import { CostSheet } from '../components/products/CostEntry';
import PriceSheet from '../components/products/PriceSheet';
import FixIssues, { MergeDuplicate } from '../components/inventory/FixIssues';
import { ISSUE_ORDER, nameKey, okKey, ProductIssue, productIssues, checkPrice, sameFamily } from '../utils/productChecks';
import { useOkIssues } from '../hooks/useOkIssues';
import InventoryOnboardingHelpers from '../components/inventory/InventoryOnboardingHelpers';


// Lazy-loaded: the @zxing scanner bundle (~424 kB) loads only on first scan.
const UnifiedScannerModal = lazy(() => import('../components/UnifiedScannerModal'));
import { Sk, StatsSkeleton, ListSkeleton } from '../components/ui/Skeleton';

import { barcodeService } from '../services/barcodeService';
import BarcodeLookupModal from '../components/BarcodeLookupModal';
import { logEvent } from '../src/utils/analytics';
import { generateLowStockPDF } from '../utils/pdfExport';
import { useToast } from '../contexts/ToastContext';
import { useOnboarding } from '../contexts/OnboardingContext';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { ONBOARDING_ACTIONS } from '../services/onboardingService';
import { isCounted } from '../utils/itemKind';
import { blankProduct } from '../components/products/productModel';

type InventoryView = 'products' | 'categories' | 'sizes' | 'expiry';

interface InventoryPageProps {
    products: Product[];
    categories: Category[];
    suppliers: Supplier[];
    accounts?: Account[];
    purchaseOrders: PurchaseOrder[];
    onSaveProduct: (product: Product | Omit<Product, 'id'>, opts?: { quiet?: boolean }) => Promise<Product>;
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
    /** Which of the section's views is showing; the route owns it when given. */
    view?: InventoryView;
    onViewChange?: (view: InventoryView) => void;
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
    view: viewProp,
    onViewChange,
}) => {
    const { showToast } = useToast();
    const [importOpen, setImportOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [isEditingProduct, setIsEditingProduct] = useState(false); // Inline edit mode
    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
    const [showArchived, setShowArchived] = useState(false);
    const [categoryFilter, setCategoryFilter] = useState<string>('all'); // category filter, phone and desktop ('all' or a category id)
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
    const [activeTab, setActiveTabState] = useState<'products' | 'categories'>(viewProp === 'categories' ? 'categories' : 'products');
    const view: InventoryView = viewProp ?? activeTab;
    const isDepthView = view === 'sizes' || view === 'expiry';
    // Sizes / Expiry are tabs in the Stock app's row once any product uses them;
    // until then they are offered under More.
    const viewsInUse = useMemo(() => ({
        sizes: products.some(p => !!p.variantGroupId),
        expiry: products.some(p => !!p.tracksExpiry),
    }), [products]);
    useEffect(() => {
        if (viewProp === 'products' || viewProp === 'categories') setActiveTabState(viewProp);
    }, [viewProp]);
    // Every view change goes through the route when the page is hosted by the
    // Stock app, so Back and a shared link land on the same view.
    const setActiveTab = (v: InventoryView) => {
        if (onViewChange) onViewChange(v);
        else if (v === 'products' || v === 'categories') setActiveTabState(v);
    };

    // Analytics for tab change
    useEffect(() => {
        logEvent('Inventory', 'navigate_tab', activeTab);
    }, [activeTab]);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<Category | null>(null);
    // One view: a list. The grid toggle was a choice nobody needed to make.
    const viewMode = 'list' as const;
    const [actionsOpen, setActionsOpen] = useState(false);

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
    const { search, state: locationState } = useLocation();
    const navigate = useNavigate();
    const offerWholesale = storeSettings.wholesaleEnabled !== true && ['admin', 'superadmin'].includes(currentUser?.role ?? '');
    // The product the URL last opened. When the URL loses it — the phone's
    // back gesture, the browser's Back button — the detail closes with it,
    // instead of Back throwing the user out of Inventory altogether.
    const urlProductRef = useRef<string | null>(null);
    useEffect(() => {
        const id = new URLSearchParams(search).get('product');
        if (id) {
            urlProductRef.current = id;
            setSelectedProductId(id);
        } else if (urlProductRef.current) {
            urlProductRef.current = null;
            setSelectedProductId(null);
        }
    }, [search]);
    const [detailedProduct, setDetailedProduct] = useState<Product | null>(null);
    const [detailIsLoading, setDetailIsLoading] = useState(false);
    const [detailError, setDetailError] = useState<string | null>(null);

    const isProductFormDirtyRef = useRef(false);

    const categoryMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
    const supplierMap = useMemo(() => new Map(suppliers.map(s => [s.id, s])), [suppliers]);

    // Superadmin counts as a manager here — in Store Mode they act as the store's admin.
    const canManageProducts = currentUser.role === 'admin' || currentUser.role === 'inventory_manager' || currentUser.role === 'superadmin';
    const unusedViews = {
        onOpenSizes: canManageProducts && !viewsInUse.sizes ? () => setActiveTab('sizes') : undefined,
        onOpenExpiry: canManageProducts && !viewsInUse.expiry ? () => setActiveTab('expiry') : undefined,
    };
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
            // What the list knows shows at once; the server's copy follows, unless
            // another product has been picked by then.
            let live = true;
            const local = products.find(p => p.id === selectedProductId) || null;
            const show = (product: Product | null, error: string | null = null) => {
                if (!live) return;
                setDetailedProduct(product);
                setDetailError(error);
                setDetailIsLoading(false);
            };
            setDetailError(null);
            if (local) setDetailedProduct(local);
            setDetailIsLoading(!local);
            const fetchProduct = async () => {
                try {
                    show(await api.get<Product>(`/products/${selectedProductId}`));
                } catch (err: any) {
                    if (local) return show(local);
                    try {
                        const { dbService } = await import('../services/dbService');
                        const cached = await dbService.get<Product>('products', selectedProductId);
                        show(cached || null, cached ? null : err.message || 'Product details unavailable offline');
                    } catch (e: any) {
                        show(null, err.message || e?.message || 'Product details unavailable offline');
                    }
                }
            };
            fetchProduct();
            return () => { live = false; };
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
    /** A cost was just corrected: ask whether past sales were rung up at the wrong one. */
    const [costFixed, setCostFixed] = useState<{ id: string; from: number } | null>(null);
    /** Price or cost being changed on its own, from the list, the product or a delivery. */
    const [moneySheet, setMoneySheet] = useState<{ what: 'price' | 'cost'; product: Product; costIsCrate?: boolean } | null>(null);
    const askAboutPastSales = (before: Product | undefined | null, after: Product) => {
        const from = Number(before?.costPrice) || 0, to = Number(after.costPrice) || 0;
        if (before?.id && to > 0 && Math.abs(from - to) > 0.004 && !(after as any).offline) setCostFixed({ id: before.id, from });
    };

    const saveProductPatch = async (product: Product, patch: Partial<Product>, quiet = false, onQueued?: () => void): Promise<Product> => {
        const res = await api.put<Product>(`/products/${product.id}`, patch);
        if ((res as any)?.offline) onQueued?.();
        const saved: Product = (res as any)?.offline || !(res as any)?.id
            ? { ...product, ...patch }
            : { ...product, ...(res as Product) };
        await onSaveProduct(saved, { quiet });
        setDetailedProduct(prev => (prev && prev.id === product.id ? saved : prev));
        setStockAdjustProduct(prev => (prev && prev.id === product.id ? saved : prev));
        if (patch.costPrice !== undefined && !(res as any)?.offline) askAboutPastSales(product, saved);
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
            if (!editingProduct?.id) showToast(`${savedProduct.name} is in your shop`, 'success');
            setSearchTerm('');
            setPage(1);

            if (detailedProduct && detailedProduct.id === savedProduct.id) {
                setDetailedProduct(savedProduct);
            }
            askAboutPastSales(editingProduct, savedProduct);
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

    /** The form found the item already in the shop: go there, ready to add the stock. */
    const handleOpenExisting = (productId: string) => {
        const existing = products.find(p => p.id === productId);
        const wasNew = !editingProduct?.id;
        isProductFormDirtyRef.current = false;
        handleCloseEditForm();
        if (!existing) return;
        openProduct(existing);
        if (wasNew && existing.status !== 'archived' && isCounted(existing)) handleOpenStockModal(existing);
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
            message: <>Delete <strong>{product.name}</strong> for good? This cannot be undone. If you only want it off the till, archive it instead.</>,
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
        openProduct(product);
    };

    const openProduct = (product: Product) => {
        setSelectedProductId(product.id);
        setIsEditingProduct(false);
        setEditingProduct(null);
        // Give the detail its own history entry so Back returns to the list.
        // Switching between products (desktop split view) replaces it instead
        // of stacking one entry per product.
        const params = new URLSearchParams(search);
        const hadProduct = params.has('product');
        params.set('product', product.id);
        navigate({ search: `?${params}` }, { replace: hadProduct, state: { fromList: true } });
    };

    const handleSelectCategory = (categoryId: string) => {
        setSelectedCategoryId(categoryId);
    };

    const handleBackToList = () => {
        const params = new URLSearchParams(search);
        if (params.has('product')) {
            urlProductRef.current = null;
            if ((locationState as { fromList?: boolean } | null)?.fromList) {
                navigate(-1); // pop the entry the list pushed, so Forward/Back stay sane
            } else {
                params.delete('product');
                const rest = params.toString();
                navigate({ search: rest ? `?${rest}` : '' }, { replace: true });
            }
        }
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

    const [sort, setSort] = useState<ProductSort>('name-asc');
    // `?filter=low|out|unpriced` — a metric tile ("Running low", "Out of
    // stock") opens this list already narrowed to what it counted.
    const [stockFilter, setStockFilter] = useState<StockFilter>(() => {
        const f = new URLSearchParams(window.location.search).get('filter');
        return f === 'low' || f === 'out' || f === 'unpriced' || f === 'fix' ? f : 'all';
    });
    // …and follows it when a tile is tapped while this list is already open
    // (same route, new query string, so the component is not remounted).
    useEffect(() => {
        const f = new URLSearchParams(search).get('filter');
        if (f === 'low' || f === 'out' || f === 'unpriced' || f === 'fix') setStockFilter(f);
    }, [search]);
    // The legacy A–Z toggle some callers still use, derived from the one sort.
    const sortOrder: 'asc' | 'desc' = sort === 'name-desc' ? 'desc' : 'asc';

    // What is wrong with the catalogue. Judged on every product, not the
    // filtered ones: a problem does not go away because of a search.
    const { ok: okIssues, accept: acceptIssue } = useOkIssues(currentUser.currentStoreId);
    const { ok: skippedIssues, accept: skipIssue } = useOkIssues(currentUser.currentStoreId, 'skippedIssues');
    /** The run through the problems, and where it starts. Null while closed. */
    const [fixRun, setFixRun] = useState<{ startAt?: string } | null>(null);
    const issues = useMemo(
        () => (canManageProducts ? productIssues(products, storeSettings, okIssues) : new Map<string, ProductIssue>()),
        [canManageProducts, products, storeSettings, okIssues],
    );
    // One nudge at a time: tips wait until the products themselves are right.
    const nudges = issues.size > 0 || activeTab !== 'products' ? null : (
        <div className="shrink-0 [&>*]:!my-0 md:px-4 lg:px-6 md:pt-4">
            <InventoryOnboardingHelpers products={products} suppliers={suppliers} activeTab={activeTab} offerWholesale={offerWholesale} />
        </div>
    );
    const fixing = stockFilter === 'fix' && issues.size > 0;
    // The last one was just put right: back to the whole list.
    useEffect(() => {
        if (stockFilter === 'fix' && !isLoading && products.length > 0 && issues.size === 0) setStockFilter('all');
    }, [stockFilter, isLoading, products.length, issues]);
    const twinOf = (p: Product) => products.find(o => o.id !== p.id && o.status !== 'archived' && !sameFamily(o, p) && nameKey(o.name) === nameKey(p.name));
    const handleFixIssue = (issue: ProductIssue) => {
        setFixRun({ startAt: issue.productId });
        logEvent('Inventory', 'fix_issue', issue.id);
    };
    /** "It's right". Said of a shared name, it is said of everything that shares it. */
    const sayRight = (issue: ProductIssue) => {
        const product = products.find(p => p.id === issue.productId);
        if (!product) return;
        const about = issue.id === 'duplicate' ? products.filter(o => nameKey(o.name) === nameKey(product.name)) : [product];
        about.forEach(p => acceptIssue(okKey(issue.id, p)));
    };
    /** Figures saved past a question were answered there, so the list does not ask it again. */
    const saveFix = async (product: Product, patch: Partial<Product>, quiet = true) => {
        let offline = false;
        const saved = await saveProductPatch(product, patch, quiet, () => { offline = true; });
        for (const c of checkPrice(saved, storeSettings, saved)) {
            if (c.id === 'loss' || c.id === 'extra-zero') acceptIssue(okKey(c.id, saved));
        }
        return { offline };
    };
    // A count is only true now: never queued, or it would undo sales made since.
    const setCount = (id: string, stock: number) =>
        api.patch<Product>(`/products/${id}/stock`, { newQuantity: stock, reason: 'Stock Count', mode: 'absolute' }, { skipQueue: true });
    const countStock = async (product: Product, stock: number) => {
        const res = await setCount(product.id, stock);
        const saved = { ...product, ...(res as Product) };
        await onSaveProduct(saved, { quiet: true });
        setDetailedProduct(prev => (prev && prev.id === product.id ? { ...prev, stock: saved.stock } : prev));
    };
    /**
     * Keep one of two. Each write sets a final value rather than adding to one,
     * so when the connection drops half way, pressing the button again simply
     * finishes the job. The other leaves the till last.
     */
    const mergeDuplicate: MergeDuplicate = async (keep, drop, stock) => {
        let kept = keep, dropped = drop;
        if (stock !== null) {
            kept = { ...keep, ...((await setCount(keep.id, stock)) as Product) };
            if (Number(drop.stock) !== 0) dropped = { ...drop, ...((await setCount(drop.id, 0)) as Product) };
        }
        await api.patch(`/products/${drop.id}/archive`, { targetStatus: 'archived' }, { skipQueue: true });
        await onSaveProduct(kept, { quiet: true });
        await onSaveProduct({ ...dropped, status: 'archived' }, { quiet: true });
        setDetailedProduct(prev => (prev?.id === keep.id ? { ...prev, stock: kept.stock } : prev));
        if (selectedProductId === drop.id) openProduct(kept);
        logEvent('Inventory', 'merge_duplicate', keep.name);
    };
    const closeFixRun = (fixed: number, offline: boolean) => {
        setFixRun(null);
        const left = issues.size;
        if (offline) showToast('Saved on this device. It goes to your shop when you are back online.', 'info');
        else if (fixed > 0) showToast(left > 0 ? `Saved. ${left} more to look at when you are ready.` : 'Saved. Nothing left to fix.', 'success');
    };
    // `?fix=all`, `?fix=<problem>` or `?fix=<product>`, and `?receive=<product>`:
    // a hint on another screen lands on the fix itself. The address is then
    // cleaned, so a reload or Back does not open it again.
    useEffect(() => {
        const params = new URLSearchParams(search);
        const fix = params.get('fix'), receive = params.get('receive');
        if ((!fix && !receive) || isLoading || !products.length) return;
        params.delete('fix'); params.delete('receive');
        navigate({ search: params.toString() }, { replace: true });
        if (!canManageProducts) return;
        const target = products.find(p => p.id === (receive || fix));
        if (receive) { if (target) handleOpenStockModal(target, 'Receiving Stock'); return; }
        const first = target ? issues.get(target.id) : [...issues.values()].find(i => i.id === fix);
        if (first || (fix === 'all' && issues.size)) setFixRun({ startAt: first?.productId });
        else if (target) openProduct(target);
        else showToast('Nothing left to fix here.', 'success');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, isLoading, products.length]);

    // How many products sit under each stock chip, counted before that chip
    // filters, so the numbers stay put while the user flips between them.
    const stockCounts = useMemo(() => {
        const c: Record<InventoryFilter, number> = { all: filteredProducts.length, low: 0, out: 0, unpriced: 0, made: 0, ingredient: 0 };
        for (const p of filteredProducts) {
            const k = stockStatus(p, storeSettings).key;
            if (k !== 'ok') c[k]++;
            if (p.itemKind === 'ingredient') c.ingredient++;
        }
        return c;
    }, [filteredProducts, storeSettings]);

    const sortedProducts = useMemo(() => {
        const arr = stockFilter === 'all' ? [...filteredProducts]
            : stockFilter === 'fix' ? filteredProducts.filter(p => issues.has(p.id))
            : filteredProducts.filter(p => matchesInventoryFilter(p, stockFilter, storeSettings));
        const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
        const byName = (a: Product, b: Product) => (a.name || '').localeCompare(b.name || '');
        const rank = (p: Product) => ISSUE_ORDER.indexOf(issues.get(p.id)!.id);
        arr.sort((a, b) => {
            // Worst first, and two copies of one item side by side.
            if (stockFilter === 'fix') return rank(a) - rank(b) || nameKey(a.name).localeCompare(nameKey(b.name));
            switch (sort) {
                case 'name-desc': return byName(b, a);
                case 'stock-asc': return num(a.stock) - num(b.stock) || byName(a, b);
                case 'price-desc': return num(b.price) - num(a.price) || byName(a, b);
                case 'price-asc': return num(a.price) - num(b.price) || byName(a, b);
                default: return byName(a, b);
            }
        });
        return arr;
    }, [filteredProducts, stockFilter, sort, storeSettings, issues]);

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

    /** A code scanned or typed: open the product that has it, or start a new one with it. */
    const handleCode = async (code: string) => {
        const found = products.find(p =>
            p.sku === code || p.barcode === code || p.variants?.some(v => v.sku === code) || p.sellPacks?.some(k => k.barcode === code));
        if (found) {
            openProduct(found);
            logEvent('Inventory', 'scan_barcode', 'success');
            return;
        }
        if (!canManageProducts) {
            showToast(`Nothing in the shop has the code ${code}`, 'info');
            return;
        }
        showToast('Not in your shop yet. Looking it up…', 'info');
        const data = await barcodeService.lookupProduct(code).catch(() => null);
        if (!data) showToast('No details found for that code. Fill them in here.', 'info');
        handleOpenAddModal(data ? {
            name: data.name || '',
            description: data.description || '',
            barcode: code,
            imageUrls: data.imageUrls || [],
            brand: data.brand || '',
            weight: data.weight || 0,
            unitOfMeasure: data.unitOfMeasure || 'unit',
        } : { barcode: code });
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

    const applyBulkPrice = async (change: PriceChange, skip: ReadonlySet<string>) => {
        setBulkPriceOpen(false);
        await runBulk('Repriced', product => (skip.has(product.id) ? null : applyPriceChange(product, change)));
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
    const [pageSize, setPageSize] = useState(20);
    const totalPages = Math.max(1, Math.ceil(sortedProducts.length / pageSize));

    const paginatedProducts = useMemo(() => {
        const start = (page - 1) * pageSize;
        return sortedProducts.slice(start, start + pageSize);
    }, [sortedProducts, page, pageSize]);

    useEffect(() => {
        setPage(1);
    }, [debouncedSearchTerm, showArchived, sort, stockFilter, categoryFilter]);

    // A new page starts at its first product, not where the last one was left.
    const listTop = useRef<HTMLDivElement>(null);
    const turnPage = (n: number) => {
        setPage(n);
        listTop.current?.scrollTo({ top: 0, behavior: 'instant' });
        document.getElementById('product-rows')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    };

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
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const depthScreen = view === 'sizes'
        ? <VariantsScreen products={products} categories={categories} storeSettings={storeSettings} canManage={canManageProducts} notify={m => showToast(m, 'success')} onChanged={onRefreshData} />
        : view === 'expiry'
            ? <ExpiryScreen products={products} storeSettings={storeSettings} canManage={canManageProducts} notify={m => showToast(m, 'success')} onChanged={onRefreshData} />
            : null;
    // A product opens full width. The list-beside-detail split squeezed the
    // detail into ~600px on a laptop, stacking the name one letter per line.
    // Room for two panes: the list stays on the left and the product opens on
    // the right. The form takes the whole width, so nothing beside it can be
    // tapped and lose what was typed.
    const isWide = useMediaQuery('(min-width: 1080px)');
    const isSplit = isWide && activeTab === 'products' && !isDepthView && !isEditingProduct && products.length > 0;

    /**
     * The categories list, built once and rendered in two places — the desktop
     * content column and the phone's Categories tab. Declared here rather than
     * inline so the phone cannot end up with a second, divergent one; that is
     * how the phone lost the rest of the toolbar in the first place.
     */
    const pager = (className: string) => (
        <Pagination
            total={sortedProducts.length}
            page={page}
            pageSize={pageSize}
            onPageChange={turnPage}
            onPageSizeChange={setPageSize}
            label="products"
            className={className}
        />
    );

    const stockActions = buildInventoryActions({
        onManualLookup: () => setIsManualLookupOpen(true), showArchived, setShowArchived,
        onExportLowStock: handleExportLowStock, onExportCsv: handleExportCsv,
        onImportCsv: canManageProducts ? () => setImportOpen(true) : undefined,
        onAddCategory: canManageProducts ? handleOpenAddCategoryModal : undefined, canManage: canManageProducts,
        onWholesale: () => navigate('/inv/wholesale'),
        ...unusedViews,
    });

    const productFilterBar = (
        <div className="space-y-3">
        <NeedsLook issues={issues} showing={fixing} onFix={() => setFixRun({})} onShow={on => {
            setStockFilter(on ? 'fix' : 'all');
            if (on) { setCategoryFilter('all'); setSearchTerm(''); setDebouncedSearchTerm(''); }
        }} />
        <ProductFilterBar
            categories={categories}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            stockFilter={stockFilter}
            setStockFilter={setStockFilter}
            counts={stockCounts}
            sort={sort}
            setSort={setSort}
            total={sortedProducts.length}
            hideUnpriced={canManageProducts}
        />
        </div>
    );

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
        <div className={`${embedded ? 'h-full min-h-0' : 'h-[var(--sp-app-h)]'} w-full bg-background flex flex-col max-md:overflow-clip md:overflow-hidden relative selection:bg-primary/30`}>
            {/* Skip to content link for accessibility */}
            <a
                href="#inventory-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:bg-primary focus:text-white focus:rounded-lg focus:text-sm focus:font-bold focus:shadow-lg focus:outline-none"
            >
                Skip to inventory content
            </a>
            {/* Desktop toolbar — flat Velocity structural header.
                Arrangement: flexible search · action cluster.
                (Mobile uses InventoryMobileShell, so this is desktop-only.) */}
            <header className={`${isEditingProduct || isDepthView || (selectedItem && !isSplit) ? 'hidden' : 'hidden md:flex'} items-center gap-2 h-14 px-4 lg:px-6 border-b border-brand-border bg-surface shrink-0 z-50`}>
                {!isDepthView && <>

                {/* Search (with inline scan) + primary "New" action.
                    Scan-in-search mirrors CrmCustomers; orange 2px focus accent per DESIGN.md. */}
                <div className="flex-1 flex items-center gap-3 min-w-0">
                    <div className="flex-1 min-w-[200px] max-w-md flex items-center h-11 px-3 rounded-lg bg-surface-variant border-2 border-transparent transition-colors focus-within:bg-surface focus-within:border-secondary">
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

                    {canManageProducts && (
                        <button
                            type="button"
                            onClick={() => (activeTab === 'products' ? handleOpenAddModal() : handleOpenAddCategoryModal())}
                            className="shrink-0 flex items-center gap-1.5 h-11 pl-3 pr-4 rounded-lg bg-primary hover:bg-primary/90 text-on-primary text-sm font-bold transition active:scale-95"
                            title={activeTab === 'products' ? 'New product' : 'New category'}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                            </svg>
                            <span className="hidden lg:inline">{activeTab === 'products' ? 'New Product' : 'New Category'}</span>
                        </button>
                    )}
                </div>

                {/* The ones used most are buttons; the rest are behind More. */}
                {activeTab === 'products' && isWide && stockActions.filter(a => MAIN_ACTIONS.includes(a.id)).map(a => (
                    <button key={a.id} type="button" onClick={a.onClick} title={a.hint}
                        className="shrink-0 h-11 px-3 flex items-center gap-1.5 rounded-lg border border-brand-border text-brand-text text-sm font-bold hover:bg-surface-variant transition active:scale-95 [&_svg]:w-[18px] [&_svg]:h-[18px]">
                        {a.icon}{a.label}
                    </button>
                ))}
                {activeTab === 'products' && (
                    <button
                        type="button"
                        onClick={() => setActionsOpen(true)}
                        className={`shrink-0 h-11 px-3 flex items-center gap-1.5 rounded-lg border text-sm font-bold transition active:scale-95 ${showArchived ? 'bg-primary/10 border-primary/40 text-primary' : 'border-brand-border text-brand-text-muted hover:text-brand-text'}`}
                        aria-haspopup="dialog"
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
                        More
                    </button>
                )}
                </>}
            </header>

            {/* Cross-navigation nudges. Imported but never rendered since the
                onboarding rework, so the one hint it carries — a shop with
                products and no suppliers, pointed at Suppliers — had quietly
                stopped appearing. It renders nothing unless that is the case. */}
            {isDesktop && !isDepthView && (isSplit || !selectedItem) && nudges}

            {/* Mobile inventory — exact v2 mobile layout (logic preserved) */}
            {isDesktop && (
                <InventoryActionsSheet
                    open={actionsOpen}
                    onClose={() => setActionsOpen(false)}
                    actions={isWide ? stockActions.filter(a => !MAIN_ACTIONS.includes(a.id)) : stockActions}
                />
            )}

            {isDepthView && isDesktop && (
                <div className="flex-1 overflow-y-auto pb-24">{depthScreen}</div>
            )}

            {!selectedItem && !isDesktop && (
                <InventoryMobileShell
                    {...unusedViews}
                    depthSlot={isDepthView ? depthScreen : undefined}
                    // On a phone the nudge scrolls away with the list instead of
                    // holding a fifth of the screen above it.
                    topSlot={nudges}
                    products={paginatedProducts}
                    pager={pager('!px-0 mt-1 !bg-transparent')}
                    categories={categories}
                    storeSettings={storeSettings}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                    categoryFilter={categoryFilter}
                    setCategoryFilter={setCategoryFilter}
                    sortOrder={sortOrder}
                    onToggleSort={() => setSort(o => (o === 'name-asc' ? 'name-desc' : 'name-asc'))}
                    filterBar={productFilterBar}
                    onSelectProduct={handleSelectProduct}
                    selectedProductId={selectedProductId}
                    onAddProduct={handleOpenAddModal}
                    onScan={() => setIsScanModalOpen(true)}
                    issues={fixing ? issues : undefined}
                    onFixIssue={handleFixIssue}
                    onQuickStock={canManageProducts ? (p) => handleOpenStockModal(p) : undefined}
                    canManage={canManageProducts}
                    isLoading={isLoading}
                    activeTab={activeTab}
                    categoriesSlot={categoriesPanel}
                    onManualLookup={() => setIsManualLookupOpen(true)}
                    showArchived={showArchived}
                    setShowArchived={setShowArchived}
                    onImportCsv={canManageProducts ? () => setImportOpen(true) : undefined}
                    onExportCsv={handleExportCsv}
                    onExportLowStock={handleExportLowStock}
                    onAddCategory={canManageProducts ? handleOpenAddCategoryModal : undefined}
                    onWholesale={() => navigate('/inv/wholesale')}
                />
            )}



            <div className={`flex-1 ${isDepthView ? '!hidden' : selectedItem ? 'flex' : 'hidden'} md:flex min-h-0 max-md:overflow-clip md:overflow-hidden w-full relative z-10`} id="inventory-content">
                {/* List: the left pane on wide screens. Narrower ones show one thing
                    at a time, and the back button returns here. Phones have their own list above. */}
                {isDesktop && <div
                    className={`flex-col h-full overflow-hidden transition-all duration-500 ease-out bg-transparent hidden md:flex ${isSplit
                        ? 'w-[360px] xl:w-[420px] flex-none border-r border-brand-border'
                        : `${(isEditingProduct || selectedItem) ? '!hidden' : ''} md:w-full`}`}
                >
                    <div className="flex-1 overflow-hidden relative">
                        {activeTab === 'products' ? (
                            <div className="h-full flex flex-col">
                                <div ref={listTop} className="flex-1 overflow-y-auto scroll-smooth p-2 md:p-4 lg:px-6 pb-[100px] md:pb-6">
                                    {products.length > 0 && <div className="mb-3">{productFilterBar}</div>}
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
                                        viewMode={viewMode}
                                        compact={isSplit}
                                        selectedProductId={selectedProductId}
                                        onAddProduct={products.length === 0 && canManageProducts ? handleAddFirstProduct : undefined}
                                        bulkSelectedIds={bulkIds}
                                        onToggleBulkSelect={canManageProducts ? toggleBulkSelect : undefined}
                                        showProfit={canManageProducts}
                                        issues={fixing ? issues : undefined}
                                        onFixIssue={handleFixIssue}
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
                                {pager('border-t border-brand-border shrink-0')}
                            </div>
                        ) : (
                            <div className="h-full overflow-y-auto scroll-smooth pb-[100px] md:pb-24 p-2 md:p-4">
                                {categoriesPanel}
                            </div>
                        )}
                    </div>
                </div>}

                {/* Details: the right pane on wide screens, the whole screen on others. */}
                <div
                    className={`flex-col bg-surface h-full relative z-20 max-md:overflow-clip md:overflow-hidden transition-all duration-500 ease-out ${selectedItem || isSplit ? 'flex flex-1 min-w-0' : 'hidden'}`}
                >
                    {selectedItem ? (
                        <div className="h-full md:overflow-y-auto scroll-smooth">
                            {activeTab === 'products' ? (
                                <div className="h-full">
                                    {(isEditingProduct && editingProduct) ? (
                                        <ProductEditForm
                                            product={editingProduct}
                                            products={products}
                                            onOpenExisting={handleOpenExisting}
                                            categories={categories}
                                            suppliers={suppliers}
                                            storeSettings={storeSettings}
                                            onSave={handleSave}
                                            onCancel={handleCloseEditForm}
                                            onAddCategory={handleOpenAddCategoryModal}
                                            onDirtyChange={(isDirty) => { isProductFormDirtyRef.current = isDirty; }}
                                        />
                                    ) : detailIsLoading ? (
                                        <div role="status" aria-busy="true" className="p-4 space-y-4"><span className="sr-only">Loading product details</span><Sk h={200} style={{ borderRadius: 16 }} /><Sk w="60%" h={22} /><Sk w="35%" h={14} /><StatsSkeleton count={4} /><ListSkeleton rows={4} avatar={false} /></div>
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
                                            onChangePrice={p => setMoneySheet({ what: 'price', product: p })}
                                            onChangeCost={p => setMoneySheet({ what: 'cost', product: p })}
                                            issue={issues.get(detailedProduct.id)}
                                            twin={twinOf(detailedProduct)}
                                            onFixIssue={handleFixIssue}
                                            onAcceptIssue={sayRight}
                                            onBack={handleBackToList}
                                            pane={isSplit}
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
            {canManageProducts && fixRun && (
                <FixIssues
                    issues={issues}
                    products={products}
                    storeSettings={storeSettings}
                    startAt={fixRun.startAt}
                    skippedBefore={skippedIssues}
                    twinOf={twinOf}
                    onSave={(p, patch) => saveFix(p, patch)}
                    onCount={countStock}
                    onMerge={mergeDuplicate}
                    onAccept={sayRight}
                    onSkip={skipIssue}
                    covered={!!costFixed}
                    onClose={closeFixRun}
                />
            )}
            {canManageProducts && costFixed && (
                <FixPastSalesSheet
                    key={`${costFixed.id}:${costFixed.from}`}
                    productId={costFixed.id}
                    replacedCost={costFixed.from}
                    storeSettings={storeSettings}
                    onClose={() => setCostFixed(null)}
                />
            )}
            {canManageProducts && isStockModalOpen && (
                <StockAdjustmentModal
                    isOpen={isStockModalOpen}
                    onClose={handleCloseStockModal}
                    onSave={handleSaveStockAdjustment}
                    product={stockAdjustProduct}
                    storeSettings={storeSettings}
                    onChangeCost={p => setMoneySheet({ what: 'cost', product: p })}
                    initialReason={stockAdjustInitialReason}
                    openPurchaseOrders={openPurchaseOrdersFor(stockAdjustProduct)}
                    newPoSupplierName={newPoSupplierFor(stockAdjustProduct)?.name}
                />
            )}

            {/* After the stock sheet, so it opens over it. */}
            {canManageProducts && moneySheet?.what === 'price' && (
                <PriceSheet
                    product={moneySheet.product}
                    storeSettings={storeSettings}
                    onClose={() => setMoneySheet(m => (m?.what === 'price' ? null : m))}
                    onSave={patch => saveFix(moneySheet.product, patch, false)}
                    onCostIsCrate={() => setMoneySheet({ what: 'cost', product: moneySheet.product, costIsCrate: true })}
                />
            )}
            {canManageProducts && moneySheet?.what === 'cost' && (
                <CostSheet
                    product={moneySheet.product}
                    storeSettings={storeSettings}
                    costIsCrate={moneySheet.costIsCrate}
                    onClose={() => setMoneySheet(null)}
                    onSave={patch => saveFix(moneySheet.product, patch, false)}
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
                products={products}
                storeSettings={storeSettings}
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
                        onScanSuccess={(code) => { setIsScanModalOpen(false); void handleCode(code); }}
                    />
                </Suspense>
            )}

            <BarcodeLookupModal
                isOpen={isManualLookupOpen}
                onClose={() => setIsManualLookupOpen(false)}
                onSearch={(code) => { setIsManualLookupOpen(false); return handleCode(code); }}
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