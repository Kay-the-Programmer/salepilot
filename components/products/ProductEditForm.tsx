import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Product, Category, Supplier, StoreSettings } from '../../types';
import { api, buildAssetUrl } from '../../services/api';
import CameraCaptureModal from '../CameraCaptureModal';
import SupplierForm from '../suppliers/SupplierForm';
// Lazy-loaded: the @zxing scanner bundle (~424 kB) loads only on first scan.
const UnifiedScannerModal = lazy(() => import('../UnifiedScannerModal'));
import WholesaleFields from './WholesaleFields';
import CostEntry from './CostEntry';
import { CheckList, saveLabel, useCheckGate } from './Checks';
import { newProductSku } from './productModel';
import { CheckAction, CheckField, checkProduct } from '../../utils/productChecks';
import { useConfirm } from '../ui/useConfirm';
import { useProductForm } from '../../hooks/useProductForm';
import { marginSource, usePriceForCost } from '../../hooks/usePriceForCost';
import { formatCurrency } from '@/utils/currency';
import { useToast } from '../../contexts/ToastContext';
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
    /** Everything in the shop, so the same item is not entered twice. */
    products: Product[];
    categories: Category[];
    suppliers: Supplier[];
    storeSettings: StoreSettings;
    /** `addAnother` asks the parent to open a fresh add form straight after saving. */
    onSave: (product: Product | Omit<Product, 'id'>, opts?: { addAnother?: boolean }) => Promise<void>;
    onCancel: () => void;
    /** It is already in the shop: go to that one instead. */
    onOpenExisting: (productId: string) => void;
    onAddCategory?: () => void;
    onDirtyChange?: (isDirty: boolean) => void;
}

const labelCls = 'block text-sm font-semibold text-brand-text mb-1.5';
const fieldCls = 'w-full bg-surface border border-brand-border rounded-lg text-[16px] md:text-sm py-2.5 px-3.5 min-h-[44px] text-brand-text placeholder:text-brand-text-muted/60 outline-none transition-colors';
const cardCls = 'bg-surface p-4 sm:p-5 rounded-lg border border-brand-border';
const sectionTitleCls = 'text-base font-bold text-brand-text mb-4';
const moneyCls = 'w-full pl-9 pr-4 py-3.5 text-xl font-bold tabular-nums rounded-lg border border-brand-border bg-surface text-brand-text outline-none transition-colors';
/** A scroll over a focused number box changes the number without a word. */
const noWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();
/** Zero reads as an empty box, so typing never starts behind a 0. */
const blankZero = (v: unknown) => (v === 0 || v === undefined || v === null ? '' : (v as string | number));

const Chevron = () => (
    <svg aria-hidden className="absolute right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-text-muted pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m19.5 8.25-7.5 7.5-7.5-7.5" />
    </svg>
);
const AddBtn: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
    <button type="button" onClick={onClick} aria-label={label}
        className="flex-none w-11 grid place-items-center rounded-lg border border-brand-border hover:bg-surface-variant text-primary active:scale-95 transition-colors">
        <svg aria-hidden fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
    </button>
);

/**
 * Add or edit a product: what is it, what does it cost and sell for, how many.
 *
 * Mistakes are caught beside the box they were made in (utils/productChecks),
 * with a button that puts them right, and the numbers are read back in plain
 * words before saving. Everything a shop can live without is under More details.
 */
