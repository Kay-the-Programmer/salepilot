import React, { useEffect, useRef, useState } from 'react';
import { Product, PurchaseOrder, StoreSettings } from '../types';
import { formatCurrency } from '../utils/currency';
import { CheckAction, checkStockMove } from '../utils/productChecks';
import { thresholdFor } from './purchase-orders/poModel';
import { CheckList, saveLabel, useCheckGate } from './products/Checks';
import { Sheet } from './standalone/AppKit';

/** How a reception is tied to purchasing — chosen inline, never in a second pop-up. */
export type ReceiveLink =
    | { kind: 'none' }
    | { kind: 'po'; po: PurchaseOrder }
    | { kind: 'new-po' };

interface StockAdjustmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (productId: string, newQuantity: number, reason: string, link?: ReceiveLink) => void;
    product: Product | null;
    storeSettings: StoreSettings;
    initialReason?: string;
    /** Open purchase orders (ordered / partially received) that include this product. */
    openPurchaseOrders?: PurchaseOrder[];
    /** Supplier a "new PO record" would be raised against; omitted when none exists. */
    newPoSupplierName?: string;
    /** Opens the cost editor over this sheet. */
    onChangeCost?: (product: Product) => void;
}

/** What happened to the stock. The answer decides the sign, so nobody has to. */
type Direction = 'in' | 'out' | 'set';
const MOVES: { id: Direction; label: string; path: string }[] = [
    { id: 'in', label: 'Came in', path: 'M12 4v12m0 0-4.5-4.5M12 16l4.5-4.5M4 20h16' },
    { id: 'out', label: 'Went out', path: 'M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 20h16' },
    { id: 'set', label: 'I counted it', path: 'M9 5h6M9 3h6v4H9zM7 5H5v16h14V5h-2M8.5 14l2.5 2.5 4.5-5' },
];
/** The values are what the server and the books know each reason by. */
const REASONS: Record<Direction, { value: string; label: string }[]> = {
    in: [{ value: 'Receiving Stock', label: 'Delivery' }, { value: 'Return', label: 'Customer return' }, { value: 'Other', label: 'Something else' }],
    out: [{ value: 'Damaged Goods', label: 'Damaged or expired' }, { value: 'Theft', label: 'Stolen or missing' }, { value: 'Personal Use', label: 'Own use' }, { value: 'Other', label: 'Something else' }],
    set: [],
};
const directionOf = (reason: string): Direction =>
    reason === 'Stock Count' ? 'set' : REASONS.out.some(r => r.value === reason && reason !== 'Other') ? 'out' : 'in';

/** Whole numbers for goods sold one at a time, two decimals for kg. */
const roundQty = (value: number, isKg: boolean): number => (isKg ? Math.round(value * 100) / 100 : Math.round(value));

const inputCls = 'w-full h-12 px-3 text-lg font-bold bg-surface border border-brand-border rounded-lg text-brand-text text-center tabular-nums outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20';
const labelCls = 'block text-sm font-semibold text-brand-text mb-1.5';
const chip = (on: boolean) =>
    `min-h-[40px] px-3.5 rounded-full text-sm font-bold border transition active:scale-95 ${on ? 'bg-primary border-primary text-on-primary' : 'bg-surface border-brand-border text-brand-text hover:border-primary/40'}`;

/**
 * Stock change sheet: what happened, how many, and what that leaves.
 *
 * A delivery is still open, type, Save. Taking stock out asks why first,
 * because damage, theft and own use land in different places in the books.
 */
const StockAdjustmentModal: React.FC<StockAdjustmentModalProps> = (props) =>
    (props.isOpen && props.product ? <StockSheet key={props.product.id} {...props} product={props.product} /> : null);

