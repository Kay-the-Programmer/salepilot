import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Product, Category, Supplier, StoreSettings } from '../../types';
import { api, buildAssetUrl } from '../../services/api';
import CameraCaptureModal from '../CameraCaptureModal';
import SupplierForm from '../suppliers/SupplierForm';
// Lazy-loaded: the @zxing scanner bundle (~424 kB) loads only on first scan.
const UnifiedScannerModal = lazy(() => import('../UnifiedScannerModal'));
import WholesaleFields from './WholesaleFields';
import { useProductForm } from '../../hooks/useProductForm';
import { formatCurrency } from '@/utils/currency';
import { useToast } from '../../contexts/ToastContext';
import { automationApi, PriceForCost } from '../../services/automation';
import { kindOf, KIND_LABEL, KIND_HINT, PICKABLE_KINDS, ItemKind } from '../../utils/itemKind';
import {
    ArrowLeftIcon,
    ArrowUpTrayIcon,
    CameraIcon,
    SparklesIcon,
    XMarkIcon,
} from '../icons';

interface ProductEditFormProps {
    product: Product;
    categories: Category[];
    suppliers: Supplier[];
    storeSettings: StoreSettings;
    /** `addAnother` asks the parent to open a fresh add form straight after saving. */
    onSave: (product: Product | Omit<Product, 'id'>, opts?: { addAnother?: boolean }) => Promise<void>;
    onCancel: () => void;
    onAddCategory?: () => void;
    onDirtyChange?: (isDirty: boolean) => void;
}

