import React, { useMemo, useState } from 'react';
import { StoreSettings } from '../../types';
import { buildAssetUrl } from '../../services/api';
import { formatCurrency } from '../../utils/currency';
import { formatDocumentDate, toDateInputValue } from '../../utils/date';
import { Icon } from '../crm/CrmBits';
import {
    Chip, EmptyState, Figures, Picker, SearchBox, Segmented, SkeletonRows, Toolbar,
} from '../standalone/AppKit';
import { DOC_SORTS, DocSort, dueState, sortDocs, STATUS_TONE, summariseDocs } from './docModel';
import { DocType, DOC_ICON, DOC_LABEL, DOC_SINGULAR, isPriced, SalesDocument, STATUS_LABEL } from './types';
import './salesDocs.css';

/** The shelves a shop sorts its paperwork into. */
type Shelf = 'open' | 'late' | 'all' | 'draft' | 'done';

/** A status nobody is waiting on any more. */
const CLOSED = new Set(['declined', 'expired', 'converted', 'cancelled']);

/**
 * Is this document on that shelf tonight?
 *
 * A function rather than the static status→shelves map this screen used to
 * carry, because "late" cannot be read off a status: a quotation whose date
 * passed last week is still marked `sent` until somebody gets round to it, and
 * it is exactly the one the shop needs to see.
 */
const onShelf = (doc: SalesDocument, shelf: Shelf, today: string): boolean => {
    switch (shelf) {
        case 'all':
            return true;
        case 'draft':
            return doc.status === 'draft';
        case 'done':
            return CLOSED.has(doc.status);
        case 'late':
            return !CLOSED.has(doc.status)
                && !!doc.validUntil && doc.validUntil < today;
        case 'open':
        default:
            return !CLOSED.has(doc.status);
    }
};

interface DocListProps {
    docType: DocType;
    docs: SalesDocument[];
    loading: boolean;
    storeSettings: StoreSettings | null;
    /** Owners and admins manage the logo that heads every document. */
    canBrand: boolean;
    logoUrl: string;
    uploadingLogo: boolean;
    onUploadLogo: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onOpen: (id: string) => void;
    onNew: () => void;
}

/**
 * The shelf of documents of one kind.
 *
 * Three questions, in the order a shop asks them. What does this add up to —
 * the figures across the top, which are also the filters for what they count.
 * Which of these still needs me — the shelves, open first. And then: where is
 * the one for Mrs Mwale — search, and an order to put the list in.
 *
 * The figures replaced a single number at the foot of the page that totalled
 * whatever the filter happened to be showing: a figure about the filter rather
 * than about the business. "Overdue · K4,200" is a figure about the business,
 * and tapping it shows the four invoices behind it.
 */
