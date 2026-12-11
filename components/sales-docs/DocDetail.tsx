import React, { useState } from 'react';
import { StoreSettings, BANK_ACCOUNT_FIELDS } from '../../types';
import { buildAssetUrl } from '../../services/api';
import { formatCurrency } from '../../utils/currency';
import { formatDocumentDate, toDateInputValue } from '../../utils/date';
import { waChatLink } from '../../utils/whatsapp';
import { Icon } from '../crm/CrmBits';
import { Banner, Chip, Disclosure, Sheet } from '../standalone/AppKit';
import { downloadDocumentPdf, printDocumentPdf, shareDocument } from './documentPdf';
import { downloadManualDocPdf, printManualDocPdf } from './manualDocPdf';
import { docTaxLabel, dueState, nextStep, shareMessage, STATUS_TONE } from './docModel';
import { DocStatus, isPriced, NEXT_STATUSES, SalesDocument, STATUS_LABEL } from './types';
import './salesDocs.css';

interface DocDetailProps {
    doc: SalesDocument;
    storeSettings: StoreSettings | null;
    busy: boolean;
    canDelete: boolean;
    onClose: () => void;
    onEdit: () => void;
    onStatus: (status: DocStatus) => void;
    onConvertToInvoice: () => void;
    onConvertToSale: () => void;
    /** Write the same document again as a fresh draft. */
    onDuplicate: () => void;
    onDelete: () => void;
}

/**
 * A document, and the one thing to do with it.
 *
 * The previous drawer ended in a wrap of eight buttons of equal weight — PDF,
 * Print, Send, Edit, and then every legal status change, and then Convert, and
 * then Delete — which left the operator to work out which of them was the move.
 * Here the move comes first, in words and as the only filled button; getting
 * the paper out of the building (PDF, print, share) is a quiet row; and the
 * rarer status changes sit under a disclosure, because a shop marks a quote
 * "declined" a hundred times less often than it sends one.
 */
