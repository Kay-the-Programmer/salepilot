import React, { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { StoreSettings } from '../../types';
import { Icon, Avatar, TierBadge } from './CrmBits';
import { CrmOverview, CustomerMetrics, formatMoney, formatMonthYear, LAPSING_DAYS } from './crmModel';
// Lazy-loaded: the @zxing scanner bundle (~424 kB) loads only on first scan.
const UnifiedScannerModal = lazy(() => import('../UnifiedScannerModal'));

interface CrmCustomersProps {
    overview: CrmOverview;
    storeSettings?: StoreSettings | null;
    search: string;
    onSearch: (v: string) => void;
    onOpenCustomer: (id: string) => void;
    onAddCustomer: () => void;
}

type FilterId = 'all' | 'new' | 'vip' | 'inactive';

const FILTERS: { id: FilterId; label: string }[] = [
    { id: 'all', label: 'All Customers' },
    { id: 'new', label: 'New arrivals' },
    { id: 'vip', label: 'VIP Members' },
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

export const CrmCustomers: React.FC<CrmCustomersProps> = ({ overview, storeSettings, search, onSearch, onOpenCustomer, onAddCustomer }) => {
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
        return overview.metrics
            .filter(m => matchesFilter(m, filter))
            .filter(m => {
                if (!term) return true;
                const c = m.customer;
                return c.name.toLowerCase().includes(term)
                    || (c.email?.toLowerCase().includes(term) ?? false)
                    || (c.phone?.includes(term) ?? false)
                    || (c.id?.toLowerCase().includes(term) ?? false);
            })
            .sort((a, b) => b.totalSpend - a.totalSpend);
    }, [overview.metrics, filter, search]);

    return (
        <main className="crm-main crm-section-fade">
            <div className="crm-pagehead" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <div>
                    <h2 className="crm-pagehead__title">Customers</h2>
                </div>
                {/* Adding a customer used to be reachable only from the Dashboard
                    (or this page's empty state), so a store with customers had
                    no "add" action on the one screen that lists them. */}
                <div className="crm-pagehead__actions">
                    <button className="crm-btn crm-btn--filled" type="button" onClick={onAddCustomer}>
                        <Icon name="person_add" size={20} /> Add Customer
                    </button>
                </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20, marginBottom: 24 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                    <div className="crm-search crm-search--scan" style={{ maxWidth: 420 }}>
                        <Icon name="search" size={22} />
                        <input
                            type="text"
                            value={search}
                            onChange={e => onSearch(e.target.value)}
                            placeholder="Search by name, email, or phone..."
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
                </div>

                <div className="crm-chips">
                    {FILTERS.map(f => (
                        <button
                            key={f.id}
                            type="button"
                            className={`crm-chip${filter === f.id ? ' is-active' : ''}`}
                            onClick={() => setFilter(f.id)}
                        >
                            {f.label}
                            <span className="crm-chip__count">{counts[f.id]}</span>
                        </button>
                    ))}
                </div>
            </div>

            {visible.length === 0 ? (
                <div className="crm-empty">
                    <Icon name="person_search" size={44} />
                    <p className="crm-empty__title">No customers found</p>
                    <p className="crm-empty__text">
                        {search ? `Nothing matches "${search}".` : 'Add your first customer to get started.'}
                    </p>
                    {!search && (
                        <button className="crm-btn crm-btn--primary" type="button" onClick={onAddCustomer} style={{ marginTop: 8 }}>
                            <Icon name="person_add" size={20} /> Add Customer
                        </button>
                    )}
                </div>
            ) : (
                <div className="crm-custgrid">
                    {visible.map(m => (
                        <button
                            key={m.customer.id}
                            type="button"
                            className={`crm-custcard${m.isInactive ? ' is-inactive' : ''}`}
                            onClick={() => onOpenCustomer(m.customer.id)}
                        >
                            <div className="crm-custcard__top">
                                <div className="crm-custcard__id">
                                    <Avatar name={m.customer.name} size={56} />
                                    <div style={{ minWidth: 0 }}>
                                        <h3 className="crm-custcard__name">{m.customer.name}</h3>
                                        <p className="crm-custcard__since">
                                            {m.isInactive && m.daysSinceLastPurchase != null
                                                ? `Last visit: ${m.daysSinceLastPurchase} days ago`
                                                : `Member since ${formatMonthYear(m.customer.createdAt)}`}
                                        </p>
                                    </div>
                                </div>
                                <TierBadge status={m.statusBadge} label={m.statusLabel} />
                            </div>
                            <div className="crm-custcard__foot">
                                <div>
                                    <p className="crm-custcard__spendlabel">Total Spend</p>
                                    <p className="crm-custcard__spend">{formatMoney(m.totalSpend, storeSettings)}</p>
                                </div>
                                <span className="crm-custcard__go"><Icon name="chevron_right" size={22} /></span>
                            </div>
                        </button>
                    ))}
                </div>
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