const ProductEditForm: React.FC<ProductEditFormProps> = ({
    product: productToEdit, products, categories, suppliers, storeSettings,
    onSave, onCancel, onOpenExisting, onAddCategory, onDirtyChange,
}) => {
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const {
        product, setProduct, images, isGenerating, isSaving, error, setError, setIsSaving,
        handleChange, handleGenerateDescription, handleGenerateBarcode, handleLookup,
        handleImageUpload, removeImage, handleCameraCapture, validate, prepareFormData, relevantAttributes,
        cartonMode, toggleCartonMode, cartonPrice, unitsPerCarton, cartonsReceived, looseUnits, handleCartonChange, moveCostToCarton,
    } = useProductForm({ productToEdit, categories, storeSettings });

    const fileInputRef = useRef<HTMLInputElement>(null);
    const nameRef = useRef<HTMLInputElement>(null);
    const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
    const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
    const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
    const [localSuppliers, setLocalSuppliers] = useState<Supplier[]>(suppliers);
    const [showMore, setShowMore] = useState(false);
    const [touched, setTouched] = useState(false);
    const isNew = !productToEdit.id;

    // What the item is decides which fields mean anything (utils/itemKind).
    const kind = kindOf(product);
    const counted = kind === 'stock' || kind === 'ingredient';
    const [pickKind, setPickKind] = useState(false);
    const setKind = (k: ItemKind) => {
        setTouched(true);
        setProduct(prev => ({
            ...prev,
            itemKind: k,
            trackStock: k === 'stock' || k === 'ingredient',
            // Nothing to count: a new dish never starts with "stock".
            ...(k === 'made_to_order' && isNew ? { stock: 0, reorderPoint: undefined } : {}),
        }));
    };
    // Switching a counted item with units on hand to made to order would make
    // that stock vanish from the records; the server refuses it, so say so here.
    const kindLocked = !isNew && (Number(productToEdit.stock) || 0) > 0;

    // Each fresh add form (including after "Save & add another") starts at the name.
    useEffect(() => {
        setShowMore(false);
        setTouched(false);
        // A kitchen decides this for every item; a shop almost never does.
        setPickKind(!productToEdit.id && storeSettings.businessMode === 'hospitality');
        if (!productToEdit.id) {
            const t = setTimeout(() => nameRef.current?.focus(), 50);
            return () => clearTimeout(t);
        }
    }, [productToEdit, storeSettings.businessMode]);

    useEffect(() => { setLocalSuppliers(suppliers); }, [suppliers]);
    useEffect(() => { onDirtyChange?.(touched); }, [touched, onDirtyChange]);

    const price = Number(product.price) || 0, cost = Number(product.costPrice) || 0, stock = Number(product.stock) || 0;
    const kg = product.unitOfMeasure === 'kg';
    const one = kg ? '1 kg' : 'one';
    const byCrate = cartonMode && !kg;
    const sym = storeSettings.currency?.symbol || '';
    const money = (n: number) => formatCurrency(n, storeSettings);
    const hint = usePriceForCost(cost, product.categoryId || undefined, kind !== 'ingredient' && (isNew || price <= cost));

    // ── The checks ──
    const checks = checkProduct(product, { settings: storeSettings, products, before: isNew ? null : productToEdit })
        // An empty form is not a mistake yet.
        .filter(c => c.id !== 'no-price' || cost > 0 || stock > 0)
        // Already buying by the crate: that is not the slip.
        .map(c => (c.id === 'loss' && byCrate ? { ...c, fixes: undefined } : c));
    const gate = useCheckGate(checks);
    const applyFix = (action: CheckAction) => {
        setTouched(true);
        if (action.type === 'patch') setProduct(prev => ({ ...prev, ...action.patch }));
        else if (action.type === 'open') onOpenExisting(action.productId);
        else if (action.type === 'crate') {
            moveCostToCarton();
            setTimeout(() => document.getElementById('unitsPerCarton')?.focus(), 50);
        }
    };
    const checksFor = (...fields: CheckField[]) => (
        <CheckList checks={gate.visible.filter(c => fields.includes(c.field))} onFix={applyFix} onAccept={gate.accept} className="mt-3" />
    );

    const handleSubmit = async (e: React.FormEvent | React.MouseEvent, addAnother = false) => {
        e.preventDefault();
        if (isSaving) return;

        const validationError = validate();
        if (validationError) {
            setError(validationError);
            if (!product.name.trim()) nameRef.current?.focus();
            return;
        }
        setError('');
        if (!gate.pass()) return;
        setIsSaving(true);

        try {
            const formData = prepareFormData();
            const result = isNew
                ? await api.postFormData<Product>('/products', formData)
                : await api.putFormData<Product>(`/products/${productToEdit.id}`, formData);

            if ((result as any)?.offline) {
                const payload = { ...productToEdit, ...product, price, stock, id: productToEdit.id || `temp_${Date.now()}` } as Product;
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

    // Enter goes to the next box. It used to save, which put half-filled products in the shop.
    const enterMovesOn = (e: React.KeyboardEvent<HTMLFormElement>) => {
        if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
        e.preventDefault();
        const boxes = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>('input:not([type=file]), select')).filter(b => b.offsetParent !== null);
        boxes[boxes.indexOf(e.target) + 1]?.focus();
    };

    const leave = async () => {
        if (touched && !(await confirm({
            title: 'Leave without saving?', message: 'What you typed will be lost.', confirmLabel: 'Leave', cancelLabel: 'Keep typing', danger: true,
        }))) return;
        onCancel();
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
    const scanIcon = <svg aria-hidden fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8V6a2 2 0 0 1 2-2h2M17 4h2a2 2 0 0 1 2 2v2M21 16v2a2 2 0 0 1-2 2h-2M7 20H5a2 2 0 0 1-2-2v-2M7 12h10" /></svg>;

    return (
        <>
            <div className="flex flex-col h-full bg-background overflow-hidden">
                <header className="flex-none flex items-center gap-2 px-3 sm:px-6 h-14 bg-surface border-b border-brand-border sticky top-0 z-20">
                    <button type="button" onClick={leave} aria-label="Go back"
                        className="w-11 h-11 -ml-1 grid place-items-center rounded-full text-brand-text-muted hover:bg-surface-variant transition-colors active:scale-90">
                        <ArrowLeftIcon className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                        <h1 className="text-base sm:text-lg font-bold text-brand-text truncate">{isNew ? 'New product' : 'Edit product'}</h1>
                        {!isNew && <p className="text-xs text-brand-text-muted truncate">{productToEdit.name}</p>}
                    </div>
                </header>

                {/* noValidate: validate() and the checks are the gate. Native checks would also
                    stop on fields folded inside "More details", where the browser cannot show why. */}
                <form onSubmit={handleSubmit} onChange={() => setTouched(true)} onKeyDown={enterMovesOn} noValidate ref={gate.box} className="flex-1 overflow-hidden flex flex-col">
                    <div className="flex-1 overflow-y-auto scroll-smooth px-3 sm:px-6 pt-4 pb-28 sm:py-5 space-y-3 sm:space-y-4 max-w-3xl mx-auto w-full">

                        {/* ── What is it? ── */}
                        <section className={cardCls} aria-labelledby="step-what">
                            <h2 id="step-what" className={sectionTitleCls}>What is it?</h2>
                            <div className="flex gap-3">
                                <button type="button" onClick={() => fileInputRef.current?.click()} aria-label={heroImage ? 'Change photo' : 'Add a photo (optional)'}
                                    className="relative shrink-0 self-end w-[72px] h-[72px] rounded-lg bg-surface-variant border border-dashed border-brand-border hover:border-secondary grid place-items-center text-brand-text-muted overflow-hidden transition-colors">
                                    {heroImage
                                        ? <img src={heroImage} alt="" className="absolute inset-0 w-full h-full object-cover" />
                                        : <span className="grid place-items-center gap-0.5"><CameraIcon className="w-5 h-5" /><span className="text-xs font-medium">Photo</span></span>}
                                </button>
                                <div className="flex-1 min-w-0 self-end">
                                    <label htmlFor="name" className={labelCls}>Name</label>
                                    <input ref={nameRef} type="text" name="name" id="name" value={product.name} onChange={handleChange} required autoComplete="off" placeholder="e.g. Mealie meal 10kg" className={`${fieldCls} text-base font-semibold`} />
                                </div>
                            </div>
                            {checksFor('name')}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                                <div>
                                    <label htmlFor="barcode" className={labelCls}>Barcode <span className="font-normal text-brand-text-muted">(if it has one)</span></label>
                                    <div className="flex gap-2">
                                        <input type="text" name="barcode" id="barcode" inputMode="numeric" value={product.barcode || ''} onChange={handleChange} autoComplete="off" placeholder="Scan or type"
                                            // A hand scanner ends with Enter: look the code up.
                                            onKeyDown={e => { if (e.key === 'Enter' && !product.name && e.currentTarget.value) handleLookup(e.currentTarget.value); }}
                                            className={`${fieldCls} min-w-0`} />
                                        <button type="button" onClick={() => setIsBarcodeScannerOpen(true)} aria-label="Scan barcode"
                                            className="shrink-0 min-h-[44px] px-3 inline-flex items-center gap-2 rounded-lg border border-brand-border text-primary text-sm font-bold hover:bg-surface-variant active:scale-95 transition">
                                            {scanIcon} Scan
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="categoryId" className={labelCls}>Category</label>
                                    <div className="flex gap-2">
                                        <div className="relative flex-1 min-w-0">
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
                            </div>
                            {checksFor('barcode')}

                            <div className="mt-4">
                                <p className={labelCls} id="sold-by">You sell it</p>
                                <div role="radiogroup" aria-labelledby="sold-by" className="flex gap-1 p-1 rounded-lg bg-surface-variant">
                                    {([['unit', 'One at a time'], ['kg', 'By weight (kg)']] as const).map(([v, label]) => (
                                        <button key={v} type="button" role="radio" aria-checked={kg === (v === 'kg')}
                                            onClick={() => {
                                                setTouched(true);
                                                if (v === 'kg') toggleCartonMode(false);
                                                setProduct(prev => ({ ...prev, unitOfMeasure: v }));
                                            }}
                                            className={`flex-1 min-h-[40px] px-3 rounded-md text-sm font-bold transition-colors ${kg === (v === 'kg') ? 'bg-surface text-primary shadow-sm' : 'text-brand-text-muted hover:text-brand-text'}`}>
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {pickKind ? (
                                <div className="mt-4">
                                    <p className={labelCls} id="item-kind-title">What kind of item?</p>
                                    <div role="radiogroup" aria-labelledby="item-kind-title" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        {PICKABLE_KINDS.map(k => {
                                            const active = kind === k;
                                            const disabled = kindLocked && k === 'made_to_order' && kind !== 'made_to_order';
                                            return (
                                                <button key={k} type="button" role="radio" aria-checked={active} disabled={disabled} onClick={() => setKind(k)}
                                                    className={`text-left p-3 rounded-lg border transition-colors ${active ? 'border-primary bg-primary/10' : 'border-brand-border hover:bg-surface-variant'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
                                                    <span className="block text-sm font-bold text-brand-text">{KIND_LABEL[k]}</span>
                                                    <span className="block text-xs text-brand-text-muted mt-0.5">{KIND_HINT[k]}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {kindLocked && kind !== 'made_to_order' && (
                                        <p className="text-xs text-brand-text-muted mt-2">
                                            This item still has {Number(productToEdit.stock)} in stock. Sell it or take it out with Change stock before making it made to order.
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <p className="mt-3 text-sm text-brand-text-muted">
                                    {KIND_LABEL[kind]}{kind === 'stock' && ': counted, and sold as it is'}.{' '}
                                    <button type="button" onClick={() => setPickKind(true)} className="font-bold text-primary hover:underline">Change</button>
                                </p>
                            )}
                        </section>

                        {/* ── Cost and price ── */}
                        <section className={cardCls} aria-labelledby="step-money">
                            <h2 id="step-money" className={sectionTitleCls}>{kind === 'ingredient' ? 'What does it cost?' : 'What does it cost, and what do you sell it for?'}</h2>
                            <div className="space-y-4">
                                {kind === 'made_to_order' ? (
                                    <div>
                                        <label htmlFor="costPrice" className={labelCls}>Costs you about <span className="font-normal text-brand-text-muted">(optional)</span></label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                                            <input type="number" inputMode="decimal" name="costPrice" id="costPrice" value={blankZero(product.costPrice)} onChange={handleChange} onWheel={noWheel} min="0" step="0.01" placeholder="0.00" className={moneyCls} />
                                        </div>
                                        <p className="text-xs text-brand-text-muted mt-1.5">Roughly what one costs to make. Only used to estimate your margin; your books count the ingredients.</p>
                                    </div>
                                ) : (
                                    <CostEntry
                                        byCrate={cartonMode} onByCrate={toggleCartonMode}
                                        cost={product.costPrice} onCost={v => setProduct(prev => ({ ...prev, costPrice: v as any }))}
                                        cratePrice={cartonPrice} onCratePrice={v => handleCartonChange('cartonPrice', v)}
                                        perCrate={unitsPerCarton} onPerCrate={v => handleCartonChange('unitsPerCarton', v)}
                                        storeSettings={storeSettings} kg={kg}
                                    />
                                )}
                                {kind === 'ingredient' ? (
                                    <p className="text-sm text-brand-text-muted">Ingredients are cooked, not sold, so they have no selling price and stay off the till.</p>
                                ) : (
                                    <div>
                                        <label htmlFor="price" className={labelCls}>You sell {kg ? '1 kg' : 'ONE'} for</label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                                            <input type="number" inputMode="decimal" name="price" id="price" value={blankZero(product.price)} onChange={handleChange} onWheel={noWheel} min="0" step="0.01" placeholder="0.00" className={moneyCls} />
                                        </div>
                                        {hint && Math.abs(price - hint.price) > 0.004 && (
                                            <button type="button" onClick={() => { setTouched(true); setProduct(prev => ({ ...prev, price: hint.price })); }}
                                                className="mt-2 w-full text-left text-sm font-semibold px-3 py-2.5 rounded-lg border border-brand-border bg-surface text-primary hover:bg-surface-variant transition-colors">
                                                Use {money(hint.price)} <span className="font-normal text-brand-text-muted">({marginSource(hint)})</span>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                            {checksFor('price')}
                        </section>

                        {/* ── How many ── */}
                        {counted ? (
                            <section className={cardCls} aria-labelledby="step-stock">
                                <h2 id="step-stock" className={sectionTitleCls}>{isNew ? 'How many do you have now?' : 'Stock'}</h2>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {!isNew ? (
                                        <div>
                                            <p className={labelCls}>In stock</p>
                                            <p className="text-xl font-bold tabular-nums text-brand-text">{Number(productToEdit.stock).toLocaleString()}{kg ? ' kg' : ''}</p>
                                            <p className="mt-1 text-xs text-brand-text-muted">To change this, go back and choose <strong>Change stock</strong>, so there is a record of why.</p>
                                        </div>
                                    ) : byCrate ? (
                                        <div>
                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <label htmlFor="cartonsReceived" className={labelCls}>Full crates</label>
                                                    <input id="cartonsReceived" type="number" inputMode="numeric" min="0" step="1" placeholder="0" onWheel={noWheel} value={cartonsReceived} onChange={e => handleCartonChange('cartonsReceived', e.target.value)} className={fieldCls} />
                                                </div>
                                                <div>
                                                    <label htmlFor="looseUnits" className={labelCls}>Loose ones</label>
                                                    <input id="looseUnits" type="number" inputMode="numeric" min="0" step="1" placeholder="0" onWheel={noWheel} value={looseUnits} onChange={e => handleCartonChange('looseUnits', e.target.value)} className={fieldCls} />
                                                </div>
                                            </div>
                                            <p aria-live="polite" className="mt-1.5 text-sm text-brand-text-muted">That is <strong className="tabular-nums text-brand-text">{stock.toLocaleString()}</strong> altogether.</p>
                                        </div>
                                    ) : (
                                        <div>
                                            <label htmlFor="stock" className={labelCls}>{kg ? 'Kilograms in the shop' : 'Count them one by one'}</label>
                                            <input type="number" inputMode={kg ? 'decimal' : 'numeric'} name="stock" id="stock" min="0" step={kg ? '0.01' : '1'} placeholder="0" onWheel={noWheel}
                                                value={blankZero(product.stock)}
                                                // Kept as typed: "0." on the way to "0.5" must survive.
                                                onChange={e => { const v = e.target.value; setProduct(prev => ({ ...prev, stock: v as any })); }} className={fieldCls} />
                                        </div>
                                    )}
                                    <div>
                                        <label htmlFor="reorderPoint" className={labelCls}>Warn me when I am down to</label>
                                        <input type="number" inputMode="numeric" name="reorderPoint" id="reorderPoint" value={product.reorderPoint || ''} onChange={handleChange} onWheel={noWheel} min="0" step="1" placeholder={`${Number(storeSettings.lowStockThreshold) || 5} (your usual)`} className={fieldCls} />
                                    </div>
                                </div>
                                {checksFor('stock')}
                            </section>
                        ) : (
                            <p className="px-1 text-sm text-brand-text-muted">Nothing to count for this one. When it runs out for the night, mark it <strong>sold out</strong> in the Menu app.</p>
                        )}

                        {/* ── The numbers, read back ── */}
                        {price > 0 && cost > 0 && price > cost && kind !== 'ingredient' && (
                            <section aria-live="polite" aria-label="What this means" className="px-4 sm:px-5 py-4 rounded-lg bg-primary/5 border border-primary/20 text-sm text-brand-text leading-relaxed">
                                You pay {money(cost)} for {one} and sell it for {money(price)}, so you make <strong>{money(price - cost)}</strong> on each ({Math.round(((price - cost) / price) * 100)}%).
                                {counted && stock > 0 && <> The {stock.toLocaleString()}{kg ? ' kg' : ''} you have cost you <strong>{money(cost * stock)}</strong> and will bring in <strong>{money(price * stock)}</strong>.</>}
                                <span className="block mt-1 text-brand-text-muted">If that does not sound right, check the numbers above.</span>
                            </section>
                        )}

                        {storeSettings.wholesaleEnabled && kind !== 'ingredient' && (
                            <section className={cardCls}>
                                <h2 className={sectionTitleCls}>Wholesale</h2>
                                <WholesaleFields product={product} setProduct={setProduct} storeSettings={storeSettings} />
                                <p className="text-xs text-brand-text-muted mt-4">Many products to price? Use the Wholesale tab in Stock to do them all on one screen.</p>
                            </section>
                        )}

                        {/* ── Everything else, folded away until wanted ── */}
                        {/* A SKU clash cannot be fixed out of sight, so it opens the fold. */}
                        <details className="group/more" open={showMore || gate.visible.some(c => c.field === 'sku')} onToggle={(e) => setShowMore((e.currentTarget as HTMLDetailsElement).open)}>
                            <summary className="list-none cursor-pointer select-none flex items-center justify-between gap-3 px-5 py-4 rounded-lg border border-brand-border bg-surface hover:bg-surface-variant transition-colors [&::-webkit-details-marker]:hidden">
                                <span>
                                    <span className="block text-sm font-bold text-brand-text">More details</span>
                                    <span className="block text-xs text-brand-text-muted mt-0.5">All optional: supplier, tax, SKU, description, photos</span>
                                </span>
                                <svg aria-hidden className="w-5 h-5 text-brand-text-muted transition-transform group-open/more:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
                            </summary>
                            <div className="space-y-4 pt-4">
                        {/* ── Details ── */}
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>About it</h2>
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

                        {/* ── Tax, codes and size ── */}
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>Tax and codes</h2>
                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="taxClass" className={labelCls}>Tax treatment</label>
                                    <div className="relative">
                                        <select name="taxClass" id="taxClass" value={product.taxClass ?? 'standard'} onChange={handleChange} className={`${fieldCls} appearance-none pr-10`}>
                                            <option value="standard">Standard rated ({storeSettings.taxRate}%)</option>
                                            <option value="zero">Zero rated (0%)</option>
                                            <option value="exempt">Exempt (0%)</option>
                                        </select>
                                        <Chevron />
                                    </div>
                                    <p className="text-xs text-brand-text-muted mt-1.5">Staples are usually zero rated. Zero rated and exempt are both charged nothing, but a tax return reports them separately.</p>
                                </div>
                                <div>
                                    <label htmlFor="sku" className={labelCls}>SKU <span className="font-normal text-brand-text-muted">(your own code, made for you)</span></label>
                                    <div className="flex gap-2">
                                        <input type="text" name="sku" id="sku" value={product.sku} onChange={handleChange} className={`${fieldCls} min-w-0`} />
                                        <button type="button" onClick={() => { setTouched(true); setProduct(prev => ({ ...prev, sku: newProductSku(storeSettings.skuPrefix) })); }}
                                            className="shrink-0 px-3 rounded-lg border border-brand-border text-sm font-semibold text-brand-text hover:bg-surface-variant">New code</button>
                                    </div>
                                    {checksFor('sku')}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {!product.barcode && (
                                        <button type="button" onClick={() => { setTouched(true); handleGenerateBarcode(); }} className="flex-1 min-h-[44px] px-3 rounded-lg border border-brand-border text-sm font-semibold text-brand-text hover:bg-surface-variant">Use the SKU as its barcode</button>
                                    )}
                                    {!!product.barcode && (
                                        <button type="button" onClick={() => { setTouched(true); handleLookup(); }} disabled={isGenerating} className="flex-1 min-h-[44px] px-3 rounded-lg border border-brand-border text-sm font-semibold text-brand-text hover:bg-surface-variant disabled:opacity-50">
                                            {isGenerating ? 'Searching…' : 'Fill in details from the barcode'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </section>

                        {counted && (
                            <section className={cardCls}>
                                <h2 className={sectionTitleCls}>Size and spare stock</h2>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label htmlFor="safetyStock" className={labelCls}>Extra to keep spare</label>
                                        <input type="number" name="safetyStock" id="safetyStock" value={product.safetyStock || ''} onChange={handleChange} onWheel={noWheel} min="0" step="1" className={fieldCls} />
                                    </div>
                                    <div>
                                        <label htmlFor="weight" className={labelCls}>Weight (kg)</label>
                                        <input type="number" name="weight" id="weight" value={product.weight || ''} onChange={handleChange} onWheel={noWheel} min="0" step="0.001" className={fieldCls} />
                                    </div>
                                    <div>
                                        <label htmlFor="dimensions" className={labelCls}>Dimensions</label>
                                        <input type="text" name="dimensions" id="dimensions" value={product.dimensions || ''} onChange={handleChange} placeholder="10 x 20 x 5 cm" className={fieldCls} />
                                    </div>
                                </div>
                            </section>
                        )}

                        {/* ── Images ── */}
                        <section className={cardCls}>
                            <h2 className={sectionTitleCls}>Photos</h2>
                            <div className="flex gap-2 mb-4">
                                <button type="button" onClick={() => fileInputRef.current?.click()} className="flex-1 py-3 px-4 rounded-lg border-2 border-dashed border-brand-border hover:border-secondary bg-surface-variant text-brand-text-muted hover:text-primary transition-colors flex items-center justify-center gap-2 text-sm font-semibold">
                                    <ArrowUpTrayIcon className="w-5 h-5" />
                                    Upload Image
                                </button>
                                <button type="button" onClick={() => setIsCameraModalOpen(true)} className="py-3 px-4 rounded-lg border-2 border-dashed border-brand-border hover:border-secondary bg-surface-variant text-brand-text-muted hover:text-primary transition-colors" aria-label="Take photo">
                                    <CameraIcon className="w-5 h-5" />
                                </button>
                            </div>
                            {images.length > 0 ? (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                                    {images.map((url, index) => (
                                        <div key={index} className="relative group aspect-square rounded-lg overflow-hidden border border-brand-border">
                                            <img src={url.startsWith('data:') ? url : buildAssetUrl(url)} alt={`Product ${index + 1}`} className="w-full h-full object-cover" />
                                            <button type="button" onClick={() => removeImage(index)} className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-danger text-white md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity" aria-label="Remove photo">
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

                    {/* ── Save ── */}
                    <div className="sp-formfoot flex-none border-t border-brand-border bg-surface px-4 sm:px-6 pt-3 safe-area-bottom">
                        <div className="max-w-3xl mx-auto pb-3">
                            {/* Beside the button that was just pressed, not at the top of a scrolled page. */}
                            {error && <p role="alert" className="mb-2 text-sm font-semibold text-danger">{error}</p>}
                            <div className="flex gap-3">
                                {isNew ? (
                                    <button type="button" onClick={(e) => handleSubmit(e, true)} disabled={isSaving} className="flex-1 min-h-[48px] px-2 rounded-lg border border-primary/40 text-primary font-bold text-sm hover:bg-primary/5 active:scale-95 transition disabled:opacity-50">
                                        Save &amp; add another
                                    </button>
                                ) : (
                                    <button type="button" onClick={leave} disabled={isSaving} className="flex-1 min-h-[48px] rounded-lg border border-brand-border text-brand-text font-bold text-sm hover:bg-surface-variant active:scale-95 transition disabled:opacity-50">
                                        Cancel
                                    </button>
                                )}
                                <button type="submit" disabled={isSaving} className="flex-[2] min-h-[48px] rounded-lg bg-primary hover:bg-primary/90 text-on-primary font-bold text-sm active:scale-95 transition disabled:opacity-50">
                                    {isSaving ? 'Saving…' : saveLabel(gate.waiting, isNew ? 'Save product' : 'Save changes')}
                                </button>
                            </div>
                        </div>
                    </div>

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
                            setTouched(true);
                            setProduct(prev => ({ ...prev, barcode: code }));
                            setIsBarcodeScannerOpen(false);
                            if (!product.name && !products.some(p => p.barcode === code)) {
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
