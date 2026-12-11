/**
 * Quotes & invoices — the decisions, kept out of the screens.
 *
 * The one worth stating is `nextStep`. A document's life is draft → sent →
 * accepted → invoice → issued, and the old screen offered every legal move at
 * once as eight identically-weighted buttons, which left the operator to work
 * out from a status word which of them was the move. So the flow is written
 * down here, once: each status has exactly one thing a shop normally does next,
 * and the screen renders that as the primary button and everything else quietly.
 */
import type { StoreSettings } from '../../types';
import type { ChipTone } from '../standalone/AppKit';
import { DocStatus, DocType, SalesDocument } from './types';

/** Status chips, on the app kit's five tones rather than ad-hoc colours. */
export const STATUS_TONE: Record<DocStatus, ChipTone> = {
    draft: 'neutral',
    sent: 'info',
    accepted: 'good',
    converted: 'good',
    declined: 'bad',
    cancelled: 'neutral',
    expired: 'warn',
};

/**
 * How the tax line reads on a document.
 *
 * The rate is only stated when every priced line carried it. Once products can
 * be zero-rated or exempt, "Tax (16%)" on a mixed invoice is a false claim on a
 * document the customer may hand to their own accountant.
 */
export const docTaxLabel = (
    taxRate: number,
    totals: { subtotal: number; discount: number; tax: number },
): string => {
    const atStandardRate = Math.round((totals.subtotal - totals.discount) * taxRate) / 100;
    return Math.abs(atStandardRate - totals.tax) < 0.02 && taxRate > 0
        ? `Tax (${taxRate}%)`
        : 'Tax';
};

/** What a quotation's "valid until" / an invoice's "due" date means today. */
export const dueState = (
    doc: Pick<SalesDocument, 'docType' | 'status' | 'validUntil'>,
    today: string,
): { tone: ChipTone; text: string } | null => {
    if (!doc.validUntil) return null;
    if (doc.status === 'converted' || doc.status === 'cancelled' || doc.status === 'declined') return null;
    const isQuote = doc.docType === 'quotation';
    if (doc.validUntil < today) {
        return { tone: 'warn', text: isQuote ? 'Expired' : 'Overdue' };
    }
    return null;
};

export type NextAction = 'send' | 'accept' | 'convert-to-invoice' | 'issue' | 'edit' | null;

export interface NextStep {
    /** One sentence: what this document is waiting for. */
    says: string;
    /** The single action the primary button performs, if there is one. */
    action: NextAction;
    label: string;
    /** `true` once the document is finished and nothing is expected of anybody. */
    done?: boolean;
}

/**
 * The one move a shop normally makes next on this document.
 *
 * Deliberately one, not a menu. Every other legal transition is still offered —
 * quietly, under "Change status" — but the common path is a single obvious
 * button, which is the difference between a shop that sends its quotes and one
 * that leaves them in draft.
 */
