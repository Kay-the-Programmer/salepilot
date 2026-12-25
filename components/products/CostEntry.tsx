import React, { useEffect, useState } from 'react';
import type { Product, StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { costCameFromCrate, crateProblem, unitCostOf } from '../../utils/costEntry';
import { checkPrice } from '../../utils/productChecks';
import { Sheet } from '../standalone/AppKit';
import { CheckList, saveLabel, useCheckGate } from './Checks';
import type { FormState } from './PriceSheet';

const inputCls = 'w-full pl-9 pr-3 py-3.5 text-xl font-bold tabular-nums rounded-lg border border-brand-border bg-surface text-brand-text outline-none transition-colors';
const labelCls = 'block text-sm font-semibold text-brand-text mb-1.5';
/** A scroll over a focused number box changes the number without a word. */
const noWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();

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
    storeSettings: StoreSettings;
    /** Weighed goods are costed per kg and never by the crate. */
    kg?: boolean;
}

/**
 * The one place a cost is typed. "One at a time" and "By the crate" sit side by
 * side above the box they change, so the choice is made before the number is,
 * and each box says in words what it is the price OF. Whether the result makes
 * sense is for the screen around it to say (utils/productChecks).
 */
export const CostEntry: React.FC<CostEntryProps> = ({
    byCrate, onByCrate, cost, onCost, cratePrice, onCratePrice, perCrate, onPerCrate, storeSettings, kg,
}) => {
    const sym = storeSettings.currency?.symbol || '';
    const crate = byCrate && !kg;
    const each = crate ? unitCostOf(cratePrice, perCrate) : 0;

    const tab = (on: boolean, label: string, id?: string) => (
        <button type="button" role="radio" aria-checked={crate === on} id={id} onClick={() => { if (crate !== on) onByCrate(on); }}
            className={`flex-1 min-h-[40px] px-3 rounded-md text-sm font-bold transition-colors ${crate === on ? 'bg-surface text-primary shadow-sm' : 'text-brand-text-muted hover:text-brand-text'}`}>
            {label}
        </button>
    );

    return (
        <div>
            {!kg && (
                <>
                    <p className={labelCls} id="cost-how">How do you buy it?</p>
                    <div role="radiogroup" aria-labelledby="cost-how" className="flex gap-1 p-1 mb-3 rounded-lg bg-surface-variant">
                        {tab(false, 'One at a time')}
                        {tab(true, 'By the crate or box', 'cost-by-crate')}
                    </div>
                </>
            )}

            {crate ? (
                <>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label htmlFor="cartonPrice" className={labelCls}>Price of a whole crate</label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                                <input id="cartonPrice" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" onWheel={noWheel}
                                    value={cratePrice} onChange={e => onCratePrice(e.target.value)} className={inputCls} />
                            </div>
                        </div>
                        <div>
                            <label htmlFor="unitsPerCarton" className={labelCls}>How many in it</label>
                            <input id="unitsPerCarton" type="number" inputMode="numeric" min="2" step="1" placeholder="24" onWheel={noWheel}
                                value={perCrate} onChange={e => onPerCrate(e.target.value)} className={inputCls.replace('pl-9', 'pl-4')} />
                        </div>
                    </div>
                    <p aria-live="polite" className="mt-2 text-sm text-brand-text-muted">
                        {each > 0
                            ? <>So one costs you <strong className="tabular-nums text-brand-text">{formatCurrency(each, storeSettings)}</strong>.</>
                            : 'Fill in both and the cost of one is worked out for you.'}
                    </p>
                </>
            ) : (
                <>
                    <label htmlFor="costPrice" className={labelCls}>You pay for {kg ? '1 kg' : 'ONE'}</label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{sym}</span>
                        <input id="costPrice" name="costPrice" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" onWheel={noWheel}
                            value={cost === 0 ? '' : cost ?? ''} onChange={e => onCost(e.target.value)} className={inputCls} />
                    </div>
                </>
            )}
        </div>
    );
};

interface CostFormProps {
    product: Product;
    storeSettings: StoreSettings;
    /** Must throw when it did not save. */
    onSave: (patch: Partial<Product>) => Promise<unknown>;
    onSaved?: () => void;
    /** Opened because the recorded cost was really a whole crate's price. */
    costIsCrate?: boolean;
    onState: (s: FormState) => void;
}

