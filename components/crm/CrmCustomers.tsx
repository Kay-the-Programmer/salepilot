import React, { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { StoreSettings } from '../../types';
import { Icon, TierBadge } from './CrmBits';
import { CrmOverview, CustomerMetrics, formatMoney, LAPSING_DAYS } from './crmModel';
import { ContactRow, ContactsTop } from '../contacts/ContactBits';
import { phoneKey, phoneSearchNeedle } from '../../utils/phone';
// Lazy-loaded: the @zxing scanner bundle (~424 kB) loads only on first scan.
const UnifiedScannerModal = lazy(() => import('../UnifiedScannerModal'));

interface CrmCustomersProps {
    overview: CrmOverview;
    /** Every tag in use, to filter by. */
    tags: string[];
    storeSettings?: StoreSettings | null;
    search: string;
    onSearch: (v: string) => void;
    onOpenCustomer: (id: string) => void;
    onAddCustomer: () => void;
    onImport: () => void;
}

type FilterId = 'all' | 'new' | 'vip' | 'inactive';

const FILTERS: { id: FilterId; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'new', label: 'New' },
    { id: 'vip', label: 'VIP' },
    { id: 'inactive', label: `Lapsing (${LAPSING_DAYS}d+)` },
];

const matchesFilter = (m: CustomerMetrics, f: FilterId): boolean => {
    switch (f) {
        case 'new': return m.isNew || m.orderCount === 0;
        case 'vip': return (m.tier.id === 'gold' || m.tier.id === 'platinum') && !m.isInactive;
        case 'inactive': return m.isInactive;
        default: return true;
    }
};

export const CrmCustomers: React.FC<CrmCustomersProps> = ({ overview, tags, storeSettings, search, onSearch, onOpenCustomer, onAddCustomer, onImport }) => {
    // `?filter=lapsing` (from a metric strip or the attention feed) opens the
    // list already narrowed to what the number counted.
    const { search: query } = useLocation();
    const filterFromUrl = (qs: string): FilterId | null => {
        const f = new URLSearchParams(qs).get('filter');
        return f === 'lapsing' || f === 'inactive' ? 'inactive' : f === 'new' ? 'new' : f === 'vip' ? 'vip' : null;
    };
    const [filter, setFilter] = useState<FilterId>(() => filterFromUrl(query) || 'all');
    // Follow the link when a tile is tapped while this list is already open.
    useEffect(() => { const f = filterFromUrl(query); if (f) setFilter(f); }, [query]);
    // `?customer=<id>` (a books-health "why" link) opens that customer.
    useEffect(() => {
        const id = new URLSearchParams(query).get('customer');
        if (id) onOpenCustomer(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query]);
    const [scanOpen, setScanOpen] = useState(false);
    const [tag, setTag] = useState('');
    // The last customer with it may lose the tag while it is chosen.
    const activeTag = tags.includes(tag) ? tag : '';

    const counts = useMemo(() => {
        const c: Record<FilterId, number> = { all: 0, new: 0, vip: 0, inactive: 0 };
        for (const m of overview.metrics) {
            c.all++;
            if (matchesFilter(m, 'new')) c.new++;
            if (matchesFilter(m, 'vip')) c.vip++;
            if (matchesFilter(m, 'inactive')) c.inactive++;
        }
        return c;
    }, [overview.metrics]);

    const visible = useMemo(() => {
        const term = search.trim().toLowerCase();
        const digits = phoneSearchNeedle(term);
        return overview.metrics
            .filter(m => matchesFilter(m, filter) && (!activeTag || !!m.customer.tags?.includes(activeTag)))
            .filter(m => {
                if (!term) return true;
                const c = m.customer;
                return c.name.toLowerCase().includes(term)
                    || (c.email?.toLowerCase().includes(term) ?? false)
                    || (c.tags?.some(t => t.toLowerCase().includes(term)) ?? false)
                    || (digits.length >= 3 && phoneKey(c.phone).includes(digits))
                    || (c.id?.toLowerCase().includes(term) ?? false);
            })
            .sort((a, b) => b.totalSpend - a.totalSpend || a.customer.name.localeCompare(b.customer.name));
    }, [overview.metrics, filter, search, activeTag]);

    return (
        <main className="crm-main crm-section-fade">
            <ContactsTop title="Customers" count={`${counts.all} customer${counts.all === 1 ? '' : 's'}`}>
                <button className="ak-btn-ghost" type="button" onClick={onImport}>
                    <Icon name="upload_file" size={20} /> Import
                </button>
                <button className="ak-btn" type="button" onClick={onAddCustomer} aria-label="Add customer">
                    <Icon name="person_add" size={20} /> Add
                </button>
            </ContactsTop>

            {counts.all > 0 && (
                <div className="ct-tools">
                    <div className="crm-search crm-search--scan">
                        <Icon name="search" size={22} />
                        <input
                            type="search"
                            value={search}
                            onChange={e => onSearch(e.target.value)}
                            placeholder="Search name, number, email or tag"
                            aria-label="Search customers"
                        />
                        <button
                            type="button"
                            className="crm-search__scan"
                            aria-label="Scan customer barcode"
                            title="Scan a barcode to find a customer"
                            onClick={() => setScanOpen(true)}
                        >
                            <Icon name="barcode_scanner" size={22} />
                        </button>
                    </div>

                    <div className="crm-chips">
                        {FILTERS.map(f => (
                            <button
                                key={f.id}
                                type="button"
                                className={`crm-chip${filter === f.id ? ' is-active' : ''}`}
                                aria-pressed={filter === f.id}
                                onClick={() => setFilter(f.id)}
                            >
                                {f.label}
                                <span className="crm-chip__count">{counts[f.id]}</span>
                            </button>
                        ))}
                        {tags.length > 0 && (
                            <select className="ak-pick" aria-label="Filter by tag" value={activeTag} onChange={e => setTag(e.target.value)}>
                                <option value="">Any tag</option>
                                {tags.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                        )}
                    </div>
                </div>
            )}

            {visible.length === 0 ? (
                <div className="crm-empty">
                    <Icon name="person_search" size={44} />
                    <p className="crm-empty__title">{counts.all ? 'No customers found' : 'No customers yet'}</p>
                    <p className="crm-empty__text">
                        {search ? `Nothing matches "${search}".`
                            : counts.all ? 'Nobody is in this group right now.'
                                : 'Add your first customer, or import them from your phone contacts.'}
                    </p>
                </div>
            ) : (
                <ul className="ct-list">
                    {visible.map(m => (
                        <ContactRow
                            key={m.customer.id}
                            name={m.customer.name}
                            meta={[
                                m.customer.phone || m.customer.email || 'No contact details',
                                m.daysSinceLastPurchase != null && (m.daysSinceLastPurchase < 1 ? 'here today' : `${m.daysSinceLastPurchase}d ago`),
                            ].filter(Boolean).join(' · ')}
                            phone={m.customer.phone}
                            amount={formatMoney(m.totalSpend, storeSettings)}
                            side={<TierBadge status={m.statusBadge} label={m.statusLabel} />}
                            onOpen={() => onOpenCustomer(m.customer.id)}
                        />
                    ))}
                </ul>
            )}

            {scanOpen && (
                <Suspense fallback={null}>
                    <UnifiedScannerModal
                        isOpen={scanOpen}
                        onClose={() => setScanOpen(false)}
                        onScanSuccess={(text) => { onSearch(text.trim()); setScanOpen(false); }}
                        title="Scan customer barcode"
                    />
                </Suspense>
            )}
        </main>
    );
};

export default CrmCustomers;