export const nextStep = (doc: SalesDocument): NextStep => {
    const isQuote = doc.docType === 'quotation';

    if (doc.status === 'cancelled') {
        return { says: 'Cancelled. Nothing further happens to it.', action: null, label: '', done: true };
    }
    if (doc.status === 'converted') {
        return {
            says: isQuote
                ? 'Accepted and turned into an invoice.'
                : 'Issued. It is on the customer\'s account and in your books.',
            action: null,
            label: '',
            done: true,
        };
    }

    if (isQuote) {
        switch (doc.status) {
            case 'draft':
                return { says: 'Not sent yet.', action: 'send', label: 'Send to customer' };
            case 'sent':
                return { says: 'Sent. Waiting on the customer.', action: 'accept', label: 'They accepted' };
            case 'accepted':
                return { says: 'Accepted — bill it.', action: 'convert-to-invoice', label: 'Make an invoice' };
            case 'declined':
                return { says: 'Declined. You can revise it and send again.', action: 'send', label: 'Send again' };
            case 'expired':
                return { says: 'Past its date. Send it again to revive it.', action: 'send', label: 'Send again' };
            default:
                return { says: '', action: null, label: '' };
        }
    }

    // An invoice has one move: issue it. That is what records the sale, takes
    // the goods off stock and puts the money on the customer's account.
    switch (doc.status) {
        case 'draft':
            return { says: 'A draft. Issuing it records the sale.', action: 'issue', label: 'Issue invoice' };
        case 'sent':
            return { says: 'Sent, but not yet on the books.', action: 'issue', label: 'Issue invoice' };
        case 'expired':
            return { says: 'Past its due date and not yet issued.', action: 'issue', label: 'Issue invoice' };
        default:
            // An invoice can reach 'accepted' or 'declined' through the status
            // matrix even though the screen does not offer those moves. It is
            // still an unissued bill, so it still has one thing to do — and the
            // banner still has to read as a sentence.
            return { says: 'Not yet on the books.', action: 'issue', label: 'Issue invoice' };
    }
};

/** A delivery note and a receipt record something that already happened. */
export const isRecordOnly = (t: DocType) => t === 'delivery_note' || t === 'receipt';

/**
 * The message that goes out with a document on WhatsApp.
 *
 * Built here so the drawer and any other sender word it the same way, and so
 * the bank details offered are the same ones the PDF prints.
 */
export const shareMessage = (
    doc: SalesDocument,
    settings: StoreSettings | null,
    money: (n: number | string) => string,
    formatDate: (d: string) => string,
): string => {
    const isQuote = doc.docType === 'quotation';
    const label = isQuote ? 'quotation' : doc.docType === 'invoice' ? 'invoice' : 'document';
    const bank = (settings?.bankAccounts || [])
        .filter(b => b.showOnInvoices !== false)
        .slice(0, 1)
        .map(b => [b.bankName, b.accountName, b.accountNumber].filter(Boolean).join(' · '));
    return [
        `Hello ${doc.customerName},`,
        `Here is your ${label} ${doc.number} from ${settings?.name || 'us'} for ${money(doc.total)}.`,
        doc.validUntil
            ? (isQuote ? `Valid until ${formatDate(doc.validUntil)}.` : `Please pay by ${formatDate(doc.validUntil)}.`)
            : '',
        ...(doc.docType === 'invoice' ? bank : []),
        'Thank you.',
    ].filter(Boolean).join(String.fromCharCode(10));
};

/** Quick choices for a quotation's validity / an invoice's due date. */
export const DUE_PRESETS: { days: number | null; label: string }[] = [
    { days: 7, label: '7 days' },
    { days: 14, label: '14 days' },
    { days: 30, label: '30 days' },
    { days: null, label: 'No date' },
];

/** A calendar day shifted by whole days, on 'YYYY-MM-DD' strings. */
export const addDays = (date: string, days: number): string => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const t = Date.parse(`${date}T00:00:00Z`) + days * 86400000;
    return new Date(t).toISOString().slice(0, 10);
};

/** Whole days between two calendar days, or null if either is unusable. */
export const daysBetween = (from: string, to: string): number | null => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return null;
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
};

/* ------------------------------------------------------ what a shelf adds up to */

export interface DocSummary {
    /** Still worth chasing: a draft, something sent, something accepted. */
    open: number;
    openValue: number;
    /** Live, and past its date — an expired quotation or an overdue invoice. */
    late: number;
    lateValue: number;
    /** Finished, one way or another. */
    done: number;
    /** Issued in the current calendar month, and what they came to. */
    month: number;
    monthValue: number;
}

/** A status nobody is waiting on any more. */
const CLOSED: DocStatus[] = ['converted', 'cancelled', 'declined'];

