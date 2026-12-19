import React from 'react';
import type { PriceTier, Product, SellPack, StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { MAX_PACKS, MAX_TIERS } from '../../utils/wholesalePricing';

type Form = Omit<Product, 'id'>;

const inputCls = 'w-full px-3 py-2.5 text-sm rounded-lg border border-brand-border bg-surface text-brand-text focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors';
const labelCls = 'block text-xs font-semibold text-brand-text-muted mb-1';
const addCls = 'mt-2 py-2 text-sm font-semibold text-primary hover:underline underline-offset-2';

const RemoveBtn: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
    <button type="button" aria-label={label} onClick={onClick}
        className="h-10 w-10 shrink-0 rounded-lg text-brand-text-muted hover:text-danger hover:bg-surface-variant text-xl leading-none">×</button>
);

/**
 * How this product sells wholesale: a price for wholesale buyers, cheaper
 * prices for larger quantities, and packs sold whole. Shown only in a shop that
 * switched wholesale on in Settings.
 *
 * Rows hold what was typed, so a half-typed number is not corrected under the
 * owner's fingers. The server cleans them on save (services/wholesale-pricing).
 */
const WholesaleFields: React.FC<{
    product: Form;
    setProduct: React.Dispatch<React.SetStateAction<Form>>;
    storeSettings: StoreSettings;
}> = ({ product, setProduct, storeSettings }) => {
    const cost = Number(product.costPrice) || 0;
    const shelf = Number(product.price) || 0;
    const each = product.unitOfMeasure === 'kg' ? 'kg' : 'unit';
    const many = product.unitOfMeasure === 'kg' ? 'kg' : 'units';
    const money = (n: number) => formatCurrency(n, storeSettings);

    const tiers = product.priceTiers ?? [];
    const packs = product.sellPacks ?? [];
    const set = (patch: Partial<Form>) => setProduct(prev => ({ ...prev, ...patch }));
    const setTier = (i: number, patch: Record<string, string>) =>
        set({ priceTiers: tiers.map((t, n) => (n === i ? { ...t, ...patch } : t)) as PriceTier[] });
    const setPack = (i: number, patch: Record<string, string>) =>
        set({ sellPacks: packs.map((p, n) => (n === i ? { ...p, ...patch } : p)) as SellPack[] });

    /** What is wrong with a price per unit, said plainly. */
    const warning = (perUnit: number) => {
        if (!(perUnit > 0) || !Number.isFinite(perUnit)) return null;
        const text = cost > 0 && perUnit < cost - 0.005
            ? `Below what you pay (${money(cost)} a ${each}). You lose money on each one.`
            : shelf > 0 && perUnit >= shelf
                ? 'Not cheaper than the selling price, so the till will ignore it.'
                : null;
        return text && <p role="alert" className="text-xs font-semibold text-danger mt-1.5">{text}</p>;
    };

    return (
        <div className="space-y-5">
            <div className="max-w-xs">
                <label htmlFor="wholesalePrice" className={labelCls}>Wholesale price per {each}</label>
                <input id="wholesalePrice" type="number" min="0" step="0.01" placeholder="0.00" className={inputCls}
                    value={product.wholesalePrice ?? ''} onChange={e => set({ wholesalePrice: e.target.value as any })} />
                {warning(Number(product.wholesalePrice))}
                <p className="text-xs text-brand-text-muted mt-1.5">Charged to customers you mark as wholesale buyers.</p>
            </div>

            <div>
                <h3 className="text-sm font-bold text-brand-text">Cheaper when they buy more</h3>
                <p className="text-xs text-brand-text-muted mt-0.5 mb-2">For any customer, from this quantity up.</p>
                <div className="space-y-2">
                    {tiers.map((t, i) => (
                        <div key={i}>
                            <div className="flex items-end gap-2">
                                <div className="flex-1">
                                    <label htmlFor={`tier-qty-${i}`} className={labelCls}>From ({many})</label>
                                    <input id={`tier-qty-${i}`} type="number" min="2" step="any" placeholder="12" className={inputCls}
                                        value={t.minQty} onChange={e => setTier(i, { minQty: e.target.value })} />
                                </div>
                                <div className="flex-1">
                                    <label htmlFor={`tier-price-${i}`} className={labelCls}>Price per {each}</label>
                                    <input id={`tier-price-${i}`} type="number" min="0" step="0.01" placeholder="0.00" className={inputCls}
                                        value={t.price} onChange={e => setTier(i, { price: e.target.value })} />
                                </div>
                                <RemoveBtn label="Remove this bulk price" onClick={() => set({ priceTiers: tiers.filter((_, n) => n !== i) })} />
                            </div>
                            {warning(Number(t.price))}
                        </div>
                    ))}
                </div>
                {tiers.length < MAX_TIERS && (
                    <button type="button" className={addCls}
                        onClick={() => set({ priceTiers: [...tiers, { minQty: '', price: '' } as any] })}>
                        + Add a bulk price
                    </button>
                )}
            </div>

            <div>
                <h3 className="text-sm font-bold text-brand-text">Sold by the carton, dozen or pack</h3>
                <p className="text-xs text-brand-text-muted mt-0.5 mb-2">What the customer pays for a whole one. Stock still counts in {many}.</p>
                <div className="space-y-3">
                    {packs.map((p, i) => {
                        const perUnit = Number(p.price) / Number(p.units);
                        return (
                            <div key={i} className="p-3 rounded-lg border border-brand-border">
                                <div className="flex items-end gap-2">
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
                                        <div>
                                            <label htmlFor={`pack-name-${i}`} className={labelCls}>Name</label>
                                            <input id={`pack-name-${i}`} type="text" maxLength={30} placeholder="Carton" className={inputCls}
                                                value={p.name} onChange={e => setPack(i, { name: e.target.value })} />
                                        </div>
                                        <div>
                                            <label htmlFor={`pack-units-${i}`} className={labelCls}>{each === 'kg' ? 'Kg' : 'Units'} in one</label>
                                            <input id={`pack-units-${i}`} type="number" min="2" step="any" placeholder="24" className={inputCls}
                                                value={p.units} onChange={e => setPack(i, { units: e.target.value })} />
                                        </div>
                                        <div>
                                            <label htmlFor={`pack-price-${i}`} className={labelCls}>Selling price</label>
                                            <input id={`pack-price-${i}`} type="number" min="0" step="0.01" placeholder="0.00" className={inputCls}
                                                value={p.price} onChange={e => setPack(i, { price: e.target.value })} />
                                        </div>
                                        <div>
                                            <label htmlFor={`pack-code-${i}`} className={labelCls}>Barcode (optional)</label>
                                            <input id={`pack-code-${i}`} type="text" className={inputCls}
                                                value={p.barcode ?? ''} onChange={e => setPack(i, { barcode: e.target.value })}
                                                // A scanner ends with Enter, which would submit the whole form.
                                                onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} />
                                        </div>
                                    </div>
                                    <RemoveBtn label="Remove this pack" onClick={() => set({ sellPacks: packs.filter((_, n) => n !== i) })} />
                                </div>
                                {perUnit > 0 && Number.isFinite(perUnit) && (
                                    <p className="text-xs text-brand-text-muted mt-1.5">Works out at {money(perUnit)} a {each}.</p>
                                )}
                                {warning(perUnit)}
                            </div>
                        );
                    })}
                </div>
                {packs.length < MAX_PACKS && (
                    <button type="button" className={addCls}
                        onClick={() => set({
                            sellPacks: [...packs, {
                                name: packs.length ? '' : 'Carton',
                                units: packs.length ? '' : (product.unitsPerCarton || ''),
                                price: '', barcode: '',
                            } as any],
                        })}>
                        + Add a pack
                    </button>
                )}
            </div>
        </div>
    );
};

export default WholesaleFields;
