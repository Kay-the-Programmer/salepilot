import React, { useEffect, useState } from 'react';
import { Icon } from '../crm/CrmBits';
import { getOrderLists } from '../../services/orderListsService';
import { Supplier, Product, Category, PurchaseOrder, SupplierInvoice, StoreSettings, User } from '../../types';
import { ProcureShell, ProcSection } from './ProcureShell';
import MetricStrip from '../ui/MetricStrip';
import ProcureSuppliers from './ProcureSuppliers';
import ProcureOrders from './ProcureOrders';
import PurchaseOrdersApp from '../../pages/purchase-orders/PurchaseOrdersApp';
import '../crm/crm.css';
import './procure.css';

interface ProcureAppProps {
    section: ProcSection;
    user: User;
    suppliers: Supplier[];
    products: Product[];
    categories: Category[];
    purchaseOrders: PurchaseOrder[];
    supplierInvoices: SupplierInvoice[];
    storeSettings: StoreSettings | null;
    onSaveSupplier: (supplier: Supplier) => void | Promise<unknown>;
    onDeleteSupplier: (supplierId: string) => void;
    /** Resolves false when the save was refused, so the form stays open. */
    onSavePurchaseOrder: (po: PurchaseOrder) => void | Promise<unknown>;
    onDeletePurchaseOrder: (poId: string) => void;
    onReceivePOItems: (poId: string, items: { productId: string; quantity: number }[]) => Promise<unknown> | void;
    onSaveProduct: (product: Product | Omit<Product, 'id'>) => Promise<Product>;
    /** Reload app data after orders are placed directly (Buy stock). */
    onRefresh?: () => void;
    onNavigate: (section: ProcSection) => void;
    onExit: () => void;
    onLogout: () => void;
}

/**
 * Standalone Purchase Orders hub (formerly "Procurement Hub"). The dashboard
 * derives from live suppliers / purchase orders / supplier invoices; the
 * Suppliers and Orders tabs reuse the existing management pages, and the Order
 * Lists tab embeds the former standalone /po app.
 */
export const ProcureApp: React.FC<ProcureAppProps> = ({
    section, user, suppliers, products, categories, purchaseOrders, supplierInvoices, storeSettings,
    onSaveSupplier, onDeleteSupplier, onSavePurchaseOrder, onDeletePurchaseOrder, onReceivePOItems, onSaveProduct, onRefresh, onNavigate, onExit, onLogout,
}) => {
    const [draftSupplierId, setDraftSupplierId] = useState<string | null>(null);
    const [autoSignal, setAutoSignal] = useState(false);
    // A PO drafted from an order list, opened in the Orders form so the user
    // assigns a supplier there — the backend requires one, so we never save
    // a supplier-less PO directly.
    const [listDraftPo, setListDraftPo] = useState<PurchaseOrder | null>(null);
    // Order Lists left the menu (Buy stock works out what to order, New order
    // takes anything by hand). Shops that already saved lists keep a way in.
    const [savedLists, setSavedLists] = useState(0);
    useEffect(() => {
        let live = true;
        getOrderLists().then(l => { if (live) setSavedLists(Array.isArray(l) ? l.length : 0); }).catch(() => {});
        return () => { live = false; };
    }, []);
    // `auto_reorder` used to be an add-on. Every tier includes it now, so
    // there is nothing to check and nothing to sell.

    const placeOrder = (supplierId?: string) => { setDraftSupplierId(supplierId ?? null); onNavigate('orders'); };

    let content: React.ReactNode;
    if (section === 'suppliers') {
        content = (
            <ProcureSuppliers
                suppliers={suppliers}
                products={products}
                purchaseOrders={purchaseOrders}
                supplierInvoices={supplierInvoices}
                storeSettings={storeSettings}
                onSaveSupplier={onSaveSupplier}
                onDeleteSupplier={onDeleteSupplier}
                onPlaceOrder={placeOrder}
                onRefresh={onRefresh}
            />
        );
    } else if (section === 'orders' || section === 'dashboard') {
        // No separate dashboard page: what needs buying, what is on its way and
        // what you owe sit on top of the orders list (GET /metrics), each tile
        // opening the list it counts.
        content = (
            <>
            <div className="mstrip-wrap">
                <MetricStrip scope="procure" storeSettings={storeSettings} compact />
            </div>
            {savedLists > 0 && (
                <div className="crm-main" style={{ paddingBottom: 0, paddingTop: 0 }}>
                    <button type="button" className="crm-card crm-card--pad" onClick={() => onNavigate('lists')}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: 'pointer', border: 0, color: 'inherit', font: 'inherit' }}>
                        <Icon name="checklist" size={22} />
                        <span style={{ flex: 1 }}>You have {savedLists} saved order {savedLists === 1 ? 'list' : 'lists'}. Open {savedLists === 1 ? 'it' : 'them'}</span>
                        <Icon name="chevron_right" size={22} />
                    </button>
                </div>
            )}
            <ProcureOrders
                purchaseOrders={purchaseOrders}
                suppliers={suppliers}
                products={products}
                storeSettings={storeSettings!}
                onSave={onSavePurchaseOrder}
                onDelete={onDeletePurchaseOrder}
                onReceiveItems={onReceivePOItems}
                draftSupplierId={draftSupplierId}
                onConsumeDraft={() => setDraftSupplierId(null)}
                autoGenerate={autoSignal}
                onConsumeAutoGenerate={() => setAutoSignal(false)}
                importedDraft={listDraftPo}
                onConsumeImportedDraft={() => setListDraftPo(null)}
                onRefresh={onRefresh}
                onSaveProduct={onSaveProduct}
            />
            </>
        );
    } else if (section === 'lists') {
        content = (
            <PurchaseOrdersApp
                embedded
                purchaseOrders={purchaseOrders}
                products={products}
                categories={categories}
                storeSettings={storeSettings!}
                onSaveProduct={onSaveProduct}
                onCreatePurchaseOrder={(po) => { setListDraftPo(po); onNavigate('orders'); }}
            />
        );
    }

    return (
        <ProcureShell
            active={section}
            user={user}
            onNavigate={onNavigate}
            onExit={onExit}
            onLogout={onLogout}
        >
            {content}

        </ProcureShell>
    );
};

export default ProcureApp;
