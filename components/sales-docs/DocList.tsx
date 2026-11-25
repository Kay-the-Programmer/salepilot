import React, { useMemo, useState } from 'react';
import { StoreSettings } from '../../types';
import { buildAssetUrl } from '../../services/api';
import { formatCurrency, formatMoney } from '../../utils/currency';
import { formatDocumentDate, toDateInputValue } from '../../utils/date';
import { Icon } from '../crm/CrmBits';
import LoadingSpinner from '../LoadingSpinner';
import { Chip, EmptyState, SearchBox, Segmented } from '../standalone/AppKit';
import { dueState, STATUS_TONE } from './docModel';
import { DocType, DOC_ICON, DOC_LABEL, DOC_SINGULAR, SalesDocument, STATUS_LABEL } from './types';
import './salesDocs.css';

/** The shelves a shop sorts its paperwork into. */
type Shelf = 'open' | 'all' | 'draft' | 'done';

const SHELF_OF: Record<string, Shelf[]> = {
    draft: ['open', 'draft'],
    sent: ['open'],
    accepted: ['open'],
    declined: ['done'],
    expired: ['done'],
    converted: ['done'],
    cancelled: ['done'],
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
 * Sorted into what is still live and what is finished, because that is the only
 * question a shop asks of a pile of quotations — which of these is still worth
 * chasing. The old screen listed everything in one run with a search box, so a
 * quote accepted in March sat between two cancelled ones and nothing told you
 * which three still needed sending.
 */
export const DocList: React.FC<DocListProps> = ({
    docType, docs, loading, storeSettings, canBrand, logoUrl, uploadingLogo, onUploadLogo, onOpen, onNew,
}) => {
    const [shelf, setShelf] = useState<Shelf>('open');
    const [search, setSearch] = useState('');

    const money = (n: number | string | undefined) =>
        (storeSettings?.currency ? formatCurrency(n, storeSettings) : formatMoney(n));
    const todayStr = toDateInputValue(new Date());

    const counts = useMemo(() => {
        const c: Record<Shelf, number> = { open: 0, all: docs.length, draft: 0, done: 0 };
        for (const d of docs) for (const s of SHELF_OF[d.status] || []) c[s] += 1;
        return c;
    }, [docs]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return docs.filter(d => {
            if (shelf !== 'all' && !(SHELF_OF[d.status] || []).includes(shelf)) return false;
            if (!q) return true;
            return d.number.toLowerCase().includes(q)
                || d.customerName.toLowerCase().includes(q);
        });
    }, [docs, shelf, search]);

    // What is on screen, added up — the figure an owner wants from a shelf of
    // invoices, and one the old screen never showed.
    const shownTotal = useMemo(
        () => visible.reduce((sum, d) => sum + (Number(d.total) || 0), 0),
        [visible],
    );

    const noun = DOC_LABEL[docType].toLowerCase();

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

            {docs.length > 0 && (
                <div className="ak-head" style={{ marginBottom: 12, alignItems: 'center' }}>
                    <Segmented
                        ariaLabel={`Filter ${noun}`}
                        value={shelf}
                        onChange={setShelf}
                        options={[
                            { id: 'open', label: 'Open', count: counts.open },
                            { id: 'draft', label: 'Drafts', count: counts.draft },
                            { id: 'done', label: 'Closed', count: counts.done },
                            { id: 'all', label: 'All', count: counts.all },
                        ]}
                    />
                    <SearchBox
                        value={search}
                        onChange={setSearch}
                        placeholder="Number or customer"
                        className="ak-search--grow"
                    />
                </div>
            )}

            {loading && docs.length === 0 ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '56px 0' }}>
                    <LoadingSpinner />
                </div>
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
                    icon="filter_alt_off"
                    title="Nothing on this shelf"
                    body={search.trim()
                        ? `No ${noun} match “${search.trim()}”.`
                        : `Every one of your ${noun} is somewhere else. Try All.`}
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