const StockSheet: React.FC<StockAdjustmentModalProps & { product: Product }> = ({
    onClose, onSave, product, storeSettings, initialReason, openPurchaseOrders = [], newPoSupplierName, onChangeCost,
}) => {
    const [direction, setDirection] = useState<Direction>(directionOf(initialReason || 'Receiving Stock'));
    const [reason, setReason] = useState(initialReason || 'Receiving Stock');
    const [customReason, setCustomReason] = useState('');
    const [amount, setAmount] = useState('');
    const [byCarton, setByCarton] = useState(false);
    const [cartonsInput, setCartonsInput] = useState('');
    const [perInput, setPerInput] = useState(Number(product.unitsPerCarton) > 1 ? String(product.unitsPerCarton) : '');
    // One open order for this product is almost certainly what just arrived.
    const [linkChoice, setLinkChoice] = useState(openPurchaseOrders.length === 1 ? openPurchaseOrders[0].id : 'none');
    const amountRef = useRef<HTMLInputElement>(null);

    const isKg = product.unitOfMeasure === 'kg';
    const show = (n: number) => `${roundQty(n, isKg).toLocaleString()}${isKg ? ' kg' : ''}`;
    const have = roundQty(Number(product.stock) || 0, isKg);
    const cost = Number(product.costPrice) || 0;
    const receiving = reason === 'Receiving Stock';
    const cartons = receiving && byCarton && !isKg;
    const amountRe = isKg ? /^\d*(\.\d{0,2})?$/ : /^\d*$/;

    useEffect(() => { requestAnimationFrame(() => amountRef.current?.focus()); }, [direction, byCarton]);

    const pickDirection = (d: Direction) => {
        setDirection(d);
        setReason(d === 'in' ? 'Receiving Stock' : d === 'set' ? 'Stock Count' : '');
        setAmount('');
        setByCarton(false);
    };
    const pickReason = (value: string) => {
        if (value === 'Stock Count') return pickDirection('set');
        if (value === 'Receiving Stock' && direction !== 'in') { setDirection('in'); setAmount(''); }
        setReason(value);
        if (value !== 'Other') requestAnimationFrame(() => amountRef.current?.focus());
    };

    const typed = cartons
        ? (cartonsInput && perInput ? (parseInt(cartonsInput, 10) || 0) * (parseInt(perInput, 10) || 0) : NaN)
        : (amount !== '' && amount !== '.' ? parseFloat(amount) : NaN);
    const hasQuantity = Number.isFinite(typed) && (direction === 'set' ? typed >= 0 : typed > 0);
    const quantity = hasQuantity ? roundQty(typed, isKg) : 0;
    const after = !hasQuantity ? have : direction === 'set' ? quantity : roundQty(have + (direction === 'out' ? -quantity : quantity), isKg);

    const po = receiving ? openPurchaseOrders.find(p => p.id === linkChoice) : undefined;
    const outstanding = po ? po.items.filter(i => i.productId === product.id)
        .reduce((left, i) => left + Math.max(0, (Number(i.quantity) || 0) - (Number(i.receivedQuantity) || 0)), 0) : undefined;

    const checks = hasQuantity
        ? checkStockMove({ product, direction, reason, quantity, byCarton: cartons, outstanding, threshold: thresholdFor(product, storeSettings), settings: storeSettings })
        : [];
    const gate = useCheckGate(onChangeCost ? checks : checks.filter(c => c.id !== 'move-no-cost'));

    const fix = (a: CheckAction) => {
        if (a.type === 'quantity') { setByCarton(false); setAmount(String(a.value)); }
        else if (a.type === 'cartons') { setByCarton(true); setCartonsInput(String(a.value)); }
        else if (a.type === 'reason') pickReason(a.value);
        else if (a.type === 'unlink') setLinkChoice('none');
        else if (a.type === 'cost') onChangeCost?.(product);
    };

    const missing = !reason ? 'Choose what happened'
        : reason === 'Other' && !customReason.trim() ? 'Say why'
            : !hasQuantity ? (direction === 'set' ? 'Type what you counted' : 'Type how many') : null;

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (missing || !gate.pass()) return;
        const custom = customReason.trim();
        // The server reads these two words as "this is the new total".
        const why = reason !== 'Other' ? reason : /^(stock count|quick adjustment)$/i.test(custom) ? `Other: ${custom}` : custom;
        const link: ReceiveLink | undefined = !receiving ? undefined
            : linkChoice === 'new' ? { kind: 'new-po' } : po ? { kind: 'po', po } : { kind: 'none' };
        onSave(product.id, direction === 'out' ? -quantity : quantity, why, link);
        onClose();
    };

    const step = (by: number) => setAmount(String(Math.max(0, roundQty((parseFloat(amount) || 0) + by, isKg))));
    const stepBtn = 'w-14 h-14 shrink-0 rounded-lg border border-brand-border bg-surface text-2xl font-bold text-brand-text hover:bg-surface-variant active:scale-95 transition';
    const action = direction === 'set' ? `Set stock to ${show(quantity)}` : direction === 'in' ? `Add ${show(quantity)}` : `Take out ${show(quantity)}`;

    return (
        <Sheet title={product.name} subtitle={<>The app says you have <strong className="tabular-nums">{show(have)}</strong></>} onClose={onClose}
            footer={<button type="submit" form="stock-sheet" className="ak-btn" disabled={!!missing}>{missing ?? saveLabel(gate.waiting, action)}</button>}>
            <form id="stock-sheet" onSubmit={submit} noValidate className="space-y-4" ref={gate.box}>
                <div role="radiogroup" aria-label="What happened?" className="grid grid-cols-3 gap-2">
                    {MOVES.map(m => (
                        <button key={m.id} type="button" role="radio" aria-checked={direction === m.id} onClick={() => pickDirection(m.id)}
                            className={`min-h-[64px] p-2 flex flex-col items-center justify-center gap-1 rounded-lg border text-sm font-bold transition active:scale-95 ${direction === m.id ? 'border-primary bg-primary/10 text-primary' : 'border-brand-border text-brand-text hover:bg-surface-variant'}`}>
                            <svg aria-hidden className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={m.path} /></svg>
                            {m.label}
                        </button>
                    ))}
                </div>

                {REASONS[direction].length > 0 && (
                    <div role="radiogroup" aria-label="Why?">
                        {direction === 'out' && <p className={labelCls}>What happened to it?</p>}
                        <div className="flex flex-wrap gap-2">
                            {REASONS[direction].map(r => (
                                <button key={r.value} type="button" role="radio" aria-checked={reason === r.value} onClick={() => pickReason(r.value)} className={chip(reason === r.value)}>{r.label}</button>
                            ))}
                        </div>
                    </div>
                )}
                {reason === 'Other' && (
                    <div>
                        <label htmlFor="stock-why" className={labelCls}>Why?</label>
                        <input id="stock-why" value={customReason} onChange={e => setCustomReason(e.target.value)} autoFocus placeholder="A few words, for your records" className={`${inputCls} !text-left !text-base !font-medium`} />
                    </div>
                )}

                <div>
                    <div className="flex items-center justify-between gap-2">
                        <label htmlFor={cartons ? 'stock-cartons' : 'stock-amount'} className={labelCls}>
                            {direction === 'set' ? 'How many did you count?' : direction === 'out' ? 'How many went out?' : 'How many came in?'}
                        </label>
                        {receiving && !isKg && (
                            <button type="button" onClick={() => setByCarton(c => !c)} className="mb-1.5 text-sm font-bold text-primary hover:underline">
                                {byCarton ? 'Count one by one' : 'Count in crates'}
                            </button>
                        )}
                    </div>
                    {cartons ? (
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <input ref={amountRef} id="stock-cartons" inputMode="numeric" value={cartonsInput} placeholder="0" className={inputCls}
                                    onChange={e => { if (/^\d*$/.test(e.target.value)) setCartonsInput(e.target.value); }} />
                                <p className="mt-1 text-xs text-center text-brand-text-muted">crates</p>
                            </div>
                            <div>
                                <input id="stock-per-carton" aria-label="How many in one crate" inputMode="numeric" value={perInput} placeholder="24" className={inputCls}
                                    onChange={e => { if (/^\d*$/.test(e.target.value)) setPerInput(e.target.value); }} />
                                <p className="mt-1 text-xs text-center text-brand-text-muted">in each crate</p>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2">
                            <button type="button" className={stepBtn} onClick={() => step(-1)} aria-label="One less">−</button>
                            <input ref={amountRef} id="stock-amount" inputMode={isKg ? 'decimal' : 'numeric'} value={amount} placeholder={isKg ? '0.00' : '0'} autoComplete="off"
                                onChange={e => { if (amountRe.test(e.target.value)) setAmount(e.target.value); }}
                                className="w-full min-w-0 h-14 px-3 text-3xl font-bold tabular-nums bg-surface border-2 border-brand-border rounded-lg text-brand-text text-center outline-none focus:border-secondary placeholder:text-brand-text-muted/40" />
                            <button type="button" className={stepBtn} onClick={() => step(1)} aria-label="One more">+</button>
                        </div>
                    )}
                </div>

                <CheckList checks={gate.visible} onFix={fix} onAccept={gate.accept} />

                {hasQuantity && after >= 0 && (
                    <p aria-live="polite" className="px-4 py-3 rounded-lg bg-surface-variant text-sm text-brand-text">
                        {direction !== 'set'
                            ? <>You had {show(have)}. Now you will have <strong className="tabular-nums">{show(after)}</strong>.</>
                            : after === have ? <>That matches the app. Nothing is missing.</>
                                : <>Your stock goes from {show(have)} to <strong className="tabular-nums">{show(after)}</strong>.</>}
                        {direction === 'in' && receiving && cost > 0 && <> These cost {formatCurrency(cost * quantity, storeSettings)}.</>}
                        {direction === 'out' && cost > 0 && <> That is {formatCurrency(cost * quantity, storeSettings)} of stock.</>}
                    </p>
                )}
                {receiving && cost > 0 && onChangeCost && (
                    <p className="text-sm text-brand-text-muted">
                        You pay {formatCurrency(cost, storeSettings)} for {isKg ? '1 kg' : 'one'}.{' '}
                        <button type="button" onClick={() => onChangeCost(product)} className="font-bold text-primary hover:underline">Price changed?</button>
                    </p>
                )}

                {receiving && (openPurchaseOrders.length > 0 || !!newPoSupplierName) && (
                    <div>
                        <p className={labelCls}>Is it from an order?</p>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className={chip(linkChoice === 'none')} aria-pressed={linkChoice === 'none'} onClick={() => setLinkChoice('none')}>No</button>
                            {openPurchaseOrders.map(p => (
                                <button key={p.id} type="button" className={chip(linkChoice === p.id)} aria-pressed={linkChoice === p.id} onClick={() => setLinkChoice(p.id)}>
                                    {p.poNumber}{p.supplierName ? ` · ${p.supplierName}` : ''}
                                </button>
                            ))}
                            {newPoSupplierName && (
                                <button type="button" className={chip(linkChoice === 'new')} aria-pressed={linkChoice === 'new'} onClick={() => setLinkChoice('new')}>
                                    Record as bought from {newPoSupplierName}
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </form>
        </Sheet>
    );
};

export default StockAdjustmentModal;