export const CostForm: React.FC<CostFormProps> = ({ product, storeSettings, onSave, onSaved, costIsCrate, onState }) => {
    const fromCrate = costCameFromCrate(product);
    const typed = Number(product.costPrice) > 0 ? String(Number(product.costPrice)) : '';
    const [byCrate, setByCrate] = useState(fromCrate || !!costIsCrate);
    const [cost, setCost] = useState(typed);
    const [cratePrice, setCratePrice] = useState(costIsCrate ? typed : fromCrate ? String(product.cartonPrice) : '');
    const [perCrate, setPerCrate] = useState(Number(product.unitsPerCarton) > 1 ? String(product.unitsPerCarton) : '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const kg = product.unitOfMeasure === 'kg';
    const crate = byCrate && !kg;
    const each = crate ? unitCostOf(cratePrice, perCrate) : Number(cost) || 0;

    const checks = each > 0
        ? checkPrice({ ...product, costPrice: each }, storeSettings, product)
            .filter(c => c.id !== 'no-price')
            // Already buying by the crate: that is not the slip.
            .map(c => (c.id === 'loss' || c.id === 'extra-zero' ? { ...c, level: 'ask' as const, fixes: crate || c.id !== 'loss' ? undefined : c.fixes } : c))
        : [];
    const gate = useCheckGate(checks);
    const [opened] = useState({ cost, cratePrice, perCrate });
    const dirty = cost !== opened.cost || cratePrice !== opened.cratePrice || perCrate !== opened.perCrate;
    useEffect(() => { onState({ saving, waiting: gate.waiting, dirty }); }, [saving, gate.waiting, dirty, onState]);
    // Straight to the one number that is missing.
    useEffect(() => { document.getElementById(crate ? (cratePrice ? 'unitsPerCarton' : 'cartonPrice') : 'costPrice')?.focus();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        const problem = crate ? crateProblem(cratePrice, perCrate) : null;
        if (problem || !(each > 0)) { setError(problem || 'Enter what it costs.'); return; }
        if (!gate.pass()) return;
        setSaving(true);
        setError(null);
        try {
            await onSave(crate
                ? { costPrice: each, cartonPrice: Number(cratePrice), unitsPerCarton: Math.floor(Number(perCrate)) }
                // 0 clears the old crate price, which no longer explains the cost.
                : { costPrice: each, ...(product.cartonPrice ? { cartonPrice: 0 } : {}) });
            onSaved?.();
        } catch (err: any) {
            setError(err?.message || 'Could not save. Check your connection and try again.');
            setSaving(false);
        }
    };

    return (
            <form id="cost-sheet" onSubmit={save} noValidate className="space-y-3" ref={gate.box}>
                <CostEntry
                    byCrate={byCrate} onByCrate={setByCrate}
                    cost={cost} onCost={setCost}
                    cratePrice={cratePrice} onCratePrice={setCratePrice}
                    perCrate={perCrate} onPerCrate={setPerCrate}
                    storeSettings={storeSettings} kg={kg}
                />
                {each > 0 && Number(product.price) > each && (
                    <p className="text-sm text-brand-text-muted">
                        You sell it for {formatCurrency(Number(product.price), storeSettings)}, so you make <strong className="text-brand-text">{formatCurrency(Number(product.price) - each, storeSettings)}</strong> on each.
                    </p>
                )}
                <CheckList checks={gate.visible} onAccept={gate.accept}
                    onFix={a => {
                        if (a.type !== 'crate') return;
                        setCratePrice(cost); setByCrate(true);
                        setTimeout(() => document.getElementById('unitsPerCarton')?.focus(), 50);
                    }} />
                {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
            </form>
    );
};

/** Change the cost of an existing product, from its page, the list or a delivery. */
export const CostSheet: React.FC<Pick<CostFormProps, 'product' | 'storeSettings' | 'onSave' | 'costIsCrate'> & { onClose: () => void }> = ({ onClose, ...form }) => {
    const [state, setState] = useState<FormState>({ saving: false, waiting: 0 });
    return (
        <Sheet title="Change the cost" subtitle={form.product.name} onClose={onClose} footerRow
            footer={<>
                <button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button>
                <button type="submit" form="cost-sheet" className="ak-btn" disabled={state.saving}>{state.saving ? 'Saving…' : saveLabel(state.waiting, 'Save')}</button>
            </>}>
            <CostForm {...form} onSaved={onClose} onState={setState} />
        </Sheet>
    );
};

export default CostEntry;
