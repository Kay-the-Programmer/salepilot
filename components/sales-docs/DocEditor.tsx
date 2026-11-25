import React, { useMemo, useState } from 'react';
import { Customer, Product, StoreSettings } from '../../types';
import { api } from '../../services/api';
import { computeTax, toTaxClass } from '../../utils/tax';
import { formatCurrency, formatMoney } from '../../utils/currency';
import { toDateInputValue } from '../../utils/date';
import { Icon } from '../crm/CrmBits';
import { Disclosure, Field, Sheet } from '../standalone/AppKit';
import { CustomerPicker, ProductPicker } from './DocPickers';
import { addDays, DUE_PRESETS, daysBetween, docTaxLabel } from './docModel';
import { amountInWords, currencyUnits } from './amountInWords';
import {
    DocType, DOC_SINGULAR, hasLineItems, isPriced, SalesDocument, SalesDocumentItem,
} from './types';
import './salesDocs.css';

interface DocEditorProps {
    initial: SalesDocument;
    docType: DocType;
    customers: Customer[];
    products: Product[];
    storeSettings: StoreSettings | null;
    onCancel: () => void;
    onSaved: (doc: SalesDocument) => void;
    onError: (message: string) => void;
}

const today = () => toDateInputValue(new Date());
const emptyItem = (): SalesDocumentItem => ({ name: '', quantity: 1, unitPrice: 0 });

/**
 * Write a document.
 *
 * The old form asked for everything at once: a customer dropdown AND a name AND
 * a phone AND an email, two dates, then per line a product dropdown, a
 * description, a quantity and a price each under its own label, then a discount,
 * notes and terms. Twelve fields before a single item.
 *
 * This one asks for two things — who it is for, and what is on it — and keeps
 * the rest either defaulted or folded away. The defaults are the ones a shop
 * would have typed: today's date, validity as a tap ("14 days"), a line's price
 * from the catalogue, quantity 1. Everything else lives under "More details",
 * where it is still one tap away for the shop that uses it.
 */