/**
 * The figures that go across the top of a shelf.
 *
 * The screen used to show one number — the total of whatever happened to be on
 * screen — which is a figure about the filter rather than about the business.
 * What a shop actually wants from a pile of quotations is how much of it is
 * still live, and from a pile of invoices how much is late. Both are here, and
 * both are the filter for the documents behind them.
 *
 * Deliberately no "paid" or "outstanding": this app issues invoices, and the
 * money against them lives in the sale it creates. A figure here claiming to
 * know what is still owed would be a second, wronger answer to a question
 * Receivables already answers.
 */
export const summariseDocs = (docs: SalesDocument[], today: string): DocSummary => {
    const month = today.slice(0, 7);
    const sum: DocSummary = {
        open: 0, openValue: 0, late: 0, lateValue: 0, done: 0, month: 0, monthValue: 0,
    };

    for (const doc of docs) {
        const total = Number(doc.total) || 0;
        const closed = CLOSED.includes(doc.status);

        if (closed) {
            sum.done += 1;
        } else {
            sum.open += 1;
            sum.openValue += total;
            // 'expired' is the status a shop sets by hand; the date is the
            // truth whether or not anybody got round to it.
            if (doc.status === 'expired' || (doc.validUntil && doc.validUntil < today)) {
                sum.late += 1;
                sum.lateValue += total;
            }
        }

        if ((doc.issueDate || '').slice(0, 7) === month) {
            sum.month += 1;
            sum.monthValue += total;
        }
    }

    return sum;
};

/* --------------------------------------------------------------- sorting */

export type DocSort = 'newest' | 'oldest' | 'largest' | 'customer';

export const DOC_SORTS: { id: DocSort; label: string }[] = [
    { id: 'newest', label: 'Newest first' },
    { id: 'oldest', label: 'Oldest first' },
    { id: 'largest', label: 'Largest first' },
    { id: 'customer', label: 'By customer' },
];

/**
 * Put a shelf in order. A copy, never in place — the caller's array is the
 * fetched list and sorting it would reorder what the app holds.
 *
 * Every comparison falls back to the document number, so the order is total:
 * two quotations written the same day must not swap places between renders.
 */
export const sortDocs = (docs: SalesDocument[], by: DocSort): SalesDocument[] => {
    const byNumber = (a: SalesDocument, b: SalesDocument) =>
        a.number.localeCompare(b.number, undefined, { numeric: true });

    return [...docs].sort((a, b) => {
        switch (by) {
            case 'oldest':
                return (a.issueDate || '').localeCompare(b.issueDate || '') || byNumber(a, b);
            case 'largest':
                return (Number(b.total) || 0) - (Number(a.total) || 0) || byNumber(a, b);
            case 'customer':
                return a.customerName.localeCompare(b.customerName, undefined, { sensitivity: 'base' })
                    || byNumber(a, b);
            case 'newest':
            default:
                return (b.issueDate || '').localeCompare(a.issueDate || '') || byNumber(b, a);
        }
    });
};

/* ------------------------------------------------------------- duplicating */

/**
 * The same document again, as a fresh draft.
 *
 * A shop quotes the same four items to a different customer, or re-quotes last
 * month's job at this month's prices, and until now that meant retyping the
 * lines. The id and the number are dropped so the editor treats it as new and
 * the server mints the next number; the status and dates are reset so nothing
 * carries over a claim about something that already happened.
 *
 * The line ids go too: they belong to the document being copied, and sending
 * them back would have the server either reject them or, worse, move them.
 */
export const asDuplicate = (doc: SalesDocument, today: string): SalesDocument => ({
    ...doc,
    id: undefined as unknown as string,
    number: '',
    status: 'draft',
    issueDate: today,
    validUntil: doc.validUntil ? addDays(today, daysBetween(doc.issueDate, doc.validUntil) ?? 14) : null,
    convertedSaleId: null,
    sourceDocumentId: null,
    createdByName: null,
    createdAt: undefined,
    items: (doc.items || []).map(({ id, lineTotal, ...rest }) => ({ ...rest })),
});
