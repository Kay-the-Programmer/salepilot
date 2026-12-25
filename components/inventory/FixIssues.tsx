import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Product, StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import { ISSUE_ADVICE, ISSUE_LABEL, ProductIssue, fixQueue, issueKey } from '../../utils/productChecks';
import { isCounted } from '../../utils/itemKind';
import { Sheet } from '../standalone/AppKit';
import { useConfirm } from '../ui/useConfirm';
import { CostForm } from '../products/CostEntry';
import { FormState, PriceForm } from '../products/PriceSheet';
import { saveLabel } from '../products/Checks';
import { ProductThumb } from './ProductRow';

const IDLE: FormState = { saving: false, waiting: 0, dirty: false };
const boxCls = 'w-full px-4 py-3.5 text-xl font-bold tabular-nums rounded-lg border border-brand-border bg-surface text-brand-text outline-none';
const failText = (err: any) => err?.message || 'Could not save. Check your connection and try again.';
const count = (raw: string) => (raw.trim() !== '' && Number(raw) >= 0 ? Number(raw) : null);

interface StepProps { onSaved: () => void; onState: (s: FormState) => void }

/** Stock went below zero: only somebody at the shelf knows the real number. */
const CountForm: React.FC<StepProps & { onSave: (n: number) => Promise<unknown> }> = ({ onSave, onSaved, onState }) => {
    const [raw, setRaw] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { onState({ saving, waiting: 0, dirty: raw !== '' }); }, [saving, raw, onState]);
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const n = count(raw);
        if (saving) return;
        if (n === null) { setError('Enter how many are on the shelf. 0 is fine.'); return; }
        setSaving(true); setError(null);
        try { await onSave(n); onSaved(); } catch (err) { setError(failText(err)); setSaving(false); }
    };
    return (
        <form id="count-sheet" onSubmit={save} noValidate className="space-y-3">
            <label htmlFor="fix-count" className="block text-sm font-semibold text-brand-text">How many are on the shelf now?</label>
            <input id="fix-count" type="number" inputMode="decimal" min="0" step="any" placeholder="0" autoFocus value={raw} className={boxCls}
                onWheel={e => e.currentTarget.blur()} onChange={e => { setRaw(e.target.value); setError(null); }} />
            {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        </form>
    );
};

export type MergeDuplicate = (keep: Product, drop: Product, stock: number | null) => Promise<unknown>;

/** Two of the same: choose the one to keep, and say how many there really are. */
const DuplicateForm: React.FC<StepProps & { pair: [Product, Product]; storeSettings: StoreSettings; onMerge: MergeDuplicate }> = ({ pair, storeSettings, onMerge, onSaved, onState }) => {
    // The pair as first shown: a half-finished save must not change the sum under the user.
    const [items] = useState(pair);
    const [keepId, setKeepId] = useState<string | null>(null);
    const counted = items.every(isCounted);
    const stocks = items.map(p => Math.max(0, Number(p.stock) || 0));
    const [raw, setRaw] = useState(String(stocks[0] + stocks[1]));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { onState({ saving, waiting: 0, dirty: !!keepId, blocked: !keepId }); }, [saving, keepId, onState]);
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const keep = items.find(p => p.id === keepId), drop = items.find(p => p.id !== keepId);
        if (saving || !keep || !drop) return;
        const n = counted ? count(raw) : null;
        if (counted && n === null) { setError('Enter how many there are altogether.'); return; }
        setSaving(true); setError(null);
        try { await onMerge(keep, drop, n); onSaved(); } catch (err) { setError(failText(err)); setSaving(false); }
    };
    return (
        <form id="duplicate-sheet" onSubmit={save} noValidate className="space-y-4">
            <fieldset disabled={saving}>
                <legend className="text-sm font-semibold text-brand-text mb-2">Which one do you keep?</legend>
                <div className="grid grid-cols-2 gap-2">
                    {items.map(p => (
                        <label key={p.id} className={`block cursor-pointer rounded-lg border-2 p-3 text-sm ${keepId === p.id ? 'border-primary bg-surface-variant' : 'border-brand-border bg-surface'}`}>
                            <span className="flex items-start gap-2 font-bold text-brand-text">
                                <input type="radio" name="keep" className="mt-1 shrink-0" checked={keepId === p.id} onChange={() => setKeepId(p.id)} />
                                <span className="min-w-0 break-words">{p.name}</span>
                            </span>
                            <span className="mt-2 block text-brand-text-muted tabular-nums">Sells for {formatCurrency(Number(p.price) || 0, storeSettings)}</span>
                            <span className="block text-brand-text-muted tabular-nums">{Number(p.costPrice) > 0 ? `Costs ${formatCurrency(Number(p.costPrice), storeSettings)}` : 'No cost'}</span>
                            {isCounted(p) && <span className="block text-brand-text-muted tabular-nums">{Number(p.stock) || 0} in stock</span>}
                            <span className="block text-brand-text-muted break-all">{p.barcode ? `Barcode ${p.barcode}` : 'No barcode'}</span>
                        </label>
                    ))}
                </div>
            </fieldset>
            {keepId && counted && (
                <div>
                    <label htmlFor="fix-total" className="block text-sm font-semibold text-brand-text mb-1.5">How many are there altogether?</label>
                    <input id="fix-total" type="number" inputMode="decimal" min="0" step="any" value={raw} className={boxCls}
                        onWheel={e => e.currentTarget.blur()} onChange={e => { setRaw(e.target.value); setError(null); }} />
                    <p className="mt-1.5 text-sm text-brand-text-muted">{stocks[0]} on one and {stocks[1]} on the other.</p>
                </div>
            )}
            {keepId && <p className="text-sm text-brand-text-muted">The other one is archived. Its past sales stay in your reports.</p>}
            {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        </form>
    );
};

