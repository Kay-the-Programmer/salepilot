import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, Category, Sale, PurchaseOrder, StoreSettings, User } from '../../types';
import { Icon } from '../crm/CrmBits';
import { InventoryShell, InvSection, ItemView, isItemView } from './InventoryShell';
import { getMyStores } from '../../services/storesService';
import { TransfersScreen } from './InventoryDepth';
import { hasModule, MODULES } from '../../utils/entitlements';
import MetricStrip from '../ui/MetricStrip';
import InventoryAutopilot from './InventoryAutopilot';
import WholesalePrices from './WholesalePrices';
import ClosingStockReport from './ClosingStockReport';
import { limitsForPlan } from '../../utils/entitlements';
import { can } from '../../utils/rbac';
import '../crm/crm.css';
import './inventory.css';

/**
 * Proactive product-capacity meter. Appears as the shop approaches its plan's
 * catalogue ceiling and turns into a hard "limit reached" prompt at the cap,
 * pointing at the larger plans. Hidden on a plan with no ceiling.
 *
 * Capacity, not features, is what separates the tiers — so this nudges towards
 * a bigger plan rather than an add-on.
 */
const ProductCapBanner: React.FC<{ count: number; planId?: string | null }> = ({ count, planId }) => {
    const navigate = useNavigate();
    const { products: cap } = limitsForPlan(planId);
    if (cap === -1) return null; // this plan has no ceiling
    if (count < Math.floor(cap * 0.8)) return null; // only nudge near the cap

    const reached = count >= cap;
    const pct = Math.min(100, Math.round((count / cap) * 100));
    const goUnlock = () => navigate('/subscription?view=plans');

    return (
        <div style={{ margin: '0 16px 12px', padding: '14px 16px', borderRadius: 16, border: '1px solid var(--c-outline-variant)', background: reached ? 'var(--c-error-container, #fde7e7)' : 'var(--c-surface-container, #f6f3ee)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 'var(--fs-sm)', color: 'var(--c-on-surface)' }}>
                        {reached ? "You've reached your product limit" : 'Approaching your product limit'}
                    </div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--c-on-surface-variant)' }}>
                        {count} of {cap} products used{reached ? ' — move to a larger plan to add more.' : '.'}
                    </div>
                </div>
                <button type="button" onClick={goUnlock} className="crm-btn crm-btn--filled" style={{ whiteSpace: 'nowrap' }}>
                    <Icon name="bolt" size={18} /> See plans
                </button>
            </div>
            <div style={{ marginTop: 10, height: 6, borderRadius: 999, background: 'var(--c-surface-high, #e7e2da)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, background: reached ? 'var(--c-error, #c8372d)' : 'var(--c-primary, #2f7d52)', transition: 'width .3s' }} />
            </div>
        </div>
    );
};

/**
 * Backstop for a section the signed-in role may not open. The navigation never
 * offers it, so reaching this means a hand-typed route or a stale bookmark —
 * say so plainly rather than rendering an empty screen or a 403 from the API.
 */
const NoAccess: React.FC = () => (
    <main className="crm-main crm-section-fade">
        <div className="crm-empty" style={{ padding: '64px 16px' }}>
            <Icon name="lock" size={40} />
            <p className="crm-empty__text">
                Your role doesn't have access to this section. Ask a store administrator if you need it.
            </p>
        </div>
    </main>
);

interface InventoryAppProps {
    section: InvSection;
    user: User;
    products: Product[];
    categories: Category[];
    sales: Sale[];
    purchaseOrders: PurchaseOrder[];
    storeSettings: StoreSettings | null;
    /** Render the existing InventoryPage (full management UI) for the items tab. */
    /** The Inventory section: products, categories, sizes & colours or expiry. */
    renderItems: (view: ItemView) => React.ReactNode;
    /** Render the stock-take session UI (counting & adjustment) for the stock-takes tab. */
    renderStockTakes: () => React.ReactNode;
    onNavigate: (section: InvSection) => void;
    onPos: () => void;
    onExit: () => void;
    onLogout: () => void;
    onGeneratePO: () => void;
    /** Reload products after a write-off, transfer or new sizes. */
    onDataChanged?: () => void;
    onUpgrade?: () => void;
    /** Takes the saved settings when wholesale is switched on from here. */
    onSettingsSaved: (settings: StoreSettings) => void;
    onOpenProduct: (id: string) => void;
}

/**
 * Standalone Inventory Manager. The dashboard + alerts derive from live
 * products / sales / purchase orders; the "Inventory" tab reuses the existing
 * InventoryPage so all management (add/edit/stock/PO/categories) is unchanged.
 */
/** Shop count for the session; a new shop shows up after a reload. */
let otherShopsCache: boolean | null = null;

export const InventoryApp: React.FC<InventoryAppProps> = ({
    section, user, products, categories, storeSettings,
    renderItems, renderStockTakes, onNavigate, onPos, onExit, onLogout, onGeneratePO, onDataChanged, onUpgrade,
    onSettingsSaved, onOpenProduct,
}) => {
    const [toast, setToast] = useState<string | null>(null);
    const notify = (msg: string) => setToast(msg);

    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 2800);
        return () => clearTimeout(t);
    }, [toast]);


    // Staff may read stock but not change it, and raising a purchase order is
    // `purchasing:manage`. Offering either to them only produced a 403 at the
    // end of the journey, so the CTAs are not rendered.
    const canManageStock = can(user?.role, 'inventory:manage');
    const canRaisePo = can(user?.role, 'purchasing:manage');

    // Transfers appear only for an owner with a second shop to send to.
    const [hasOtherShops, setHasOtherShops] = useState(otherShopsCache ?? false);
    useEffect(() => {
        if (otherShopsCache !== null) return;
        let live = true;
        getMyStores().then(list => {
            otherShopsCache = list.filter(s => s.status !== 'suspended').length > 1;
            if (live) setHasOtherShops(otherShopsCache);
        }).catch(() => { /* no tab is the safe default */ });
        return () => { live = false; };
    }, []);

    let content: React.ReactNode;
    if (section === 'items' || section === 'dashboard') {
        // The stock figures sit on top of the list they describe — the old
        // Overview page is gone. Every number comes from GET /metrics, so it
        // matches the home screen, Business Manager and the Android/Windows
        // apps, and each tile opens the list already filtered to what it counts.
        content = (
            <>
                <div className="mstrip-wrap">
                    <MetricStrip scope="inventory" storeSettings={storeSettings} compact />
                </div>
                {renderItems('items')}
            </>
        );
    } else if (isItemView(section)) {
        content = renderItems(section);
    } else if (section === 'stock-takes') {
        // Counting stock rewrites levels — `inventory:manage`. Reached only via
        // the rail, which already hides it, so this is the backstop for a
        // hand-typed route.
        content = canManageStock ? renderStockTakes() : <NoAccess />;
    } else if (section === 'wholesale') {
        content = !canManageStock ? <NoAccess /> : storeSettings && (
            <WholesalePrices
                key={user.currentStoreId}
                products={products}
                storeSettings={storeSettings}
                user={user}
                notify={notify}
                onSettingsSaved={onSettingsSaved}
                onSaved={onDataChanged}
                onOpenProduct={onOpenProduct}
            />
        );
    } else if (section === 'autopilot') {
        content = canManageStock ? (
            <InventoryAutopilot
                storeSettings={storeSettings}
                canSeeSummary={user?.role === 'admin' || user?.role === 'superadmin'}
                onViewItems={() => onNavigate('items')}
                onStockTake={() => onNavigate('stock-takes')}
                onBuyStock={canRaisePo ? onGeneratePO : undefined}
            />
        ) : <NoAccess />;
    } else if (section === 'transfers') {
        content = <TransfersScreen products={products} hasBranches={hasModule(storeSettings, MODULES.MULTI_SHOP)} canManage={canManageStock} notify={notify} onChanged={onDataChanged} onUpgrade={onUpgrade} />;
    } else if (section === 'closing-report') {
        content = (
            <ClosingStockReport
                products={products}
                categories={categories}
                storeSettings={storeSettings}
                user={user}
                onViewItems={() => onNavigate('items')}
                onNotify={notify}
            />
        );
    } else {
        content = renderItems('items');
    }

    return (
        <InventoryShell
            active={section}
            hasOtherShops={hasOtherShops || section === 'transfers'}
            wholesale={storeSettings?.wholesaleEnabled === true || section === 'wholesale'}
            user={user}
            onNavigate={onNavigate}
            onPos={onPos}
            onExit={onExit}
            onLogout={onLogout}
        >
            <ProductCapBanner count={products.length} planId={user?.subscriptionPlan} />
            {/* Contextual inline upsell — stockouts / heavy manual entry. The product
                cap is handled by the richer ProductCapBanner meter above. */}
            {content}

            {toast && (
                <div className="crm-toast" role="status">
                    <Icon name="check_circle" size={20} fill={1} />
                    {toast}
                </div>
            )}
        </InventoryShell>
    );
};

export default InventoryApp;