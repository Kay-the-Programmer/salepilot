import React, { useEffect, useState } from 'react';
import type { Product, StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { checkPrice } from '../../utils/productChecks';
import { usePriceForCost, marginSource } from '../../hooks/usePriceForCost';
import { Sheet } from '../standalone/AppKit';
import { CheckList, saveLabel, useCheckGate } from './Checks';

/** What a form tells the button that submits it. */
export interface FormState {
    saving: boolean;
    waiting: number;
    /** Something was typed that is not saved. */
    dirty?: boolean;
    /** Nothing to save yet. */
    blocked?: boolean;
}

interface PriceFormProps {
    product: Product;
    storeSettings: StoreSettings;
    /** Must throw when it did not save. */
    onSave: (patch: Partial<Product>) => Promise<unknown>;
    onSaved?: () => void;
    /** The price was fine and the cost was a whole crate's. */
    onCostIsCrate: () => void;
    onState: (s: FormState) => void;
    /** "It's right", said of the figures exactly as they already are. */
    onRightAsIs?: () => void;
}

export const PriceForm: React.FC<PriceFormProps> = ({ product, storeSettings, onSave, onSaved, onCostIsCrate, onState, onRightAsIs }) => {
    const [raw, setRaw] = useState(Number(product.price) > 0 ? String(Number(product.price)) : '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const price = Number(raw) || 0, cost = Number(product.costPrice) || 0;
    const money = (n: number) => formatCurrency(n, storeSettings);
    const each = product.unitOfMeasure === 'kg' ? '1 kg' : 'one';
    const suggested = usePriceForCost(cost, product.categoryId, true);
    // Far above what it sells for now, it is the cost that looks wrong: a price
    // worked out from a whole crate's cost is not one to offer.
    const now = Number(product.price) || 0;
    const hint = suggested && now > 0 && suggested.price > now * 3 ? null : suggested;
    // Already in question: leave the keyboard down so the answers stay in view.
    const [questioned] = useState(() => checkPrice(product, storeSettings, product).some(c => c.id === 'loss' || c.id === 'extra-zero'));

    // Opened to fix a price: a problem left as it was is still a question here.
    const checks = checkPrice({ ...product, price }, storeSettings, product)
        .filter(c => c.id !== 'no-price')
        .map(c => (c.id === 'loss' || c.id === 'extra-zero' ? { ...c, level: 'ask' as const } : c));
    const gate = useCheckGate(checks);
    const dirty = price !== (Number(product.price) || 0);
    useEffect(() => { onState({ saving, waiting: gate.waiting, dirty }); }, [saving, gate.waiting, dirty, onState]);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        if (!(price > 0)) { setError('Enter what you sell it for.'); return; }
        if (!gate.pass()) return;
        setSaving(true);
        setError(null);
        try {
            await onSave({ price });
            onSaved?.();
        } catch (err: any) {
            setError(err?.message || 'Could not save. Check your connection and try again.');
            setSaving(false);
        }
    };

    return (
            <form id="price-sheet" onSubmit={save} noValidate className="space-y-3" ref={gate.box}>
                <label htmlFor="sheet-price" className="block text-sm font-semibold text-brand-text">You sell {each} for</label>
                <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-text-muted font-medium">{storeSettings.currency?.symbol}</span>
                    <input id="sheet-price" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" autoFocus={!questioned} value={raw}
                        onWheel={e => e.currentTarget.blur()} onChange={e => { setRaw(e.target.value); setError(null); }}
                        className="w-full pl-9 pr-3 py-3.5 text-xl font-bold tabular-nums rounded-lg border border-brand-border bg-surface text-brand-text outline-none" />
                </div>
                {hint && Math.abs(hint.price - price) > 0.004 && (
                    <button type="button" onClick={() => setRaw(String(hint.price))}
                        className="w-full text-left text-sm font-semibold px-3 py-2.5 rounded-lg border border-brand-border bg-surface text-primary hover:bg-surface-variant">
                        Use {money(hint.price)} <span className="font-normal text-brand-text-muted">({marginSource(hint)})</span>
                    </button>
                )}
                <p className="text-sm text-brand-text-muted">
                    {cost > 0 ? <>You pay {money(cost)}.{price > cost && <> You make <strong className="text-brand-text">{money(price - cost)}</strong> on {each}.</>}</> : 'No cost recorded for this product yet.'}
                </p>
                <CheckList checks={gate.visible} onAccept={key => {
                        const c = checks.find(x => x.key === key);
                        if (onRightAsIs && price === Number(product.price) && (c?.id === 'loss' || c?.id === 'extra-zero')) onRightAsIs();
                        else gate.accept(key);
                    }}
                    onFix={a => { if (a.type === 'crate') onCostIsCrate(); else if (a.type === 'patch') setRaw(String(a.patch.price ?? '')); }} />
                {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
            </form>
    );
};

/** Change what one product sells for, seeing what it costs while you do. */
const PriceSheet: React.FC<Pick<PriceFormProps, 'product' | 'storeSettings' | 'onSave' | 'onCostIsCrate'> & { onClose: () => void }> = ({ onClose, ...form }) => {
    const [state, setState] = useState<FormState>({ saving: false, waiting: 0 });
    return (
        <Sheet title="Change the price" subtitle={form.product.name} onClose={onClose} footerRow
            footer={<>
                <button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button>
                <button type="submit" form="price-sheet" className="ak-btn" disabled={state.saving}>{state.saving ? 'Saving…' : saveLabel(state.waiting, 'Save')}</button>
            </>}>
            <PriceForm {...form} onSaved={onClose} onState={setState} />
        </Sheet>
    );
};

export default PriceSheet;
