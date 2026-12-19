import React, { useState } from 'react';
import type { Product, StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { costCameFromCrate, costsTooMuch, crateProblem, unitCostOf } from '../../utils/costEntry';
import { Sheet } from '../standalone/AppKit';

const inputCls = 'w-full pl-9 pr-3 py-3.5 text-xl font-bold tabular-nums rounded-lg border border-brand-border bg-surface text-brand-text focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-colors';
const labelCls = 'block text-sm font-semibold text-brand-text-muted mb-1.5';

interface CostEntryProps {
    /** Buying by the crate: the crate's price and size are asked for, and one is worked out. */
    byCrate: boolean;
    onByCrate: (on: boolean) => void;
    cost: string | number | undefined;
    onCost: (v: string) => void;
    cratePrice: string;
    onCratePrice: (v: string) => void;
    perCrate: string;
    onPerCrate: (v: string) => void;
    /** "That was the price of a whole crate": the typed cost becomes the crate price. */
    onMoveToCrate: () => void;
    sellingPrice: string | number | undefined;
    storeSettings: StoreSettings;
    /** Weighed goods are costed per kg and never by the crate. */
    kg?: boolean;
}

/**
 * The one place a cost is typed. "One at a time" and "By the crate" sit side by
 * side above the box they change, so the choice is made before the number is,
 * and each box says in words what it is the price OF.
 */
export const CostEntry: React.FC<CostEntryProps> = ({
    byCrate, onByCrate, cost, onCost, cratePrice, onCratePrice, perCrate, onPerCrate, onMoveToCrate,
    sellingPrice, storeSettings, kg,
}) => {
    const sym = storeSettings.currency?.symbol || '';
    const money = (n: number) => formatCurrency(n, storeSettings);
    const crate = byCrate && !kg;
    const each = crate ? unitCostOf(cratePrice, perCrate) : Number(cost) || 0;
    const loss = costsTooMuch(each, sellingPrice);

    const tab = (on: boolean, label: string, sub: string, id?: string) => (
        <button type="button" role="radio" aria-checked={crate === on} id={id} onClick={() => { if (crate !== on) onByCrate(on); }}
            className={`text-left px-3 py-2.5 rounded-lg border transition-colors ${crate === on ? 'border-secondary bg-secondary/10 ring-2 ring-secondary/20' : 'border-brand-border hover:bg-surface-variant'}`}>
            <span className="block text-sm font-bold text-brand-text">{label}</span>
            <span className="block text-xs text-brand-text-muted mt-0.5">{sub}</span>
        </button>
    );

    return (
        <div>
            {!kg && (
                <>
                    <p className={labelCls} id="cost-how">How do you buy it?</p>
                    <div role="radiogroup" aria-labelledby="cost-how" className="grid grid-cols-2 gap-2 mb-3">
                        {tab(false, 'One at a time', 'I know the cost of one')}
                        {tab(true, 'By the crate', 'Carton, case, box or pack', 'cost-by-crate')}
                    </div>
                </>
            )}

            {crate ? (
                <>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label htmlFor="cartonPrice" className={labelCls}>Price of a <strong className="text-brand-text">whole crate</strong></label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                                <input id="cartonPrice" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00"
                                    value={cratePrice} onChange={e => onCratePrice(e.target.value)} className={inputCls} />
                            </div>
                        </div>
                        <div>
                            <label htmlFor="unitsPerCarton" className={labelCls}>How many in one crate</label>
                            <input id="unitsPerCarton" type="number" inputMode="numeric" min="2" step="1" placeholder="24"
                                value={perCrate} onChange={e => onPerCrate(e.target.value)} className={inputCls.replace('pl-9', 'pl-4')} />
                        </div>
                    </div>
                    <p aria-live="polite" className="mt-2 px-3 py-2.5 rounded-lg bg-success-muted text-sm text-brand-text">
                        {each > 0
                            ? <>Cost of <strong>one</strong>: <strong className="tabular-nums">{money(each)}</strong></>
                            : 'Fill in both and the cost of one is worked out for you.'}
                    </p>
                </>
            ) : (
                <>
                    <label htmlFor="costPrice" className={labelCls}>{kg ? 'Cost of 1 kg' : <>Cost of <strong className="text-brand-text">ONE</strong> (one bottle, one piece)</>}</label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                        <input id="costPrice" name="costPrice" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00"
                            value={cost === 0 ? '' : cost ?? ''} onChange={e => onCost(e.target.value)} className={inputCls} />
                    </div>
                </>
            )}

            {loss && (
                <div role="alert" className="mt-2 p-3 rounded-lg border border-danger/30 bg-danger-muted/60 text-sm text-danger">
                    <p className="font-semibold">
                        One costs {money(each)} but sells for {money(Number(sellingPrice))}. You would lose {money(each - Number(sellingPrice))} on every one.
                    </p>
                    {!crate && !kg ? (
                        <button type="button" onClick={onMoveToCrate}
                            className="mt-2 w-full sm:w-auto px-3 py-2.5 rounded-lg bg-primary text-on-primary font-bold text-sm">
                            {money(each)} is for a whole crate
                        </button>
                    ) : !kg && <p className="mt-1">Check the crate price, how many are in it, and the selling price.</p>}
                </div>
            )}
        </div>
    );
};

/** Change the cost of an existing product, from its page. */
export const CostSheet: React.FC<{
    product: Product;
    storeSettings: StoreSettings;
    onClose: () => void;
    onSave: (patch: Partial<Product>) => Promise<void>;
}> = ({ product, storeSettings, onClose, onSave }) => {
    const fromCrate = costCameFromCrate(product);
    const [byCrate, setByCrate] = useState(fromCrate);
    const [cost, setCost] = useState(product.costPrice ? String(product.costPrice) : '');
    const [cratePrice, setCratePrice] = useState(fromCrate ? String(product.cartonPrice) : '');
    const [perCrate, setPerCrate] = useState(Number(product.unitsPerCarton) > 1 ? String(product.unitsPerCarton) : '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const each = byCrate ? unitCostOf(cratePrice, perCrate) : Number(cost) || 0;

    const save = async () => {
        const problem = byCrate ? crateProblem(cratePrice, perCrate) : null;
        if (problem || !(each > 0)) { setError(problem || 'Enter what it costs.'); return; }
        setSaving(true);
        setError(null);
        try {
            await onSave(byCrate
                ? { costPrice: each, cartonPrice: Number(cratePrice), unitsPerCarton: Math.floor(Number(perCrate)) }
                // 0 clears the old crate price, which no longer explains the cost.
                : { costPrice: each, ...(product.cartonPrice ? { cartonPrice: 0 } : {}) });
            onClose();
        } catch (e: any) {
            setError(e?.message || 'Could not save. Check your connection and try again.');
            setSaving(false);
        }
    };

    return (
        <Sheet title="Change the cost" subtitle={product.name} onClose={onClose} footerRow
            footer={<>
                <button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button>
                <button type="button" className="ak-btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
            </>}>
            <CostEntry
                byCrate={byCrate} onByCrate={setByCrate}
                cost={cost} onCost={setCost}
                cratePrice={cratePrice} onCratePrice={setCratePrice}
                perCrate={perCrate} onPerCrate={setPerCrate}
                onMoveToCrate={() => { setCratePrice(cost); setByCrate(true); }}
                sellingPrice={product.price} storeSettings={storeSettings} kg={product.unitOfMeasure === 'kg'}
            />
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}
        </Sheet>
    );
};

export default CostEntry;