export const DocList: React.FC<DocListProps> = ({
    docType, docs, loading, storeSettings, canBrand, logoUrl, uploadingLogo, onUploadLogo, onOpen, onNew,
}) => {
    const [shelf, setShelf] = useState<Shelf>('open');
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState<DocSort>('newest');

    const money = (n: number | string | undefined) => formatCurrency(n, storeSettings);
    const todayStr = toDateInputValue(new Date());
    const priced = isPriced(docType);

    const counts = useMemo(() => {
        const c: Record<Shelf, number> = { open: 0, late: 0, all: docs.length, draft: 0, done: 0 };
        for (const doc of docs) {
            for (const s of ['open', 'late', 'draft', 'done'] as Shelf[]) {
                if (onShelf(doc, s, todayStr)) c[s] += 1;
            }
        }
        return c;
    }, [docs, todayStr]);

    const summary = useMemo(() => summariseDocs(docs, todayStr), [docs, todayStr]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        const kept = docs.filter(doc => {
            if (!onShelf(doc, shelf, todayStr)) return false;
            if (!q) return true;
            return doc.number.toLowerCase().includes(q)
                || doc.customerName.toLowerCase().includes(q);
        });
        return sortDocs(kept, sort);
    }, [docs, shelf, search, sort, todayStr]);

    // What is on screen, added up. Kept at the foot as the answer to "and this
    // filter?", now that the figures above answer the bigger question.
    const shownTotal = useMemo(
        () => visible.reduce((sum, doc) => sum + (Number(doc.total) || 0), 0),
        [visible],
    );

    const noun = DOC_LABEL[docType].toLowerCase();
    const isQuote = docType === 'quotation';

    /**
     * The two or three numbers worth putting at the top of this kind of shelf.
     *
     * Different per type because the question is different: a quotation is
     * worth chasing, an invoice is worth issuing, and a receipt is a record of
     * something that already happened — so a receipt gets this month's takings
     * and no notion of "open" at all.
     */
    const figures = priced
        ? [
            {
                label: isQuote ? 'Live quotes' : 'Not yet issued',
                value: summary.open,
                note: money(summary.openValue),
                onClick: () => setShelf('open'),
                active: shelf === 'open',
            },
            {
                label: isQuote ? 'Past their date' : 'Overdue',
                value: summary.late,
                note: summary.late > 0 ? money(summary.lateValue) : 'Nothing late',
                tone: (summary.late > 0 ? 'bad' : 'plain') as 'bad' | 'plain',
                onClick: () => setShelf('late'),
                active: shelf === 'late',
            },
            {
                label: 'This month',
                value: money(summary.monthValue),
                note: `${summary.month} written`,
            },
        ]
        : [
            {
                label: 'This month',
                value: summary.month,
                note: docType === 'receipt' ? money(summary.monthValue) : 'written',
            },
            {
                label: 'All time',
                value: docs.length,
                onClick: () => setShelf('all'),
                active: shelf === 'all',
            },
        ];

    return (
        <div className="ak-page">
            <header className="ak-head">
                <div className="ak-head__text">
                    <h1 className="ak-head__title">{DOC_LABEL[docType]}</h1>
                    <p className="ak-head__sub">
                        {docType === 'quotation'
                            ? 'Priced offers. Nothing is sold until one is accepted and billed.'
                            : docType === 'invoice'
                                ? 'Bills for customers. Issuing one records the sale and takes the goods off stock.'
                                : docType === 'delivery_note'
                                    ? 'Proof of goods handed over — quantities and descriptions, with signature lines.'
                                    : 'Acknowledges money received. A record for the customer; it posts nothing to your books.'}
                    </p>
                </div>
                <div className="ak-head__actions">
                    {canBrand && (
                        <label className="sd-logo-pick" title="The logo at the top of every document">
                            {logoUrl
                                ? <img src={buildAssetUrl(logoUrl)} alt="" />
                                : <Icon name="add_photo_alternate" size={20} />}
                            <span>{uploadingLogo ? 'Uploading…' : logoUrl ? 'Letterhead' : 'Add your logo'}</span>
                            <input
                                type="file"
                                accept="image/*"
                                style={{ display: 'none' }}
                                disabled={uploadingLogo}
                                onChange={onUploadLogo}
                            />
                        </label>
                    )}
                    <button type="button" className="ak-btn" onClick={onNew}>
                        <Icon name="add" size={18} /> New {DOC_SINGULAR[docType]}
                    </button>
                </div>
            </header>

            {docs.length > 0 && <Figures items={figures} />}

            {docs.length > 0 && (
                <Toolbar stick>
                    <Segmented
                        ariaLabel={`Filter ${noun}`}
                        value={shelf}
                        onChange={setShelf}
                        options={[
                            { id: 'open' as Shelf, label: 'Open', count: counts.open },
                            // Only when there is something late: a chip reading
                            // "Late 0" is a worry about nothing.
                            ...(counts.late > 0
                                ? [{ id: 'late' as Shelf, label: 'Late', count: counts.late }]
                                : []),
                            { id: 'draft' as Shelf, label: 'Drafts', count: counts.draft },
                            { id: 'done' as Shelf, label: 'Closed', count: counts.done },
                            { id: 'all' as Shelf, label: 'All', count: counts.all },
                        ]}
                    />
                    <SearchBox
                        value={search}
                        onChange={setSearch}
                        placeholder="Number or customer"
                        className="ak-search--grow"
                    />
                    <Picker
                        ariaLabel={`Order the ${noun}`}
                        value={sort}
                        onChange={setSort}
                        options={DOC_SORTS}
                    />
                </Toolbar>
            )}

            {loading && docs.length === 0 ? (
                <SkeletonRows count={6} />
            ) : docs.length === 0 ? (
                <EmptyState
                    icon={DOC_ICON[docType]}
                    title={`No ${noun} yet`}
                    body={docType === 'quotation'
                        ? 'Write one to send a customer a priced offer. When they accept it, one tap turns it into an invoice.'
                        : docType === 'invoice'
                            ? 'Write one to bill a customer. Issuing it records the sale, takes the goods off stock and puts the amount on their account.'
                            : `Write one when you need the paperwork.`}
                    action={(
                        <button type="button" className="ak-btn" onClick={onNew}>
                            <Icon name="add" size={18} /> New {DOC_SINGULAR[docType]}
                        </button>
                    )}
                />
            ) : visible.length === 0 ? (
                <EmptyState
                    icon={search.trim() ? 'search_off' : 'filter_alt_off'}
                    title={search.trim() ? 'Nothing matches' : 'Nothing on this shelf'}
                    body={search.trim()
                        ? `No ${noun} match “${search.trim()}”.`
                        : `Every one of your ${noun} is somewhere else. Try All.`}
                    action={(
                        <button
                            type="button"
                            className="ak-btn-ghost"
                            onClick={() => { setSearch(''); setShelf('all'); }}
                        >
                            Show all {noun}
                        </button>
                    )}
                />
            ) : (
                <>
                    <div className="ak-card" style={{ overflow: 'hidden' }}>
                        <div className="ak-rows">
                            {visible.map(doc => {
                                const due = dueState(doc, todayStr);
                                return (
                                    <button
                                        key={doc.id}
                                        type="button"
                                        className="ak-row"
                                        onClick={() => onOpen(doc.id)}
                                    >
                                        <div className="ak-row__main">
                                            <div className="ak-row__name">{doc.customerName}</div>
                                            <div className="ak-row__meta">
                                                {doc.number} · {formatDocumentDate(doc.issueDate)}
                                                {doc.createdByName ? ` · ${doc.createdByName}` : ''}
                                            </div>
                                        </div>
                                        {due && <Chip tone={due.tone}>{due.text}</Chip>}
                                        <Chip tone={STATUS_TONE[doc.status]}>{STATUS_LABEL[doc.status]}</Chip>
                                        <span className="ak-row__amount">{money(doc.total)}</span>
                                        <Icon name="chevron_right" size={18} className="ak-row__chev" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <p className="ak-note" style={{ marginTop: 10, textAlign: 'right' }}>
                        {visible.length} {visible.length === 1 ? DOC_SINGULAR[docType] : noun}
                        {' · '}
                        <strong className="ak-nums">{money(shownTotal)}</strong>
                    </p>
                </>
            )}
        </div>
    );
};

export default DocList;
