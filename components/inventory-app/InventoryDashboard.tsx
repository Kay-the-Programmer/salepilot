import React, { useEffect, useState } from 'react';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { formatMoney, timeAgo, num } from '../crm/crmModel';
import { InventoryOverview, thresholdFor } from './inventoryModel';
import { ProductPlaceholderIcon, productImageUrl } from '../products/productImage';
import { api } from '../../services/api';

interface InventoryDashboardProps {
    overview: InventoryOverview;
    storeSettings?: StoreSettings | null;
    /** Omitted for roles without `inventory:manage` — the CTA is then hidden. */
    onAddItem?: () => void;
    onViewItems: () => void;
    onViewExpiry?: () => void;
    onViewAutopilot?: () => void;
    /** Omitted for roles without `purchasing:manage`. */
    onGeneratePO?: () => void;
    onNotify?: (msg: string) => void;
}

/** How many running-low products to list before "see all". */
const SHOW = 6;

/**
 * The Stock app's front page, answering one question: what needs doing?
 * Three figures, then a single to-do list (out of stock, running low,
 * expiring, unpriced), then what moved recently. It replaces the old
 * Overview + Alerts pair, which showed the same low-stock numbers twice.
 */
export const InventoryDashboard: React.FC<InventoryDashboardProps> = ({
    overview, storeSettings, onAddItem, onViewItems, onViewExpiry, onViewAutopilot, onGeneratePO,
}) => {
    const { totalValue, retailValue, missingCostCount, unpricedCount, notStockedCount, totalSkus, lowStockCount, outOfStockCount, lowStockItems, activity } = overview;
    const [expiring, setExpiring] = useState<{ expired: number; soon: number } | null>(null);
    const [showAll, setShowAll] = useState(false);

    // Only shops that record expiry dates have anything here; a failure just hides the row.
    useEffect(() => {
        let live = true;
        api.get<{ expired: unknown[]; expiringSoon: unknown[] }>('/inventory/expiring?days=7')
            .then(r => { if (live) setExpiring({ expired: r.expired?.length || 0, soon: r.expiringSoon?.length || 0 }); })
            .catch(() => {});
        return () => { live = false; };
    }, []);

    const listed = showAll ? lowStockItems : lowStockItems.slice(0, SHOW);
    const nothingToDo = lowStockCount === 0 && !unpricedCount && !notStockedCount && !(expiring && (expiring.expired || expiring.soon));

    return (
        <main className="crm-main crm-section-fade">
            <div className="crm-pagehead" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <div>
                    <h2 className="crm-pagehead__title">Stock</h2>
                    <p className="crm-pagehead__sub">{totalSkus.toLocaleString()} product{totalSkus === 1 ? '' : 's'} on the books.</p>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {lowStockCount > 0 && onGeneratePO && (
                        <button className="crm-btn crm-btn--outline" type="button" onClick={onGeneratePO}>
                            <Icon name="shopping_cart" size={18} /> Buy stock
                        </button>
                    )}
                    {onAddItem && (
                        <button className="crm-btn crm-btn--primary" type="button" onClick={onAddItem}>
                            <Icon name="add" size={20} /> Add product
                        </button>
                    )}
                </div>
            </div>

            {/* Three figures, no more. */}
            {/* Phone: value across the top, the two counts side by side under it. */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3" style={{ marginBottom: 20 }}>
                <div className="crm-stat col-span-2 md:col-span-1"><div>
                    <p className="crm-stat__label">Stock value</p>
                    <p className="crm-stat__value">{formatMoney(totalValue, storeSettings)}</p>
                    <p className="crm-stat__sub" style={{ fontSize: 'var(--fs-xs)', opacity: .75, margin: '4px 0 0' }}>
                        {missingCostCount > 0 ? `${missingCostCount} without a cost price` : `sells for ${formatMoney(retailValue, storeSettings)}`}
                    </p>
                </div></div>
                <button type="button" className="crm-stat" onClick={onViewItems} style={{ textAlign: 'left', cursor: 'pointer' }}><div>
                    <p className="crm-stat__label">Running low</p>
                    <p className="crm-stat__value" style={lowStockCount - outOfStockCount > 0 ? { color: 'var(--c-warning, #b45309)' } : undefined}>{Math.max(0, lowStockCount - outOfStockCount)}</p>
                </div></button>
                <button type="button" className="crm-stat" onClick={onViewItems} style={{ textAlign: 'left', cursor: 'pointer' }}><div>
                    <p className="crm-stat__label">Out of stock</p>
                    <p className="crm-stat__value" style={outOfStockCount > 0 ? { color: 'var(--c-error, #dc2626)' } : undefined}>{outOfStockCount}</p>
                </div></button>
            </div>

            {/* One to-do list for everything that needs a hand. */}
            <div className="crm-panel" style={{ marginBottom: 20 }}>
                <div className="crm-panel__head">
                    <h3 className="crm-panel__title">Needs attention</h3>
                    {onViewAutopilot && <button className="crm-link" type="button" onClick={onViewAutopilot}>Reorder levels</button>}
                </div>
                {nothingToDo ? (
                    <div className="crm-empty" style={{ padding: '36px 16px' }}>
                        <Icon name="task_alt" size={36} />
                        <p className="crm-empty__title">All good</p>
                        <p className="crm-empty__text">Nothing is running low, expiring or waiting on a price.</p>
                    </div>
                ) : (
                    <div>
                        {expiring && (expiring.expired > 0 || expiring.soon > 0) && (
                            <TodoRow icon="event_busy" tone="bad" onClick={onViewExpiry}
                                title={expiring.expired ? `${expiring.expired} batch${expiring.expired === 1 ? '' : 'es'} expired` : `${expiring.soon} batch${expiring.soon === 1 ? '' : 'es'} expire this week`}
                                meta={expiring.expired && expiring.soon ? `${expiring.soon} more expire this week` : 'Take them off the shelf or sell them first'} action="Expiry" />
                        )}
                        {unpricedCount > 0 && (
                            <TodoRow icon="sell" tone="warn" onClick={onViewItems}
                                title={`${unpricedCount} product${unpricedCount === 1 ? '' : 's'} without a selling price`}
                                meta="They stay off the till until priced" action="Price" />
                        )}
                        {notStockedCount > 0 && (
                            <TodoRow icon="inventory" tone="neutral" onClick={onViewItems}
                                title={`${notStockedCount} product${notStockedCount === 1 ? '' : 's'} recorded but never stocked`}
                                meta="Add stock when it arrives" action="Review" />
                        )}
                        {listed.map(p => {
                            const stock = num(p.stock);
                            const out = stock <= 0;
                            return (
                                <div key={p.id} className="inv-stock-row">
                                    <div className="inv-stock-row__left">
                                        <span className="inv-thumb">
                                            {productImageUrl(p) ? <img src={productImageUrl(p)!} alt="" /> : <ProductPlaceholderIcon style={{ width: 22, height: 22 }} />}
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                            <p className="inv-stock-row__name">{p.name}</p>
                                            <p className="inv-stock-row__sku">reorder at {thresholdFor(p, storeSettings)}</p>
                                        </div>
                                    </div>
                                    <span className={`inv-stock-pill ${out ? 'inv-stock-pill--out' : 'inv-stock-pill--low'}`}>
                                        {out ? 'Out' : `${stock} left`}
                                    </span>
                                </div>
                            );
                        })}
                        {lowStockItems.length > SHOW && (
                            <button type="button" className="crm-link" style={{ padding: '12px 16px' }} onClick={() => setShowAll(v => !v)}>
                                {showAll ? 'Show fewer' : `Show all ${lowStockItems.length} running low`}
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div className="crm-panel">
                <div className="crm-panel__head"><h3 className="crm-panel__title">Recent stock movements</h3></div>
                {activity.length === 0 ? (
                    <div className="crm-empty" style={{ padding: '32px 16px' }}>
                        <Icon name="history" size={32} />
                        <p className="crm-empty__text">Sales and deliveries will show here.</p>
                    </div>
                ) : (
                    <div className="crm-activity">
                        {activity.slice(0, 8).map(a => (
                            <div key={a.id} className="crm-activity__row" style={{ cursor: 'default' }}>
                                <div className="crm-activity__body">
                                    <p className="crm-activity__name">{a.name}</p>
                                    <p className="crm-activity__meta">{a.reason} · {a.who} · {timeAgo(a.ts)}</p>
                                </div>
                                <p className={`inv-delta ${a.kind === 'in' ? 'inv-delta--in' : 'inv-delta--out'}`}>
                                    {a.delta > 0 ? '+' : ''}{a.delta}
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </main>
    );
};

const TONES = { bad: 'var(--c-error, #dc2626)', warn: 'var(--c-warning, #b45309)', neutral: 'var(--c-on-surface-variant, #64748b)' } as const;

const TodoRow: React.FC<{ icon: string; tone: keyof typeof TONES; title: string; meta: string; action: string; onClick?: () => void }> = ({ icon, tone, title, meta, action, onClick }) => (
    <div className="inv-stock-row">
        <div className="inv-stock-row__left">
            <span className="inv-thumb" style={{ color: TONES[tone] }}><Icon name={icon} size={22} /></span>
            <div style={{ minWidth: 0 }}>
                <p className="inv-stock-row__name">{title}</p>
                <p className="inv-stock-row__sku">{meta}</p>
            </div>
        </div>
        {onClick && <button type="button" className="crm-link" onClick={onClick}>{action}</button>}
    </div>
);

export default InventoryDashboard;