export const DocDetail: React.FC<DocDetailProps> = ({
    doc, storeSettings, busy, canDelete,
    onClose, onEdit, onStatus, onConvertToInvoice, onConvertToSale, onDuplicate, onDelete,
}) => {
    const [sending, setSending] = useState(false);
    const [showStatus, setShowStatus] = useState(false);

    const isQuote = doc.docType === 'quotation';
    const priced = isPriced(doc.docType);
    const money = (n: number | string | undefined) =>
        formatCurrency(n, storeSettings);

    // Bank accounts the store offers on invoices; the same filter the PDF applies.
    const invoiceBanks = (storeSettings?.bankAccounts || []).filter(b => b.showOnInvoices !== false);
    const step = nextStep(doc);
    const due = dueState(doc, toDateInputValue(new Date()));

    // An invoice is issued in one tap, which records the sale; its only other
    // move is to be cancelled. Quotes keep the full status flow.
    const otherStatuses = (NEXT_STATUSES[doc.status] || []).filter(st => isQuote || st === 'cancelled');

    const share = async () => {
        setSending(true);
        try {
            const text = shareMessage(doc, storeSettings, money, formatDocumentDate);
            await shareDocument(doc, storeSettings, text, waChatLink(doc.customerPhone, text));
        } finally {
            setSending(false);
        }
    };

    /** The primary button, whatever this document's next move happens to be. */
    const runStep = async () => {
        switch (step.action) {
            case 'send':
                // Share first, then record it as sent — in that order, so a
                // document only reads "Sent" once it has actually left.
                await share();
                onStatus('sent');
                return;
            case 'accept': onStatus('accepted'); return;
            case 'convert-to-invoice': onConvertToInvoice(); return;
            case 'issue': onConvertToSale(); return;
            case 'edit': onEdit(); return;
            default:
        }
    };

    const pdf = () => { void (priced ? downloadDocumentPdf(doc, storeSettings) : downloadManualDocPdf(doc, storeSettings)); };
    const print = () => { void (priced ? printDocumentPdf(doc, storeSettings) : printManualDocPdf(doc, storeSettings)); };

    return (
        <Sheet
            variant="drawer"
            title={doc.number}
            subtitle={(
                <span className="ak-wrap" style={{ alignItems: 'center', gap: 6 }}>
                    <Chip tone={STATUS_TONE[doc.status]}>{STATUS_LABEL[doc.status]}</Chip>
                    {due && <Chip tone={due.tone}>{due.text}</Chip>}
                    <span>{doc.customerName}</span>
                </span>
            )}
            onClose={onClose}
            footer={(
                <>
                    {step.action && (
                        <button
                            type="button"
                            className={step.action === 'issue' ? 'ak-btn-pay' : 'ak-btn'}
                            disabled={busy || sending}
                            onClick={() => { void runStep(); }}
                        >
                            {step.label}
                            {step.action === 'issue' ? ` · ${money(doc.total)}` : ''}
                        </button>
                    )}
                    <div className="ak-wrap" style={{ justifyContent: 'center' }}>
                        <button type="button" className="ak-btn-ghost ak-btn-sm" onClick={pdf}>
                            <Icon name="download" size={16} /> PDF
                        </button>
                        <button type="button" className="ak-btn-ghost ak-btn-sm" onClick={print}>
                            <Icon name="print" size={16} /> Print
                        </button>
                        {priced && doc.status !== 'cancelled' && (
                            <button
                                type="button"
                                className="ak-btn-ghost ak-btn-sm"
                                disabled={sending}
                                onClick={() => { void share(); }}
                                title={doc.customerPhone ? `Send to ${doc.customerPhone}` : 'Share the PDF'}
                            >
                                <Icon name="send" size={16} /> {doc.customerPhone ? 'WhatsApp' : 'Share'}
                            </button>
                        )}
                        {doc.status === 'draft' && (
                            <button type="button" className="ak-btn-ghost ak-btn-sm" onClick={onEdit}>
                                <Icon name="edit" size={16} /> Edit
                            </button>
                        )}
                        {/* The same lines again, as a new draft — for the second
                            customer asking for the same four items, or last
                            month's job at this month's prices. Without it a shop
                            retypes every line. */}
                        <button
                            type="button"
                            className="ak-btn-ghost ak-btn-sm"
                            disabled={busy}
                            onClick={onDuplicate}
                            title="Start a new draft with these lines"
                        >
                            <Icon name="content_copy" size={16} /> Duplicate
                        </button>
                    </div>
                </>
            )}
        >
            {/* --- what happens next --- */}
            {step.says && (
                <div style={{ marginBottom: 16 }}>
                    <Banner
                        tone={step.done ? 'good' : 'info'}
                        icon={step.done ? 'check_circle' : 'arrow_circle_right'}
                    >
                        {step.says}
                        {step.action === 'issue' && (
                            <>
                                {' '}The goods come off stock and {doc.customerName} owes you{' '}
                                {money(doc.total)}.
                            </>
                        )}
                    </Banner>
                </div>
            )}

            {doc.convertedSaleId && (
                <div style={{ marginBottom: 16 }}>
                    <Banner tone="good" icon="receipt_long">
                        Recorded as a sale — it is under Receivables in your books.
                    </Banner>
                </div>
            )}

            {/* --- the letterhead, as the PDF prints it --- */}
            <div className="sd-letterhead">
                {storeSettings?.logoUrl && (
                    <img
                        className="sd-letterhead__logo"
                        src={buildAssetUrl(storeSettings.logoUrl)}
                        alt={`${storeSettings?.name || 'Company'} logo`}
                    />
                )}
                <div style={{ minWidth: 0 }}>
                    <p className="sd-letterhead__name">{storeSettings?.name || 'SalePilot'}</p>
                    {storeSettings?.address && <p className="sd-letterhead__line">{storeSettings.address}</p>}
                    {storeSettings?.phone && <p className="sd-letterhead__line">{storeSettings.phone}</p>}
                </div>
            </div>

            <div className="sd-meta">
                <div>
                    <span className="ak-label">Billed to</span>
                    <p className="sd-meta__value">
                        <strong>{doc.customerName}</strong>
                        {doc.customerPhone && <><br />{doc.customerPhone}</>}
                        {doc.customerEmail && <><br />{doc.customerEmail}</>}
                    </p>
                </div>
                <div>
                    <span className="ak-label">Dates</span>
                    <p className="sd-meta__value">
                        Issued {formatDocumentDate(doc.issueDate)}
                        {doc.validUntil && (
                            <>
                                <br />
                                {isQuote ? 'Valid until' : 'Due'} {formatDocumentDate(doc.validUntil)}
                            </>
                        )}
                        {doc.createdByName && <><br />Written by {doc.createdByName}</>}
                    </p>
                </div>
            </div>

            {/* --- the items --- */}
            {(doc.items || []).length > 0 && (
                <div className="ak-card ak-tablewrap" style={{ marginBottom: 16 }}>
                    <table className="ak-table">
                        <thead>
                            <tr>
                                <th>Description</th>
                                <th className="is-num">Qty</th>
                                {priced && <th className="is-num">Amount</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {(doc.items || []).map((item, i) => (
                                <tr key={item.id || i}>
                                    <td>
                                        {item.name}
                                        {item.sku && <span className="sd-line__sku">{item.sku}</span>}
                                    </td>
                                    <td className="is-num">{Number(item.quantity)}</td>
                                    {priced && <td className="is-num">{money(Number(item.lineTotal))}</td>}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* --- the money --- */}
            {priced && (
                <div className="ak-bill" style={{ marginBottom: 16 }}>
                    <div className="ak-bill__line">
                        <span>Subtotal</span><span>{money(doc.subtotal)}</span>
                    </div>
                    {Number(doc.discount) > 0 && (
                        <div className="ak-bill__line">
                            <span>Discount</span><span>- {money(doc.discount)}</span>
                        </div>
                    )}
                    {Number(doc.tax) > 0 && (
                        <div className="ak-bill__line">
                            <span>
                                {docTaxLabel(Number(doc.taxRate), {
                                    subtotal: Number(doc.subtotal) || 0,
                                    discount: Number(doc.discount) || 0,
                                    tax: Number(doc.tax) || 0,
                                })}
                            </span>
                            <span>{money(doc.tax)}</span>
                        </div>
                    )}
                    <div className="ak-bill__line is-total">
                        <span>Total</span><span>{money(doc.total)}</span>
                    </div>
                </div>
            )}

            {(doc.notes || doc.terms) && (
                <div className="ak-stack ak-stack--sm" style={{ marginBottom: 16 }}>
                    {doc.notes && (
                        <div>
                            <span className="ak-label">Notes</span>
                            <p className="sd-meta__value">{doc.notes}</p>
                        </div>
                    )}
                    {doc.terms && (
                        <div>
                            <span className="ak-label">Terms</span>
                            <p className="sd-meta__value">{doc.terms}</p>
                        </div>
                    )}
                </div>
            )}

            {/* --- how to pay, exactly as the invoice prints it --- */}
            {doc.docType === 'invoice' && invoiceBanks.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                    <span className="ak-label">Payment details</span>
                    <div className="sd-banks" style={{ marginTop: 8 }}>
                        {invoiceBanks.map(bank => (
                            <dl key={bank.id} className="sd-bank">
                                {BANK_ACCOUNT_FIELDS
                                    .map(f => ({ label: f.label, value: String(bank[f.key] ?? '').trim() }))
                                    .filter(r => r.value)
                                    .map(r => (
                                        <div key={r.label} className="sd-bank__row">
                                            <dt>{r.label}</dt>
                                            <dd>{r.value}</dd>
                                        </div>
                                    ))}
                            </dl>
                        ))}
                    </div>
                </div>
            )}

            {/* --- the rarer moves --- */}
            {(otherStatuses.length > 0 || (canDelete && doc.status !== 'converted')) && (
                <Disclosure
                    label="Change status"
                    open={showStatus}
                    onToggle={() => setShowStatus(v => !v)}
                >
                    <div className="ak-wrap" style={{ marginTop: 8 }}>
                        {otherStatuses.map(status => (
                            <button
                                key={status}
                                type="button"
                                className="ak-btn-ghost ak-btn-sm"
                                disabled={busy}
                                onClick={() => onStatus(status)}
                            >
                                Mark {STATUS_LABEL[status].toLowerCase()}
                            </button>
                        ))}
                        {canDelete && doc.status !== 'converted' && (
                            <button
                                type="button"
                                className="ak-btn-danger ak-btn-sm"
                                disabled={busy}
                                onClick={onDelete}
                            >
                                <Icon name="delete" size={16} /> Delete
                            </button>
                        )}
                    </div>
                </Disclosure>
            )}
        </Sheet>
    );
};

export default DocDetail;
