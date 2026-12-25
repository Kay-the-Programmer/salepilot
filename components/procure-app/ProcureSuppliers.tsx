import React, { useMemo, useState } from 'react';
import { Supplier, Product, PurchaseOrder, SupplierInvoice, StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { num, formatMoney } from '../crm/crmModel';
import SupplierForm from '../suppliers/SupplierForm';
import ProcureSupplierProfile from './ProcureSupplierProfile';
import { OPEN_STATUSES } from './procureModel';
import { useConfirm } from '../ui/useConfirm';
import { ContactRow, ContactsTop } from '../contacts/ContactBits';
import ImportContactsSheet from '../contacts/ImportContactsSheet';
import { phoneKey, phoneSearchNeedle } from '../../utils/phone';

interface ProcureSuppliersProps {
    suppliers: Supplier[];
    products: Product[];
    purchaseOrders: PurchaseOrder[];
    supplierInvoices: SupplierInvoice[];
    storeSettings?: StoreSettings | null;
    /** Resolves false when the save was refused, so the form stays open. */
    onSaveSupplier: (supplier: Supplier) => void | Promise<unknown>;
    onDeleteSupplier: (supplierId: string) => void;
    onPlaceOrder: (supplierId?: string) => void;
    /** Reload after contacts were imported. */
    onRefresh?: () => unknown;
}

/**
 * Supplier directory + profile: search by name, contact, email or number, open
 * one, call one, add/edit through the shared SupplierForm, or bring them in
 * from a phone's contacts. Editing and deleting are on the profile.
 */
export const ProcureSuppliers: React.FC<ProcureSuppliersProps> = ({
    suppliers, products, purchaseOrders, supplierInvoices, storeSettings, onSaveSupplier, onDeleteSupplier, onPlaceOrder, onRefresh,
}) => {
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [formOpen, setFormOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [editing, setEditing] = useState<Supplier | null>(null);
    const { confirm } = useConfirm();

    const statsById = useMemo(() => {
        const map = new Map<string, { orders: number; openOrders: number; spend: number }>();
        for (const s of suppliers) map.set(s.id, { orders: 0, openOrders: 0, spend: 0 });
        for (const po of purchaseOrders) {
            const e = po.supplierId && map.get(po.supplierId);
            if (!e) continue;
            e.orders += 1;
            e.spend += num(po.total);
            if (OPEN_STATUSES.includes(po.status)) e.openOrders += 1;
        }
        return map;
    }, [suppliers, purchaseOrders]);

    const visible = useMemo(() => {
        const term = search.trim().toLowerCase();
        const digits = phoneSearchNeedle(term);
        const list = !term ? suppliers : suppliers.filter(s =>
            s.name.toLowerCase().includes(term)
            || (s.email?.toLowerCase().includes(term) ?? false)
            || (s.contactPerson?.toLowerCase().includes(term) ?? false)
            || (digits.length >= 3 && phoneKey(s.phone).includes(digits)));
        return [...list].sort((a, b) => (statsById.get(b.id)?.spend ?? 0) - (statsById.get(a.id)?.spend ?? 0)
            || a.name.localeCompare(b.name));
    }, [suppliers, search, statsById]);

    const selected = useMemo(() => suppliers.find(s => s.id === selectedId) || null, [suppliers, selectedId]);

    const openAdd = () => { setEditing(null); setFormOpen(true); };
    const openEdit = (s: Supplier) => { setEditing(s); setFormOpen(true); };
    const handleSave = async (s: Supplier) => {
        const ok = await onSaveSupplier(s);
        if (ok !== false) { setFormOpen(false); setEditing(null); }
    };
    const handleDelete = async (s: Supplier) => {
        const ok = await confirm({
            title: `Delete ${s.name}?`,
            message: 'This permanently removes the supplier from your directory. This cannot be undone.',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!ok) return;
        onDeleteSupplier(s.id);
        if (selectedId === s.id) setSelectedId(null);
    };

    // Beside <main>, never inside it: its entrance animation would hold a
    // full-screen form to the page's box and push Save off the screen.
    const form = (
        <SupplierForm
            isOpen={formOpen}
            onClose={() => { setFormOpen(false); setEditing(null); }}
            onSave={handleSave}
            supplierToEdit={editing}
        />
    );

    // ── Profile detail ──
    if (selected) {
        return (
            <>
                <ProcureSupplierProfile
                    supplier={selected}
                    products={products}
                    purchaseOrders={purchaseOrders}
                    supplierInvoices={supplierInvoices}
                    storeSettings={storeSettings}
                    onBack={() => setSelectedId(null)}
                    onEdit={() => openEdit(selected)}
                    onDelete={() => handleDelete(selected)}
                    onPlaceOrder={() => onPlaceOrder(selected.id)}
                />
                {form}
            </>
        );
    }

    // ── Directory ──
    return (
        <>
            <main className="crm-main crm-section-fade">
                <ContactsTop title="Suppliers" count={`${suppliers.length} supplier${suppliers.length === 1 ? '' : 's'}`}>
                    <button className="ak-btn-ghost" type="button" onClick={() => setImportOpen(true)}>
                        <Icon name="upload_file" size={20} /> Import
                    </button>
                    <button className="ak-btn" type="button" onClick={openAdd} aria-label="Add supplier">
                        <Icon name="add" size={20} /> Add
                    </button>
                </ContactsTop>

                {suppliers.length > 0 && (
                    <div className="ct-tools">
                        <div className="crm-search">
                            <Icon name="search" size={22} />
                            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, contact or number" aria-label="Search suppliers" />
                        </div>
                    </div>
                )}

                {visible.length === 0 ? (
                    <div className="crm-empty">
                        <Icon name="local_shipping" size={44} />
                        <p className="crm-empty__title">{search ? 'No suppliers found' : 'No suppliers yet'}</p>
                        <p className="crm-empty__text">{search ? `Nothing matches "${search}".` : 'Add the people you buy from, or import them from your phone contacts.'}</p>
                    </div>
                ) : (
                    <ul className="ct-list">
                        {visible.map(s => {
                            const st = statsById.get(s.id) || { orders: 0, openOrders: 0, spend: 0 };
                            return (
                                <ContactRow
                                    key={s.id}
                                    square
                                    name={s.name}
                                    meta={[s.contactPerson, s.phone || s.email].filter(Boolean).join(' · ') || 'No contact details'}
                                    phone={s.phone}
                                    amount={formatMoney(st.spend, storeSettings)}
                                    side={<span className="ct-row__note">
                                        {st.openOrders > 0 ? `${st.openOrders} open` : `${st.orders} order${st.orders === 1 ? '' : 's'}`}
                                    </span>}
                                    onOpen={() => setSelectedId(s.id)}
                                />
                            );
                        })}
                    </ul>
                )}
            </main>

            {form}
            {importOpen && (
                <ImportContactsSheet kind="suppliers" existing={suppliers} onClose={() => setImportOpen(false)} onImported={onRefresh} />
            )}
        </>
    );
};

export default ProcureSuppliers;