export const DocEditor: React.FC<DocEditorProps> = ({
    initial, docType, customers, products, storeSettings, onCancel, onSaved, onError,
}) => {
    const isEdit = !!initial.id;
    const isReceipt = docType === 'receipt';
    const isDeliveryNote = docType === 'delivery_note';
    const priced = isPriced(docType);

    const [customerId, setCustomerId] = useState(initial.customerId || '');
    const [customerName, setCustomerName] = useState(initial.customerName || '');
    const [customerPhone, setCustomerPhone] = useState(initial.customerPhone || '');
    const [customerEmail, setCustomerEmail] = useState(initial.customerEmail || '');
    const [issueDate, setIssueDate] = useState(initial.issueDate || today());
    const [validUntil, setValidUntil] = useState(initial.validUntil || '');
    const [discount, setDiscount] = useState(String(initial.discount ?? 0));
    const [notes, setNotes] = useState(initial.notes || '');
    const [terms, setTerms] = useState(initial.terms || '');
    const [items, setItems] = useState<SalesDocumentItem[]>(
        initial.items?.length ? initial.items.map(i => ({ ...i })) : [],
    );
    const [saving, setSaving] = useState(false);
    const [showMore, setShowMore] = useState(false);

    // Receipt-only: the single figure acknowledged, and how it arrived.
    const [amount, setAmount] = useState(String(initial.total ?? ''));
    const [paymentMethod, setPaymentMethod] = useState<string>(initial.paymentMethod || 'cash');
    const [paymentReference, setPaymentReference] = useState(initial.paymentReference || '');
    // Delivery-note-only: the two people who sign the page.
    const [deliveredBy, setDeliveredBy] = useState(initial.deliveredBy || '');
    const [receivedBy, setReceivedBy] = useState(initial.receivedBy || '');

    const money = (n: number | string | undefined) =>
        (storeSettings?.currency ? formatCurrency(n, storeSettings) : formatMoney(n));

    // How a receipt can be paid comes from Settings → POS & checkout, so the
    // boxes ticked on the printed receipt are the store's own methods.
    const paymentOptions = useMemo(() => {
        const configured = (storeSettings?.paymentMethods || []).map(pm => pm.name).filter(Boolean);
        return configured.length ? configured : ['Cash', 'Cheque'];
    }, [storeSettings]);

    const taxRate = Number(initial.taxRate ?? storeSettings?.taxRate ?? 0);

    // Mirrors the server's arithmetic so the operator sees the same figures the
    // backend will compute — the server's numbers are still authoritative.
    // Taxed line by line: a document mixing zero-rated staples with
    // standard-rated goods is charged per class, not at one rate on the whole.
    const totals = useMemo(() => {
        const result = computeTax(
            items.map(i => {
                // A free-text charge with no catalogue product behind it is
                // standard rated, same as the server treats it.
                const product = i.productId ? products.find(p => p.id === i.productId) : undefined;
                return {
                    price: Number(i.unitPrice) || 0,
                    quantity: Number(i.quantity) || 0,
                    taxClass: toTaxClass(product?.taxClass),
                };
            }),
            Number(discount) || 0,
            {
                standardRatePct: taxRate,
                pricesIncludeTax: storeSettings?.pricesIncludeTax === true,
            },
        );
        return {
            subtotal: result.subtotal,
            discount: result.discount,
            tax: result.tax,
            total: result.total,
        };
    }, [items, discount, taxRate, products, storeSettings?.pricesIncludeTax]);

    const setItem = (index: number, patch: Partial<SalesDocumentItem>) =>
        setItems(prev => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));

    /**
     * Add a catalogue product as a line.
     *
     * Picking the same product twice raises the quantity instead of making a
     * second identical line — which is what a shop means by picking it again,
     * and what keeps a ten-of-something quotation one line long.
     */
    const addProduct = (product: Product) => {
        setItems(prev => {
            const at = prev.findIndex(i => i.productId === product.id);
            if (at >= 0) {
                return prev.map((item, i) =>
                    i === at ? { ...item, quantity: (Number(item.quantity) || 0) + 1 } : item);
            }
            return [...prev, {
                productId: product.id,
                name: product.name,
                sku: product.sku,
                quantity: 1,
                unitPrice: product.price,
            }];
        });
    };

    const chosen = useMemo(
        () => new Set(items.map(i => i.productId).filter(Boolean) as string[]),
        [items],
    );

    const lineTotal = (item: SalesDocumentItem) =>
        (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);

    /** How many days the validity preset currently matches, if any. */
    const dueDays = validUntil ? daysBetween(issueDate, validUntil) : null;

    const valid = customerName.trim() !== '' && (
        isReceipt
            // A receipt needs one positive figure and nothing else.
            ? Number(amount) > 0
            : items.length > 0 && items.every(i =>
                i.name.trim() !== ''
                && Number(i.quantity) > 0
                // A delivery note carries no prices, so a blank one is fine.
                && (isDeliveryNote || Number(i.unitPrice) >= 0))
    );

    const save = async () => {
        if (!valid || saving) return;
        setSaving(true);
        try {
            const body = {
                docType,
                customerId: customerId || undefined,
                customerName: customerName.trim(),
                customerPhone: customerPhone || undefined,
                customerEmail: customerEmail || undefined,
                issueDate,
                validUntil: validUntil || undefined,
                discount: Number(discount) || 0,
                notes: notes || undefined,
                terms: terms || undefined,
                items: isReceipt ? [] : items.map(i => ({
                    productId: i.productId || undefined,
                    name: i.name.trim(),
                    sku: i.sku || undefined,
                    quantity: Number(i.quantity),
                    unitPrice: Number(i.unitPrice) || 0,
                })),
                ...(isReceipt ? {
                    amount: Number(amount),
                    paymentMethod,
                    paymentReference: paymentMethod.toLowerCase() === 'cash' ? undefined : (paymentReference || undefined),
                } : {}),
                ...(isDeliveryNote ? {
                    deliveredBy: deliveredBy || undefined,
                    receivedBy: receivedBy || undefined,
                } : {}),
            };
            const saved = isEdit
                ? await api.put<SalesDocument>(`/sales-documents/${initial.id}`, body)
                : await api.post<SalesDocument>('/sales-documents', body);
            onSaved(saved);
        } catch (e: any) {
            onError(e?.message || 'Could not save the document.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Sheet
            variant="sheet"
            wide
            title={isEdit ? `Edit ${initial.number}` : `New ${DOC_SINGULAR[docType]}`}
            subtitle={isEdit
                ? 'Changes stay in the draft until you issue or send it.'
                : 'Saved as a draft — nothing is sold and no stock moves yet.'}
            onClose={onCancel}
            footerRow
            footer={(
                <>
                    <button type="button" className="ak-btn-ghost" onClick={onCancel} disabled={saving}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="ak-btn"
                        style={{ flex: 2 }}
                        disabled={!valid || saving}
                        onClick={save}
                    >
                        {saving ? 'Saving…' : isEdit ? 'Save changes' : `Save ${DOC_SINGULAR[docType]}`}
                    </button>
                </>
            )}
        >
            {/* --- who it is for --- */}
            <Field label="Customer" wide htmlFor="doc-customer">
                <CustomerPicker
                    inputId="doc-customer"
                    customers={customers}
                    value={customerName}
                    customerId={customerId}
                    onChange={patch => {
                        setCustomerId(patch.customerId);
                        setCustomerName(patch.name);
                        if (patch.phone !== undefined) setCustomerPhone(patch.phone);
                        if (patch.email !== undefined) setCustomerEmail(patch.email);
                    }}
                />
            </Field>

            {/* --- a receipt is one figure --- */}
            {isReceipt && (
                <div className="ak-form" style={{ marginTop: 14 }}>
                    <Field
                        label="Amount received"
                        htmlFor="doc-amount"
                        hint={Number(amount) > 0
                            ? amountInWords(
                                Number(amount),
                                currencyUnits(storeSettings?.currency?.code).major,
                                currencyUnits(storeSettings?.currency?.code).minor,
                            )
                            : undefined}
                    >
                        <input
                            id="doc-amount"
                            className="ak-input ak-input--num"
                            inputMode="decimal"
                            value={amount}
                            placeholder="0.00"
                            onChange={e => setAmount(e.target.value)}
                        />
                    </Field>
                    <Field label="Paid by" htmlFor="doc-method">
                        <select
                            id="doc-method"
                            className="ak-input"
                            value={paymentMethod}
                            onChange={e => setPaymentMethod(e.target.value)}
                        >
                            {/* A saved receipt may name a method the store has since
                                removed — keep it listed so editing doesn't silently
                                change how it was paid. */}
                            {(paymentOptions.some(o => o.toLowerCase() === paymentMethod.toLowerCase())
                                ? paymentOptions
                                : [paymentMethod, ...paymentOptions]).map(name => (
                                    <option key={name} value={name}>{name}</option>
                                ))}
                        </select>
                    </Field>
                    {/* Cash needs no reference; everything else has one — a cheque
                        number, a mobile-money transaction id. */}
                    {paymentMethod.toLowerCase() !== 'cash' && (
                        <Field label="Reference no." htmlFor="doc-ref">
                            <input
                                id="doc-ref"
                                className="ak-input"
                                value={paymentReference}
                                placeholder="Cheque no. / transaction id"
                                onChange={e => setPaymentReference(e.target.value)}
                            />
                        </Field>
                    )}
                    <Field label="Being payment for" wide htmlFor="doc-notes-r">
                        <input
                            id="doc-notes-r"
                            className="ak-input"
                            value={notes}
                            placeholder="e.g. Part payment for INV-0004"
                            onChange={e => setNotes(e.target.value)}
                        />
                    </Field>
                </div>
            )}

            {/* --- what is on it --- */}
            {hasLineItems(docType) && (
                <div style={{ marginTop: 18 }}>
                    <div className="ak-head" style={{ marginBottom: 8, alignItems: 'center' }}>
                        <span className="ak-label">{isDeliveryNote ? 'Goods delivered' : 'Items'}</span>
                        {items.length > 0 && (
                            <span className="ak-note">
                                {items.length} line{items.length === 1 ? '' : 's'}
                            </span>
                        )}
                    </div>

                    <ProductPicker
                        products={products}
                        storeSettings={storeSettings}
                        onPick={addProduct}
                        chosen={chosen}
                        priced={priced}
                    />

                    {items.length > 0 && (
                        <div className={`sd-lines${priced ? '' : ' is-unpriced'}`}>
                            <div className="sd-line sd-line--head">
                                <span>Description</span>
                                <span>Qty</span>
                                {priced && <span>Unit price</span>}
                                {priced && <span>Amount</span>}
                                <span aria-hidden="true" />
                            </div>

                            {items.map((item, i) => (
                                <div className="sd-line" key={item.id || `line-${i}`}>
                                    <div className="sd-line__desc">
                                        <input
                                            className="ak-input"
                                            value={item.name}
                                            aria-label={`Description, line ${i + 1}`}
                                            placeholder="What it is"
                                            onChange={e => setItem(i, { name: e.target.value })}
                                        />
                                        {item.sku && <span className="sd-line__sku">{item.sku}</span>}
                                    </div>

                                    <div className="sd-line__qty">
                                        {/* The captions show only on a phone, where the
                                            heading row cannot fit. */}
                                        <span className="sd-line__cap">Qty</span>
                                        <input
                                            className="ak-input ak-input--num"
                                            inputMode="decimal"
                                            aria-label={`Quantity, line ${i + 1}`}
                                            value={item.quantity}
                                            onChange={e => setItem(i, { quantity: e.target.value as any })}
                                        />
                                    </div>

                                    {priced && (
                                        <div className="sd-line__price">
                                            <span className="sd-line__cap">Unit price</span>
                                            <input
                                                className="ak-input ak-input--num"
                                                inputMode="decimal"
                                                aria-label={`Unit price, line ${i + 1}`}
                                                value={item.unitPrice}
                                                onChange={e => setItem(i, { unitPrice: e.target.value as any })}
                                            />
                                        </div>
                                    )}

                                    {priced && <span className="sd-line__total">{money(lineTotal(item))}</span>}

                                    <div className="sd-line__drop">
                                        <button
                                            type="button"
                                            className="ak-iconbtn"
                                            style={{ width: 36, height: 36, color: 'var(--c-error)' }}
                                            aria-label={`Remove line ${i + 1}`}
                                            onClick={() => setItems(prev => prev.filter((_, idx) => idx !== i))}
                                        >
                                            <Icon name="close" size={18} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <button
                        type="button"
                        className="sd-addline"
                        onClick={() => setItems(prev => [...prev, emptyItem()])}
                    >
                        <Icon name="add" size={18} />
                        {items.length === 0 ? 'Add a line by hand' : 'Add another line'}
                    </button>
                </div>
            )}

            {/* --- the money --- */}
            {priced && items.length > 0 && (
                <div className="ak-form" style={{ marginTop: 16 }}>
                    <Field label="Discount" htmlFor="doc-discount" hint="Off the whole document">
                        <input
                            id="doc-discount"
                            className="ak-input ak-input--num"
                            inputMode="decimal"
                            value={discount}
                            onChange={e => setDiscount(e.target.value)}
                        />
                    </Field>
                    <div className="ak-bill">
                        <div className="ak-bill__line">
                            <span>Subtotal</span><span>{money(totals.subtotal)}</span>
                        </div>
                        {totals.discount > 0 && (
                            <div className="ak-bill__line">
                                <span>Discount</span><span>- {money(totals.discount)}</span>
                            </div>
                        )}
                        {totals.tax > 0 && (
                            <div className="ak-bill__line">
                                <span>{docTaxLabel(taxRate, totals)}</span><span>{money(totals.tax)}</span>
                            </div>
                        )}
                        <div className="ak-bill__line is-total">
                            <span>Total</span><span>{money(totals.total)}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* --- when it runs out: a tap, not a date picker --- */}
            {priced && (
                <div style={{ marginTop: 16 }}>
                    <span className="ak-label">
                        {docType === 'quotation' ? 'Valid for' : 'Payment due in'}
                    </span>
                    <div className="ak-segmented" style={{ marginTop: 6 }}>
                        {DUE_PRESETS.map(p => (
                            <button
                                key={p.label}
                                type="button"
                                className={`ak-seg${(p.days === null ? !validUntil : dueDays === p.days) ? ' is-on' : ''}`}
                                onClick={() => setValidUntil(p.days === null ? '' : addDays(issueDate, p.days))}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                    {validUntil && (
                        <p className="ak-note" style={{ marginTop: 6 }}>
                            {docType === 'quotation' ? 'Expires' : 'Due'} {validUntil}
                        </p>
                    )}
                </div>
            )}

            {/* --- delivery notes are signed for on both sides --- */}
            {isDeliveryNote && (
                <div className="ak-form" style={{ marginTop: 16 }}>
                    <Field label="Delivered by" htmlFor="doc-delivered-by">
                        <input
                            id="doc-delivered-by"
                            className="ak-input"
                            value={deliveredBy}
                            placeholder="Left blank prints a signature line"
                            onChange={e => setDeliveredBy(e.target.value)}
                        />
                    </Field>
                    <Field label="Received by" htmlFor="doc-received-by">
                        <input
                            id="doc-received-by"
                            className="ak-input"
                            value={receivedBy}
                            placeholder="Usually signed on delivery"
                            onChange={e => setReceivedBy(e.target.value)}
                        />
                    </Field>
                </div>
            )}

            {/* --- the fields most shops never touch --- */}
            <div style={{ marginTop: 14 }}>
                <Disclosure
                    label={showMore ? 'Fewer details' : 'More details'}
                    open={showMore}
                    onToggle={() => setShowMore(v => !v)}
                >
                    <div className="ak-form" style={{ marginTop: 10 }}>
                        <Field label="Phone" htmlFor="doc-phone" hint="Used to send it on WhatsApp">
                            <input
                                id="doc-phone"
                                className="ak-input"
                                type="tel"
                                value={customerPhone}
                                onChange={e => setCustomerPhone(e.target.value)}
                            />
                        </Field>
                        <Field label="Email" htmlFor="doc-email">
                            <input
                                id="doc-email"
                                className="ak-input"
                                type="email"
                                value={customerEmail}
                                onChange={e => setCustomerEmail(e.target.value)}
                            />
                        </Field>
                        <Field label="Issue date" htmlFor="doc-issued">
                            <input
                                id="doc-issued"
                                className="ak-input"
                                type="date"
                                value={issueDate}
                                onChange={e => setIssueDate(e.target.value)}
                            />
                        </Field>
                        {priced && (
                            <Field
                                label={docType === 'quotation' ? 'Valid until' : 'Due date'}
                                htmlFor="doc-valid"
                            >
                                <input
                                    id="doc-valid"
                                    className="ak-input"
                                    type="date"
                                    value={validUntil}
                                    onChange={e => setValidUntil(e.target.value)}
                                />
                            </Field>
                        )}
                        {!isReceipt && (
                            <Field label="Notes" wide htmlFor="doc-notes">
                                <textarea
                                    id="doc-notes"
                                    className="ak-input"
                                    rows={2}
                                    value={notes}
                                    placeholder="Shown on the document"
                                    onChange={e => setNotes(e.target.value)}
                                />
                            </Field>
                        )}
                        {priced && (
                            <Field label="Terms" wide htmlFor="doc-terms">
                                <textarea
                                    id="doc-terms"
                                    className="ak-input"
                                    rows={2}
                                    value={terms}
                                    placeholder="e.g. Payment within 14 days"
                                    onChange={e => setTerms(e.target.value)}
                                />
                            </Field>
                        )}
                    </div>
                </Disclosure>
            </div>
        </Sheet>
    );
};

export default DocEditor;