/**
 * Every problem in the catalogue, one after another, each with its fix on the
 * same screen. A fix is on the server before the next problem shows, so
 * stopping at any point loses nothing that was saved.
 */
const FixIssues: React.FC<{
    /** The live problems: one that is put right leaves this by itself. */
    issues: ReadonlyMap<string, ProductIssue>;
    products: Product[];
    storeSettings: StoreSettings;
    /** The problem that was tapped. */
    startAt?: string;
    /** Problems skipped before, which come last. */
    skippedBefore: ReadonlySet<string>;
    twinOf: (p: Product) => Product | undefined;
    /** `offline` when it is kept on this device to be sent later. */
    onSave: (product: Product, patch: Partial<Product>) => Promise<{ offline: boolean }>;
    onCount: (product: Product, stock: number) => Promise<unknown>;
    onMerge: MergeDuplicate;
    onAccept: (issue: ProductIssue) => void;
    onSkip: (key: string) => void;
    /** Another question is open on top; leave the keys to it. */
    covered: boolean;
    onClose: (fixed: number, offline: boolean) => void;
}> = ({ issues, products, storeSettings, startAt, skippedBefore, twinOf, onSave, onCount, onMerge, onAccept, onSkip, covered, onClose }) => {
    // Fixed at the start, so nothing jumps about as problems go away.
    const [queue, setQueue] = useState(() => fixQueue(issues, startAt, skippedBefore));
    const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
    const [fixed, setFixed] = useState(0);
    const [note, setNote] = useState('');
    const [state, setState] = useState<FormState>(IDLE);
    const [other, setOther] = useState<{ key: string; what: 'price' | 'cost' | 'crate' } | null>(null);
    const { confirm } = useConfirm();
    const asking = useRef(false);
    const offline = useRef(false);
    const save = async (p: Product, patch: Partial<Product>) => { offline.current = (await onSave(p, patch)).offline; };
    const finish = () => onClose(fixed, offline.current);

    const open = queue.filter(id => issues.has(id));
    const waiting = open.filter(id => !skipped.has(issueKey(issues.get(id)!)));
    const next = waiting.length ? issues.get(waiting[0])! : null;
    const nextProduct = next && products.find(p => p.id === next.productId);
    // A problem leaves the list a moment before its save is over. Its step stays
    // up until then, so a save that fails half way still has a screen to say so.
    const shown = useRef({ issue: next, product: nextProduct, twin: undefined as Product | undefined, left: 0 });
    if (!state.saving) shown.current = {
        issue: next, product: nextProduct, left: waiting.length,
        twin: next?.fix === 'open' && nextProduct ? twinOf(nextProduct) : undefined,
    };
    const { issue, product, twin, left: stepsLeft } = shown.current;
    const key = issue ? issueKey(issue) : 'done';

    const done = useCallback((name: string) => { setFixed(n => n + 1); setState(IDLE); setNote(offline.current ? `${name} is saved on this device until you are online.` : `${name} is saved.`); }, []);

    /** Typed but not saved is the one thing that can be lost, so it is asked about. */
    const mayLeave = async () => {
        if (state.saving || covered || asking.current) return false;
        if (!state.dirty) return true;
        asking.current = true;
        const ok = await confirm({
            title: 'Leave this one as it was?',
            message: <>What you entered for <strong>{product?.name}</strong> is not saved yet.{fixed > 0 && ' Everything you fixed before it is.'}</>,
            confirmLabel: 'Leave it', cancelLabel: 'Go back',
        });
        asking.current = false;
        return ok;
    };
    const close = async () => { if (!issue || await mayLeave()) finish(); };
    const skip = async () => {
        if (!issue || !(await mayLeave())) return;
        onSkip(key);
        setSkipped(prev => new Set(prev).add(key));
        setNote('');
    };

    // One problem, now fixed: there is nothing more to say.
    const finished = !issue && open.length === 0 && queue.length <= 1;
    const finishRef = useRef(finish);
    finishRef.current = finish;
    useEffect(() => { if (finished) finishRef.current(); }, [finished]);
    if (finished) return null;

    if (!issue || !product) {
        const left = open.length;
        return (
            <Sheet title={left ? 'That is all for now' : 'All fixed'} onClose={finish} footerRow={left > 0}
                footer={<>
                    {left > 0 && <button type="button" className="ak-btn-ghost" onClick={() => { setQueue(open); setSkipped(new Set()); setNote(''); }}>Go through {left === 1 ? 'it' : `the ${left}`} now</button>}
                    <button type="button" className="ak-btn" onClick={finish}>{left ? 'Continue later' : 'Done'}</button>
                </>}>
                <div role="status" className="py-4 text-center">
                    <svg aria-hidden className="mx-auto mb-3 w-12 h-12 text-success" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9.5 2.7 2.7L16 9.8" /></svg>
                    <p className="text-lg font-bold text-brand-text">{fixed > 0 ? `${fixed} sorted out${left ? `, ${left} left` : ''}` : `${left} still to do`}</p>
                    <p className="mt-1 text-sm text-brand-text-muted">{left ? 'The ones you skipped stay on your products page until you are ready.' : 'Nothing on your products page needs a look.'}</p>
                </div>
            </Sheet>
        );
    }

    const at = queue.length - stepsLeft + 1;
    const what = other?.key === key ? other.what : issue.fix;
    const formId = what === 'open' ? 'duplicate-sheet' : what === 'count' ? 'count-sheet' : what === 'price' ? 'price-sheet' : 'cost-sheet';
    const step = { onSaved: () => done(product.name), onState: setState };
    const last = stepsLeft === 1;
    const wrongPair = issue.id === 'loss' || issue.id === 'extra-zero';
    const plain = 'min-h-[44px] px-1 text-sm font-bold text-primary';

    return (
            <Sheet title={product.name} onClose={() => { void close(); }} footerRow
                subtitle={queue.length > 1 ? `${at} of ${queue.length}` : undefined}
                footer={<>
                    {queue.length > 1
                        ? <button type="button" className="ak-btn-ghost" disabled={state.saving} onClick={() => { void skip(); }}>Skip for now</button>
                        : <button type="button" className="ak-btn-ghost" disabled={state.saving} onClick={() => { void close(); }}>Cancel</button>}
                    <button type="submit" form={formId} className="ak-btn" disabled={state.saving || state.blocked}>
                        {state.saving ? 'Saving…' : saveLabel(state.waiting, what === 'open' ? 'Keep this one' : last ? 'Save' : 'Save and next')}
                    </button>
                </>}>
                <div className="space-y-4">
                    {queue.length > 1 && (
                        <div>
                            <div role="progressbar" aria-label="Problems gone through" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={at - 1} className="h-1.5 rounded-full bg-surface-variant overflow-hidden">
                                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${((at - 1) / queue.length) * 100}%` }} />
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <p aria-live="polite" className="min-w-0 truncate text-sm text-brand-text-muted">{note}</p>
                                <button type="button" className={`${plain} shrink-0`} onClick={() => { void close(); }}>Continue later</button>
                            </div>
                        </div>
                    )}
                    <div className="flex items-start gap-3">
                        <ProductThumb product={product} />
                        <div className="min-w-0">
                            <p className={`text-sm font-bold first-letter:uppercase ${wrongPair ? 'text-danger' : 'text-brand-text'}`}>{ISSUE_LABEL[issue.id]}</p>
                            <p className="text-sm text-brand-text-muted">{ISSUE_ADVICE[issue.id]}</p>
                        </div>
                    </div>

                    <div key={`${key}:${what}`}>
                        {what === 'price' && (
                            <PriceForm product={product} storeSettings={storeSettings} {...step} onSave={patch => save(product, patch)}
                                onCostIsCrate={() => setOther({ key, what: 'crate' })}
                                onRightAsIs={() => { onAccept(issue); done(product.name); }} />
                        )}
                        {(what === 'cost' || what === 'crate') && (
                            <CostForm product={product} storeSettings={storeSettings} {...step} costIsCrate={what === 'crate'} onSave={patch => save(product, patch)} />
                        )}
                        {what === 'count' && <CountForm {...step} onSave={n => onCount(product, n)} />}
                        {what === 'open' && twin && <DuplicateForm pair={[product, twin]} storeSettings={storeSettings} {...step} onMerge={onMerge} />}
                    </div>

                    {wrongPair && (
                        <button type="button" className={plain} disabled={state.saving} onClick={() => setOther({ key, what: what === 'price' ? 'cost' : 'price' })}>
                            {what === 'price' ? 'The cost is wrong, not the price' : 'The price is wrong, not the cost'}
                        </button>
                    )}
                    {issue.id === 'duplicate' && (
                        <button type="button" className={plain} disabled={state.saving} onClick={() => { onAccept(issue); done(product.name); }}>They are different products</button>
                    )}
                </div>
            </Sheet>
    );
};

export default FixIssues;