const ProductEditForm: React.FC<ProductEditFormProps> = ({
    product: productToEdit,
    categories,
    suppliers,
    storeSettings,
    onSave,
    onCancel,
    onAddCategory,
    onDirtyChange
}) => {
    const { showToast } = useToast();
    const {
        product,
        setProduct, // Still needed for some direct updates
        images,
        isGenerating,
        isSaving,
        error,
        setError,
        setIsSaving,
        handleChange,
        handleGenerateDescription,
        handleGenerateBarcode,
        handleLookup,
        handleImageUpload,
        removeImage,
        handleCameraCapture,
        profitMargin,
        profitAmount,
        validate,
        prepareFormData,
        relevantAttributes,
        // Carton mode
        cartonMode,
        toggleCartonMode,
        cartonPrice,
        unitsPerCarton,
        cartonsReceived,
        handleCartonChange,
    } = useProductForm({
        productToEdit,
        categories,
        storeSettings,
        onSaveSuccess: onCancel // Close on success
    });

    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
    const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
    const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
    const [localSuppliers, setLocalSuppliers] = useState<Supplier[]>(suppliers);
    // A new product needs only name, price and stock; the rest is folded away.
    // Editing an existing one opens it, since that is usually why you came.
    const [showMore, setShowMore] = useState<boolean>(!!productToEdit.id);
    const nameRef = useRef<HTMLInputElement>(null);
    const isNew = !productToEdit.id;

    // What the item is decides which fields mean anything (utils/itemKind).
    const kind = kindOf(product);
    const counted = kind === 'stock' || kind === 'ingredient';
    const setKind = (k: ItemKind) => setProduct(prev => ({
        ...prev,
        itemKind: k,
        trackStock: k === 'stock' || k === 'ingredient',
        // Nothing to count: a new dish never starts with "stock".
        ...(k === 'made_to_order' && !productToEdit.id ? { stock: 0, reorderPoint: undefined } : {}),
    }));
    // Switching a counted item with units on hand to made to order would make
    // that stock vanish from the records; the server refuses it, so the form
    // says so before the owner presses Save.
    const kindLocked = !!productToEdit.id && (Number(productToEdit.stock) || 0) > 0;

    // Each fresh add form (including after "Save & add another") starts at the name.
    useEffect(() => {
        setShowMore(!!productToEdit.id);
        if (!productToEdit.id) {
            const t = setTimeout(() => nameRef.current?.focus(), 50);
            return () => clearTimeout(t);
        }
    }, [productToEdit]);

    // New product: a starting price from the shop's usual margin, and a warning
    // when the barcode already belongs to one of its products. Both are fixed
    // rules on the server (services/automation.ts); failures are silent.
    const [priceHint, setPriceHint] = useState<PriceForCost | null>(null);
    const [duplicateOf, setDuplicateOf] = useState<string | null>(null);
    const hintCost = Number(product.costPrice) || 0;
    useEffect(() => {
        if (!isNew || !(hintCost > 0)) { setPriceHint(null); return; }
        let live = true;
        const t = setTimeout(() => {
            automationApi.priceForCost(hintCost, product.categoryId || undefined)
                .then(h => { if (live) setPriceHint(h); }).catch(() => { if (live) setPriceHint(null); });
        }, 400);
        return () => { live = false; clearTimeout(t); };
    }, [isNew, hintCost, product.categoryId]);
    const hintBarcode = (product.barcode || '').trim();
    useEffect(() => {
        if (!isNew || hintBarcode.length < 4) { setDuplicateOf(null); return; }
        let live = true;
        const t = setTimeout(() => {
            automationApi.barcode(hintBarcode)
                .then(r => { if (live) setDuplicateOf(r.found && r.product ? r.product.name : null); })
                .catch(() => { if (live) setDuplicateOf(null); });
        }, 400);
        return () => { live = false; clearTimeout(t); };
    }, [isNew, hintBarcode]);

    // Shared field styling (Confident Clarity, mobile-first)
    const labelCls = 'block text-sm font-semibold text-brand-text-muted mb-1.5';
    const fieldCls = 'w-full bg-surface border border-brand-border rounded-lg text-sm py-2.5 px-3.5 text-brand-text placeholder:text-brand-text-muted/60 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors';
    const cardCls = 'bg-surface p-4 sm:p-5 rounded-lg border border-brand-border';
    const sectionTitleCls = 'text-sm font-bold text-brand-text mb-4';
    const Chevron = () => (
        <svg className="absolute right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-text-muted pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
    );
    const AddBtn: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            className="flex-none w-11 grid place-items-center rounded-lg border border-brand-border hover:bg-surface-variant text-primary active:scale-95 transition-colors"
        >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
        </button>
    );

    useEffect(() => {
        setLocalSuppliers(suppliers);
    }, [suppliers]);

    useEffect(() => {
        if (onDirtyChange) {
            const isDirty = product.name.trim() !== '' ||
                product.description.trim() !== '' ||
                product.price > 0 ||
                product.categoryId !== undefined ||
                product.barcode !== '' ||
                images.length > 0;
            onDirtyChange(isDirty);
        }
    }, [product.name, product.description, product.price, product.categoryId, product.barcode, images.length, onDirtyChange]);

    const handleSubmit = async (e: React.FormEvent | React.MouseEvent, addAnother = false) => {
        e.preventDefault();
        if (isSaving) return;

        const validationError = validate();
        if (validationError) {
            setError(validationError);
            return;
        }

        setError('');
        setIsSaving(true);

        try {
            const formData = prepareFormData();
            let result;

            if (productToEdit.id) {
                result = await api.putFormData<Product>(`/products/${productToEdit.id}`, formData);
            } else {
                result = await api.postFormData<Product>('/products', formData);
            }

            if ((result as any)?.offline) {
                const tempId = productToEdit.id || `temp_${Date.now()}`;
                const payload = { ...productToEdit, ...product, id: tempId } as Product;
                await onSave(payload, { addAnother });
            } else {
                await onSave(result as Product, { addAnother });
            }
        } catch (error: any) {
            console.error('Save failed', error);
            setError(error.message || 'Failed to save product');
        } finally {
            setIsSaving(false);
        }
    };

    const handleCreateSupplier = async (newSupplier: Supplier) => {
        try {
            const payload = {
                id: newSupplier.id,
                name: newSupplier.name,
                contact_person: newSupplier.contactPerson,
                phone: newSupplier.phone,
                email: newSupplier.email,
                address: newSupplier.address,
                payment_terms: newSupplier.paymentTerms,
                banking_details: newSupplier.bankingDetails,
                notes: newSupplier.notes,
            };

            const savedSupplier = await api.post<Supplier>('/suppliers', payload);
            setLocalSuppliers(prev => [...prev, savedSupplier || newSupplier]);
            setProduct(prev => ({ ...prev, supplierId: (savedSupplier || newSupplier).id }));
            setIsSupplierModalOpen(false);
        } catch (err: any) {
            console.error("Failed to create supplier:", err);
            showToast("Failed to create supplier: " + err.message, 'error');
        }
    };

    const heroImage = images[0] ? (images[0].startsWith('data:') ? images[0] : buildAssetUrl(images[0])) : null;
    const sym = storeSettings.currency?.symbol || '';

    /** One tap from Cost Price to the carton fields, which live in the folded "More details". */
    const goToCartonPrice = () => {
        setShowMore(true);
        if (!cartonMode) toggleCartonMode(true);
        // After the fold opens and the carton panel expands.
        setTimeout(() => {
            const el = document.getElementById('cartonPrice') as HTMLInputElement | null;
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el?.focus({ preventScroll: true });
        }, 320);
    };

    return (
        <>
            <div className="flex flex-col h-full bg-background overflow-hidden">
                {/* ── Top app bar ── */}
                <header className="flex-none flex items-center justify-between px-3 sm:px-6 h-14 bg-surface border-b border-brand-border sticky top-0 z-20">
                    <div className="flex items-center gap-2 min-w-0">
                        <button
                            type="button"
                            onClick={onCancel}
                            className="p-2 -ml-1 rounded-full text-primary hover:bg-success-muted dark:hover:bg-primary/15 transition-colors active:scale-90"
                            aria-label="Go back"
                        >
                            <ArrowLeftIcon className="w-5 h-5" />
                        </button>
                        <div className="min-w-0">
                            <h1 className="text-base sm:text-xl font-bold text-primary tracking-tight truncate">
                                {productToEdit.id ? 'Edit product' : 'New product'}
                            </h1>
                            {productToEdit.id && (
                                <p className="text-xs font-medium text-brand-text-muted truncate hidden sm:block">{productToEdit.name}</p>
                            )}
                        </div>
                    </div>
                </header>

                {/* noValidate: validate() is the gate. Native checks would also stop
                    on fields folded inside "More details", where the browser cannot
                    show the message and the save just silently does nothing. */}
                <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-hidden flex flex-col">
                    <div className="flex-1 overflow-y-auto scroll-smooth px-3 sm:px-6 pt-4 pb-28 sm:py-5 space-y-3 sm:space-y-4 max-w-4xl mx-auto w-full">

                        {error && (
                            <div className="p-4 bg-danger-muted/60 border border-danger/20 rounded-2xl">
                                <p className="text-sm font-bold text-danger">{error}</p>
                            </div>
                        )}

                        {/* ── Visual identity ── */}
                        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {/* Image */}
                            <div className="md:col-span-1">
                                <label className={`${labelCls} hidden md:block`}>Photo</label>
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className="relative h-20 md:h-auto md:aspect-square rounded-lg bg-surface-variant border-2 border-dashed border-brand-border hover:border-secondary flex flex-col items-center justify-center text-brand-text-muted cursor-pointer group overflow-hidden transition-colors"
                                >
                                    {heroImage ? (
                                        <img src={heroImage} alt={product.name || 'Product'} className="absolute inset-0 w-full h-full object-contain md:object-cover" />
                                    ) : (
                                        <>
                                            <ArrowUpTrayIcon className="w-6 h-6 md:w-8 md:h-8 mb-1 md:mb-2 group-hover:scale-110 transition-transform" />
                                            <span className="text-xs px-4 text-center font-medium">Add a photo <span className="text-brand-text-muted/70">(optional)</span></span>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); setIsCameraModalOpen(true); }}
                                        className="absolute bottom-2 right-2 p-2 rounded-full bg-surface border border-brand-border text-primary hover:scale-105 active:scale-95 transition-transform"
                                        aria-label="Take photo"
                                    >
                                        <CameraIcon className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            {/* Basics */}
                            <div className={`md:col-span-2 ${cardCls} space-y-4`}>
                                <div>
                                    <label htmlFor="name" className={labelCls}>Product Name *</label>
                                    <input ref={nameRef} type="text" name="name" id="name" value={product.name} onChange={handleChange} required placeholder="e.g. Artisanal Coffee Beans" className={fieldCls} />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="categoryId" className={labelCls}>Category</label>
                                        <div className="flex gap-2">
                                            <div className="relative flex-1">
                                                <select name="categoryId" id="categoryId" value={product.categoryId || ''} onChange={handleChange} className={`${fieldCls} appearance-none pr-10`}>
                                                    <option value="">Uncategorized</option>
                                                    {categories.filter(c => c.parentId === null).map(c => (
                                                        <React.Fragment key={c.id}>
                                                            <option value={c.id} className="font-bold">{c.name}</option>
                                                            {categories.filter(sub => sub.parentId === c.id).map(sub => (
                                                                <option key={sub.id} value={sub.id}>&nbsp;&nbsp;{sub.name}</option>
                                                            ))}
                                                        </React.Fragment>
                                                    ))}
                                                </select>
                                                <Chevron />
                                            </div>
                                            {onAddCategory && <AddBtn onClick={onAddCategory} label="Add category" />}
                                        </div>
                                    </div>
                                    <div>
                                        <label htmlFor="unitOfMeasure" className={labelCls}>Sold by</label>
                                        <div className="relative">
                                            <select name="unitOfMeasure" id="unitOfMeasure" value={product.unitOfMeasure || 'unit'} onChange={handleChange} className={`${fieldCls} appearance-none pr-10`}>
                                                <option value="unit">Each (piece, bottle, pack)</option>
                                                <option value="kg">Weight (kg)</option>
                                            </select>
                                            <Chevron />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* ── What is this? ── */}
                        <section className={cardCls} aria-labelledby="item-kind-title">
                            <h2 id="item-kind-title" className={sectionTitleCls}>What is this?</h2>
                            <div role="radiogroup" aria-labelledby="item-kind-title" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {PICKABLE_KINDS.map(k => {
                                    const active = kind === k;
                                    const disabled = kindLocked && k === 'made_to_order' && kind !== 'made_to_order';
                                    return (
                                        <button
                                            key={k}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            disabled={disabled}
                                            onClick={() => setKind(k)}
                                            className={`text-left p-3 rounded-lg border transition-colors ${active ? 'border-secondary bg-secondary/10 ring-2 ring-secondary/20' : 'border-brand-border hover:bg-surface-variant'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        >
                                            <span className="block text-sm font-bold text-brand-text">{KIND_LABEL[k]}</span>
                                            <span className="block text-xs text-brand-text-muted mt-0.5">{KIND_HINT[k]}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            {kindLocked && kind !== 'made_to_order' && (
                                <p className="text-xs text-brand-text-muted mt-2">
                                    This item still has {productToEdit.stock} in stock. Sell it or write it off with Adjust Stock before making it made to order.
                                </p>
                            )}
                        </section>

                        {/* ── Price & stock — the essentials ── */}
                        <section className={`${cardCls} space-y-4`}>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className={`transition-all duration-300 ${cartonMode ? 'opacity-80' : ''}`}>
                                        <label htmlFor="costPrice" className={`${labelCls} flex items-center justify-between`}>
                                            <span>{kind === 'made_to_order' ? 'Plate cost (optional)' : 'Cost Price'}</span>
                                            {cartonMode && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-bold uppercase tracking-wider bg-success-muted text-primary">
                                                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                                    Auto
                                                </span>
                                            )}
                                        </label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                                            <input type="number" name="costPrice" id="costPrice" value={product.costPrice === 0 ? '' : product.costPrice || ''} onChange={handleChange} readOnly={cartonMode} min="0" step="0.01" placeholder="0.00"
                                                className={`w-full pl-9 pr-4 py-3.5 text-xl font-bold tabular-nums rounded-lg border outline-none transition-colors ${cartonMode ? 'border-brand-border bg-surface-variant text-brand-text-muted cursor-not-allowed' : 'border-brand-border bg-surface text-brand-text focus:border-secondary focus:ring-2 focus:ring-secondary/20'}`} />
                                            {cartonMode && <div className="absolute inset-0 z-10 cursor-not-allowed" title="Disable Carton Mode to edit manually" />}
                                        </div>
                                        {kind === 'made_to_order' ? (
                                            <p className="text-xs text-brand-text-muted mt-1.5">
                                                Roughly what one costs to make. Used only to estimate your margin — it is never posted to your books, because the ingredients already were.
                                            </p>
                                        ) : product.unitOfMeasure !== 'kg' ? (
                                            <button type="button" onClick={goToCartonPrice}
                                                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline underline-offset-2">
                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                                                {cartonMode && parseFloat(cartonPrice) > 0 && parseInt(unitsPerCarton, 10) > 0
                                                    ? `From ${formatCurrency(parseFloat(cartonPrice), storeSettings)} a carton of ${parseInt(unitsPerCarton, 10)} · change`
                                                    : 'Bought by the carton? Enter the carton price'}
                                            </button>
                                        ) : (
                                            <p className="text-xs text-brand-text-muted mt-1.5">What you paid for this item.</p>
                                        )}
                                    </div>
                                    {kind === 'ingredient' ? (
                                    <div>
                                        <p className={labelCls}>Selling Price</p>
                                        <p className="text-sm text-brand-text-muted">
                                            Ingredients are cooked, not sold, so they have no selling price and stay off the till. To sell this as it is, make it a stock item.
                                        </p>
                                    </div>
                                    ) : (
                                    <div>
                                        <label htmlFor="price" className={labelCls}>Selling Price {product.unitOfMeasure === 'kg' ? '(per kg)' : ''}</label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-primary font-medium">{sym}</span>
                                            <input type="number" name="price" id="price" value={product.price} onChange={handleChange} min="0" step="0.01" placeholder="0.00"
                                                className="w-full pl-9 pr-4 py-3.5 text-xl font-bold tabular-nums rounded-lg border border-brand-border bg-surface text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors" />
                                        </div>
                                        {isNew && priceHint && Number(product.price) !== priceHint.price && (
                                            <button type="button"
                                                onClick={() => setProduct(prev => ({ ...prev, price: priceHint.price }))}
                                                className="mt-2 w-full text-left text-xs font-semibold px-3 py-2 rounded-lg border border-accent/50 bg-accent/10 text-brand-text hover:bg-accent/20 transition-colors">
                                                Use {formatCurrency(priceHint.price, storeSettings)} — {Math.round(priceHint.margin * 100)}% margin, {priceHint.source === 'category' ? 'usual for this category' : priceHint.source === 'store' ? 'usual for your shop' : 'a standard starting margin'}
                                            </button>
                                        )}
                                        {!(product.price > 0) && (
                                            <p className="text-xs text-brand-text-muted mt-1.5">
                                                Leave blank to record the product now and price it later — it stays off the register until it has a price.
                                            </p>
                                        )}
                                        {(product.price > 0 && product.costPrice !== undefined) && (
                                            <div className="flex justify-between items-center bg-success-muted mt-2 p-3 rounded-lg">
                                                <span className="text-xs font-semibold text-brand-text-muted">Est. Profit Margin</span>
                                                <span className={`text-sm font-extrabold tabular-nums ${profitMargin >= 0 ? 'text-primary' : 'text-danger'}`}>{profitMargin.toFixed(1)}%</span>
                                            </div>
                                        )}
                                    </div>
                                    )}
                                </div>
                            {!counted ? (
                                <p className="text-sm text-brand-text-muted">
                                    Made to order — there is nothing to count. When it runs out for the night, mark it <strong>sold out</strong> in the Menu app.
                                </p>
                            ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className={`transition-all duration-300 ${(cartonMode || productToEdit.id) ? 'opacity-80' : ''}`}>
                                        <label htmlFor="stock" className={`${labelCls} flex items-center justify-between`}>
                                            <span>{productToEdit.id ? 'Stock' : 'Opening Stock *'}</span>
                                            {productToEdit.id ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-bold uppercase tracking-wider bg-surface-variant text-brand-text-muted">
                                                    Adjust Stock only
                                                </span>
                                            ) : cartonMode && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-bold uppercase tracking-wider bg-success-muted text-primary">
                                                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                                    Auto-sync
                                                </span>
                                            )}
                                        </label>
                                        <div className="relative">
                                            <input type="number" name="stock" id="stock" value={product.stock} onChange={handleChange} required min="0" readOnly={cartonMode || !!productToEdit.id} step={product.unitOfMeasure === 'kg' ? '0.01' : '1'}
                                                className={`${fieldCls} ${(cartonMode || productToEdit.id) ? '!bg-surface-variant text-brand-text-muted cursor-not-allowed' : ''}`} />
                                            {(cartonMode || productToEdit.id) && <div className="absolute inset-0 z-10 cursor-not-allowed" title={productToEdit.id ? 'Stock moves only through Adjust Stock, purchase orders, sales and stock takes.' : 'Update Cartons Received to change stock'} />}
                                        </div>
                                        {!!productToEdit.id && (
                                            <p className="mt-1.5 text-xs text-brand-text-muted">
                                                Use <strong>Adjust Stock</strong> on the product page to change stock — every change is audited and posted to your books.
                                            </p>
                                        )}
                                    </div>
                            </div>
                            )}
                        </section>

                        {storeSettings.wholesaleEnabled && kind !== 'ingredient' && (
                            <section className={cardCls}>
                                <h2 className={sectionTitleCls}>Wholesale</h2>
                                <WholesaleFields product={product} setProduct={setProduct} storeSettings={storeSettings} />
                                <p className="text-xs text-brand-text-muted mt-4">Many products to price? Use the Wholesale tab in Stock to do them all on one screen.</p>
                            </section>
                        )}

                        {/* ── Everything else, folded away until wanted ── */}
                        <details
                            className="group/more"
                            open={showMore}
                            onToggle={(e) => setShowMore((e.currentTarget as HTMLDetailsElement).open)}
                        >
                            <summary className="list-none cursor-pointer select-none flex items-center justify-between gap-3 px-5 py-4 rounded-lg border border-brand-border bg-surface hover:bg-surface-variant transition-colors [&::-webkit-details-marker]:hidden">
                                <span>
                                    <span className="block text-sm font-bold text-brand-text">More details</span>
                                    <span className="block text-xs text-brand-text-muted mt-0.5">Supplier, barcode &amp; SKU, cartons, tax, reorder level, photos</span>
                                </span>
                                <svg className="w-5 h-5 text-brand-text-muted transition-transform group-open/more:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
                            </summary>
                            <div className="space-y-4 pt-4">
                        {/* ── Details ── */}
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>Details</h2>
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="brand" className={labelCls}>Brand</label>
                                        <input type="text" name="brand" id="brand" value={product.brand || ''} onChange={handleChange} className={fieldCls} />
                                    </div>
                                    <div>
                                        <label htmlFor="supplierId" className={labelCls}>Supplier</label>
                                        <div className="flex gap-2">
                                            <div className="relative flex-1">
                                                <select name="supplierId" id="supplierId" value={product.supplierId || ''} onChange={handleChange} className={`${fieldCls} appearance-none pr-10`}>
                                                    <option value="">No Supplier</option>
                                                    {localSuppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                                </select>
                                                <Chevron />
                                            </div>
                                            <AddBtn onClick={() => setIsSupplierModalOpen(true)} label="Add supplier" />
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="description" className={labelCls}>Description</label>
                                    <div className="relative">
                                        <textarea name="description" id="description" rows={3} value={product.description} onChange={handleChange} className={`${fieldCls} pr-24 resize-none`} />
                                        <button
                                            type="button"
                                            onClick={handleGenerateDescription}
                                            disabled={isGenerating || !product.name}
                                            className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-success-muted dark:bg-primary/15 text-primary hover:bg-primary/15 disabled:opacity-50 text-xs font-bold active:scale-95 transition-all"
                                        >
                                            <SparklesIcon className="w-3.5 h-3.5" />
                                            {isGenerating ? 'Generating…' : 'AI'}
                                        </button>
                                    </div>
                                </div>
                                {relevantAttributes.length > 0 && (
                                    <div className="space-y-3 pt-1">
                                        <p className="text-xs font-bold text-brand-text-muted uppercase tracking-wide">Custom Attributes</p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            {relevantAttributes.map(attr => (
                                                <div key={attr.id}>
                                                    <label htmlFor={`custom_${attr.id}`} className={labelCls}>{attr.name}</label>
                                                    <input type="text" name={`custom_${attr.id}`} id={`custom_${attr.id}`} value={product.customAttributes?.[attr.id] || ''} onChange={handleChange} className={fieldCls} />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* ── Identification ── */}
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>Identification</h2>
                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="sku" className={labelCls}>SKU *</label>
                                    <input type="text" name="sku" id="sku" value={product.sku} onChange={handleChange} required placeholder="Enter or generate SKU" className={fieldCls} />
                                </div>
                                <div>
                                    <label htmlFor="barcode" className={labelCls}>Barcode</label>
                                    <div className="relative">
                                        <input type="text" name="barcode" id="barcode" value={product.barcode || ''} onChange={handleChange} placeholder="Scan or enter barcode" className={`${fieldCls} pr-14`} />
                                        <button
                                            type="button"
                                            onClick={() => setIsBarcodeScannerOpen(true)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-surface-variant text-primary hover:bg-primary hover:text-white transition-colors active:scale-90"
                                            aria-label="Scan barcode"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 13.5 9.375v-4.5Z" />
                                            </svg>
                                        </button>
                                    </div>
                                    {duplicateOf && (
                                        <p role="alert" className="text-xs font-semibold text-danger mt-1.5">
                                            This barcode is already on “{duplicateOf}”. Add stock to that item instead of creating a second one.
                                        </p>
                                    )}
                                    <div className="flex gap-2 mt-2">
                                        <button type="button" onClick={handleGenerateBarcode} className="flex-1 py-2.5 rounded-lg border border-brand-border bg-surface hover:bg-surface-variant text-sm font-semibold text-brand-text active:scale-95 transition-colors">
                                            Generate from SKU
                                        </button>
                                        <button type="button" onClick={() => handleLookup()} disabled={isGenerating} className="flex-1 py-2.5 rounded-lg border border-primary/30 bg-success-muted text-primary text-sm font-semibold hover:bg-primary/15 disabled:opacity-50 active:scale-95 transition-colors">
                                            {isGenerating ? 'Searching…' : 'Lookup Info'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* ── Pricing ── */}
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>Pricing</h2>
                            <div className="space-y-4">

                                {/* Carton / Bulk Pricing Premium Toggle */}
                                <div className={`rounded-lg overflow-hidden border ${cartonMode ? 'border-primary' : 'border-brand-border'} bg-surface`}>
                                    <button
                                        type="button"
                                        id="carton-mode-toggle"
                                        onClick={() => toggleCartonMode(!cartonMode)}
                                        className="w-full flex items-center justify-between px-5 py-4 hover:bg-surface-variant transition-colors"
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center bg-surface-variant ${cartonMode ? 'text-primary' : 'text-brand-text-muted'}`}>
                                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                                                </svg>
                                            </div>
                                            <div className="text-left">
                                                <p className="text-sm font-bold text-brand-text">Receive by Carton / Box?</p>
                                                <p className="text-xs mt-0.5 text-brand-text-muted">
                                                    {cartonMode ? 'Unit cost is calculated from carton data' : 'Enter carton details to auto-calculate unit costs'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`relative w-11 h-6 rounded-full transition-colors duration-200 shrink-0 ${cartonMode ? 'bg-primary' : 'bg-surface-variant'}`}>
                                            <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${cartonMode ? 'translate-x-5' : 'translate-x-0'}`} />
                                        </div>
                                    </button>

                                    <div className={`transition-all duration-300 overflow-hidden ${cartonMode ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
                                        <div className="p-5 space-y-4 bg-surface-variant border-t border-brand-border">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <label htmlFor="cartonPrice" className={labelCls}>Carton Price *</label>
                                                    <div className="relative">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                                                        <input type="number" id="cartonPrice" value={cartonPrice} onChange={e => handleCartonChange('cartonPrice', e.target.value)} min="0.01" step="0.01" placeholder="0.00" className="w-full pl-8 pr-3 py-2.5 text-sm rounded-lg border border-brand-border bg-surface text-brand-text focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors" />
                                                    </div>
                                                </div>
                                                <div>
                                                    <label htmlFor="unitsPerCarton" className={labelCls}>Units per Carton *</label>
                                                    <div className="relative">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">#</span>
                                                        <input type="number" id="unitsPerCarton" value={unitsPerCarton} onChange={e => handleCartonChange('unitsPerCarton', e.target.value)} min="1" step="1" placeholder="24" className="w-full pl-8 pr-3 py-2.5 text-sm rounded-lg border border-brand-border bg-surface text-brand-text focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors" />
                                                    </div>
                                                </div>
                                            </div>
                                            <div>
                                                <label htmlFor="cartonsReceived" className={`${labelCls} flex justify-between items-end`}>
                                                    <span>Cartons Received</span>
                                                    <span className="text-2xs text-primary normal-case font-medium tracking-normal bg-success-muted px-2 py-0.5 rounded">auto-syncs to stock</span>
                                                </label>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">📦</span>
                                                    <input type="number" id="cartonsReceived" value={cartonsReceived} onChange={e => handleCartonChange('cartonsReceived', e.target.value)} min="0" step="1" placeholder="e.g. 5" className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-brand-border bg-surface text-brand-text focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors" />
                                                </div>
                                            </div>
                                            {parseFloat(cartonPrice) > 0 && parseInt(unitsPerCarton, 10) > 0 && (
                                                <div className="flex items-center gap-3 p-4 bg-surface border border-brand-border rounded-lg">
                                                    <div className="w-10 h-10 rounded-full bg-success-muted flex items-center justify-center shrink-0">
                                                        <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="flex items-baseline justify-between">
                                                            <p className="text-xs text-brand-text-muted font-bold uppercase tracking-wider">Unit Cost Price</p>
                                                            <span className="font-bold text-primary text-base">{formatCurrency(parseFloat(cartonPrice) / parseInt(unitsPerCarton, 10), storeSettings)}</span>
                                                        </div>
                                                        {cartonsReceived && parseInt(cartonsReceived, 10) > 0 && parseInt(unitsPerCarton, 10) > 0 && (
                                                            <div className="flex items-baseline justify-between mt-1.5 pt-1.5 border-t border-brand-border">
                                                                <p className="text-xs text-brand-text-muted font-semibold">Total Stock Added</p>
                                                                <span className="font-bold text-primary text-sm bg-success-muted px-2 rounded">+{parseInt(cartonsReceived, 10) * parseInt(unitsPerCarton, 10)} units</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>


                                <div>
                                    <label htmlFor="taxClass" className={labelCls}>Tax treatment</label>
                                    <select
                                        name="taxClass"
                                        id="taxClass"
                                        value={product.taxClass ?? 'standard'}
                                        onChange={handleChange}
                                        className="w-full px-4 py-3 rounded-lg border border-brand-border bg-surface text-brand-text focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors"
                                    >
                                        <option value="standard">Standard rated ({storeSettings.taxRate}%)</option>
                                        <option value="zero">Zero rated (0%)</option>
                                        <option value="exempt">Exempt (0%)</option>
                                    </select>
                                    <p className="text-xs text-brand-text-muted mt-1.5">
                                        Staples are usually zero rated. Zero rated and exempt are both
                                        charged nothing, but a tax return reports them separately.
                                    </p>
                                </div>

                                {(product.price > 0 && product.costPrice !== undefined) && (
                                    <div className="p-3.5 rounded-lg bg-surface-variant border border-brand-border">
                                        <div className="flex justify-between items-center mb-1.5">
                                            <span className="text-xs text-brand-text-muted">Estimated Profit</span>
                                            <span className={`text-sm font-bold tabular-nums ${profitAmount >= 0 ? 'text-primary' : 'text-danger'}`}>{formatCurrency(profitAmount, storeSettings)}</span>
                                        </div>
                                        <div className="w-full bg-brand-border rounded-full h-1.5 overflow-hidden">
                                            <div className={`h-full transition-all duration-500 ${profitMargin >= 30 ? 'bg-primary' : profitMargin >= 10 ? 'bg-warning' : 'bg-danger'}`} style={{ width: `${Math.max(0, Math.min(100, profitMargin))}%` }} />
                                        </div>
                                    </div>
                                )}

                            </div>
                        </section>

                        {/* ── Inventory ── */}
                        {counted && (
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>Stock</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="reorderPoint" className={labelCls}>Reorder Point</label>
                                    <input type="number" name="reorderPoint" id="reorderPoint" value={product.reorderPoint || ''} onChange={handleChange} min="0" step="1" placeholder={`${storeSettings.lowStockThreshold}`} className={fieldCls} />
                                </div>
                                <div>
                                    <label htmlFor="safetyStock" className={labelCls}>Safety Stock</label>
                                    <input type="number" name="safetyStock" id="safetyStock" value={product.safetyStock || ''} onChange={handleChange} min="0" step="1" className={fieldCls} />
                                </div>
                                <div>
                                    <label htmlFor="weight" className={labelCls}>Weight (kg)</label>
                                    <input type="number" name="weight" id="weight" value={product.weight || ''} onChange={handleChange} min="0" step="0.001" className={fieldCls} />
                                </div>
                                <div className="sm:col-span-2">
                                    <label htmlFor="dimensions" className={labelCls}>Dimensions</label>
                                    <input type="text" name="dimensions" id="dimensions" value={product.dimensions || ''} onChange={handleChange} placeholder="10 x 20 x 5 cm" className={fieldCls} />
                                </div>
                            </div>
                        </section>
                        )}

                        {/* ── Images ── */}
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>Gallery</h2>
                            <div className="flex gap-2 mb-4">
                                <button type="button" onClick={() => fileInputRef.current?.click()} className="flex-1 py-3 px-4 rounded-lg border-2 border-dashed border-brand-border hover:border-secondary bg-surface-variant text-brand-text-muted hover:text-primary transition-colors flex items-center justify-center gap-2 text-sm font-semibold">
                                    <ArrowUpTrayIcon className="w-5 h-5" />
                                    Upload Image
                                </button>
                                <button type="button" onClick={() => setIsCameraModalOpen(true)} className="py-3 px-4 rounded-lg border-2 border-dashed border-brand-border hover:border-secondary bg-surface-variant text-brand-text-muted hover:text-primary transition-colors">
                                    <CameraIcon className="w-5 h-5" />
                                </button>
                            </div>
                            {images.length > 0 ? (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                                    {images.map((url, index) => (
                                        <div key={index} className="relative group aspect-square rounded-lg overflow-hidden border border-brand-border">
                                            <img src={url.startsWith('data:') ? url : buildAssetUrl(url)} alt={`Product ${index + 1}`} className="w-full h-full object-cover" />
                                            <button type="button" onClick={() => removeImage(index)} className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-danger text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                                <XMarkIcon className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-6 text-brand-text-muted text-sm">No images uploaded</div>
                            )}
                        </section>
                            </div>
                        </details>
                    </div>

                    {/* ── Bottom action bar ── */}
                    <div className="sp-formfoot flex-none border-t border-brand-border bg-surface px-4 sm:px-6 py-3 safe-area-bottom">
                        <div className="max-w-4xl mx-auto flex gap-3">
                            {isNew ? (
                                <button type="button" onClick={(e) => handleSubmit(e, true)} disabled={isSaving} className="flex-1 py-3 sm:py-3.5 rounded-lg border border-primary/40 text-primary font-bold text-sm hover:bg-primary/5 active:scale-95 transition-colors disabled:opacity-50">
                                    Save &amp; add another
                                </button>
                            ) : (
                                <button type="button" onClick={onCancel} disabled={isSaving} className="flex-1 py-3.5 rounded-lg border border-brand-border text-brand-text font-bold text-sm hover:bg-surface-variant active:scale-95 transition-colors disabled:opacity-50">
                                    Cancel
                                </button>
                            )}
                            <button type="submit" disabled={isSaving} className="flex-[2] py-3 sm:py-3.5 rounded-lg bg-primary hover:bg-primary/90 text-on-primary font-bold text-sm active:scale-95 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                                {isSaving ? 'Saving…' : (productToEdit.id ? 'Save Changes' : 'Save Product')}
                            </button>
                        </div>
                    </div>

                    {/* Hidden file input */}
                    <input ref={fileInputRef} type="file" onChange={handleImageUpload} className="hidden" accept="image/*" />
                </form>
            </div>

            {/* Modals */}
            <CameraCaptureModal
                isOpen={isCameraModalOpen}
                onClose={() => setIsCameraModalOpen(false)}
                onCapture={(image) => {
                    handleCameraCapture(image);
                    setIsCameraModalOpen(false);
                    showToast('Photo captured', 'success');
                }}
            />
            <SupplierForm
                isOpen={isSupplierModalOpen}
                onClose={() => setIsSupplierModalOpen(false)}
                onSave={handleCreateSupplier}
            />
            {isBarcodeScannerOpen && (
                <Suspense fallback={null}>
                    <UnifiedScannerModal
                        isOpen={isBarcodeScannerOpen}
                        onClose={() => setIsBarcodeScannerOpen(false)}
                        onScanSuccess={(code) => {
                            setProduct(prev => ({ ...prev, barcode: code }));
                            setIsBarcodeScannerOpen(false);
                            if (!product.name) {
                                handleLookup(code);
                            }
                        }}
                        title="Scan Product Barcode"
                    />
                </Suspense>
            )}
        </>
    );
};

export default ProductEditForm;
