import React, { useMemo, useState } from 'react';
import { StatCard, StatGrid } from '../ui/StatCard';
import { Supplier, Product, PurchaseOrder, SupplierInvoice, StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { num, formatMoney, formatDate, parseApiDate } from '../crm/crmModel';
import { OPEN_STATUSES } from './procureModel';
import PoStatusChip from '../purchase-orders/PoStatusChip';
import { ProductPlaceholderIcon, productImageUrl } from '../products/productImage';
import { BackLink, ContactHead, ContactLine, ContactSection } from '../contacts/ContactBits';
import { waChatLink } from '../../utils/whatsapp';

interface ProcureSupplierProfileProps {
    supplier: Supplier;
    products: Product[];           // all products (filtered here)
    purchaseOrders: PurchaseOrder[];
    supplierInvoices: SupplierInvoice[];
    storeSettings?: StoreSettings | null;
    onBack: () => void;
    onEdit: () => void;
    onDelete: () => void;
    onPlaceOrder: () => void;
}

/** Products shown before "Show all". */
const FIRST_PRODUCTS = 8;

const stockNote = (stock: number, reorder: number) => {
    if (stock <= 0) return <span className="ct-row__note" style={{ color: 'var(--c-error)' }}>Out of stock</span>;
    if (reorder > 0 && stock <= reorder) return <span className="ct-row__note" style={{ color: 'var(--c-secondary)' }}>{stock} left, low</span>;
    return <span className="ct-row__note">{stock} in stock</span>;
};

export const ProcureSupplierProfile: React.FC<ProcureSupplierProfileProps> = ({
    supplier, products, purchaseOrders, supplierInvoices, storeSettings, onBack, onEdit, onDelete, onPlaceOrder,
}) => {
    const s = supplier;
    const [allProducts, setAllProducts] = useState(false);

    const m = useMemo(() => {
        const pos = purchaseOrders.filter(po => po.supplierId === s.id);
        const invoices = supplierInvoices.filter(inv => inv.supplierId === s.id);
        const supProducts = products.filter(p => p.supplierId === s.id && p.status !== 'archived');

        const totalOrdered = pos.reduce((sum, po) => sum + num(po.total), 0);
        const orderCount = pos.length;
        const openCount = pos.filter(po => OPEN_STATUSES.includes(po.status)).length;

        let itemsOrdered = 0;
        let itemsReceived = 0;
        for (const po of pos) for (const it of po.items || []) { itemsOrdered += num(it.quantity); itemsReceived += num(it.receivedQuantity); }
        const fulfillRate = itemsOrdered > 0 ? Math.round((itemsReceived / itemsOrdered) * 100) : 0;
        const avgOrder = orderCount > 0 ? totalOrdered / orderCount : 0;

        let payable = 0; let overdue = 0;
        for (const inv of invoices) {
            const bal = Math.max(0, num(inv.amount) - num(inv.amountPaid));
            if (inv.status === 'paid' || bal <= 0) continue;
            payable += bal;
            const due = inv.dueDate ? (parseApiDate(inv.dueDate)?.getTime() ?? 0) : 0;
            if (inv.status === 'overdue' || (due && due < Date.now())) overdue += bal;
        }

        const currentOrders = [...pos]
            .sort((a, b) => {
                const ao = OPEN_STATUSES.includes(a.status) ? 0 : 1;
                const bo = OPEN_STATUSES.includes(b.status) ? 0 : 1;
                if (ao !== bo) return ao - bo;
                return (parseApiDate(b.createdAt)?.getTime() ?? 0) - (parseApiDate(a.createdAt)?.getTime() ?? 0);
            })
            .slice(0, 4);

        return { pos, supProducts, totalOrdered, orderCount, openCount, fulfillRate, avgOrder, payable, overdue, currentOrders };
    }, [s.id, purchaseOrders, supplierInvoices, products]);

    return (
        <main className="crm-main crm-section-fade">
            <BackLink to="Suppliers" onClick={onBack} />

            <ContactHead
                name={s.name}
                square
                meta={[s.contactPerson, s.phone, s.email].filter(Boolean).join(' · ') || 'No contact details yet'}
                badges={s.paymentTerms && <span className="crm-badge crm-badge--silver">{s.paymentTerms}</span>}
                phone={s.phone}
                actions={[
                    { icon: 'chat', label: 'WhatsApp', href: waChatLink(s.phone) },
                    { icon: 'mail', label: 'Email', href: s.email ? `mailto:${s.email}` : null },
                    { icon: 'edit', label: 'Edit', onClick: onEdit },
                ]}
                primary={
                    <button type="button" className="ak-btn" onClick={onPlaceOrder}>
                        <Icon name="add_shopping_cart" size={20} /> Place order
                    </button>
                }
            />

            <div className="ct-stack">
                <StatGrid cols={4} label="Supplier figures">
                    <StatCard icon="receipt_long" label="Total ordered" value={formatMoney(m.totalOrdered, storeSettings)} note={`${m.orderCount} order${m.orderCount === 1 ? '' : 's'} all time`} />
                    <StatCard icon="inventory_2" label="Items received" value={`${m.fulfillRate}%`} note="of what was ordered" />
                    <StatCard icon="analytics" label="Average order" value={formatMoney(m.avgOrder, storeSettings)} note={`${m.openCount} open order${m.openCount === 1 ? '' : 's'}`} />
                    <StatCard icon="request_quote" label="Outstanding" value={formatMoney(m.payable, storeSettings)} tone={m.overdue > 0 ? 'danger' : 'neutral'}
                        note={m.overdue > 0 ? `${formatMoney(m.overdue, storeSettings)} overdue` : 'Nothing overdue'} />
                </StatGrid>

                <div className="ct-cols">
                    <div className="ct-stack">
                        <ContactSection
                            title="Orders"
                            aside={m.orderCount > m.currentOrders.length ? `Latest ${m.currentOrders.length} of ${m.orderCount}` : undefined}
                            empty={m.currentOrders.length === 0 && 'No purchase orders with this supplier yet.'}
                        >
                            {m.currentOrders.map(po => {
                                const first = po.items?.[0];
                                const count = (po.items || []).reduce((n, it) => n + num(it.quantity), 0);
                                return (
                                    <ContactLine
                                        key={po.id}
                                        name={po.poNumber || `PO ${po.id.slice(-5)}`}
                                        meta={[
                                            po.expectedAt ? `Due ${formatDate(po.expectedAt)}` : formatDate(po.createdAt),
                                            `${count} item${count === 1 ? '' : 's'}${first ? `, ${first.productName}` : ''}`,
                                        ].join(' · ')}
                                        amount={formatMoney(po.total, storeSettings)}
                                        side={<PoStatusChip status={po.status} />}
                                    />
                                );
                            })}
                        </ContactSection>

                        {(s.address || s.bankingDetails || s.notes) && (
                            <ContactSection title="Details">
                                <dl className="ct-facts">
                                    {s.address && <div><dt>Address</dt><dd>{s.address}</dd></div>}
                                    {s.bankingDetails && <div><dt>Payment details</dt><dd>{s.bankingDetails}</dd></div>}
                                    {s.notes && <div><dt>Notes</dt><dd>{s.notes}</dd></div>}
                                </dl>
                            </ContactSection>
                        )}
                    </div>

                    <ContactSection
                        title="Products from them"
                        aside={m.supProducts.length > FIRST_PRODUCTS
                            ? <button type="button" className="ak-btn-ghost ak-btn-sm" onClick={() => setAllProducts(v => !v)}>{allProducts ? 'Show fewer' : `Show all ${m.supProducts.length}`}</button>
                            : m.supProducts.length > 0 ? `${m.supProducts.length}` : undefined}
                        empty={m.supProducts.length === 0 && 'No products are linked to this supplier yet.'}
                    >
                        {(allProducts ? m.supProducts : m.supProducts.slice(0, FIRST_PRODUCTS)).map(p => (
                            <ContactLine
                                key={p.id}
                                pic={productImageUrl(p) ? <img src={productImageUrl(p)!} alt="" loading="lazy" /> : <ProductPlaceholderIcon style={{ width: 24, height: 24 }} />}
                                name={p.name}
                                meta={p.sku ? `SKU ${p.sku}` : undefined}
                                amount={formatMoney(num(p.costPrice) > 0 ? num(p.costPrice) : num(p.price), storeSettings)}
                                side={stockNote(num(p.stock), num(p.reorderPoint))}
                            />
                        ))}
                    </ContactSection>
                </div>

                <button type="button" className="crm-btn crm-btn--ghost" style={{ color: 'var(--c-error)', alignSelf: 'center', minHeight: 44 }} onClick={onDelete}>
                    <Icon name="delete" size={20} /> Delete supplier
                </button>
            </div>
        </main>
    );
};

export default ProcureSupplierProfile;
