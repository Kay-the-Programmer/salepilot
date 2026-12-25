import React from 'react';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { StatCard, StatGrid } from '../ui/StatCard';
import { formatMoney } from '../crm/crmModel';
import { DashboardOverview, DashRange } from './dashboardModel';
import PeriodPicker from './PeriodPicker';

interface BizProductsProps {
    overview: DashboardOverview;
    storeSettings?: StoreSettings | null;
    range: DashRange;
    onRange: (r: DashRange) => void;
    onInventory: () => void;
    /** Open the stock list already narrowed to what a count counted. */
    onStockList?: (filter: 'low' | 'out') => void;
}

export const BizProducts: React.FC<BizProductsProps> = ({ overview, storeSettings, range, onRange, onInventory, onStockList }) => {
    const maxRev = overview.topProducts[0]?.revenue || 1;
    const alerts = overview.lowStockCount + overview.outOfStockCount;

    return (
        <main className="crm-main crm-section-fade dash-sales dash-products">
            <div className="crm-pagehead dash-sales__head">
                <div>
                    <p className="crm-pagehead__eyebrow">Products · {overview.rangeLabel}</p>
                    <h2 className="crm-pagehead__title">Product Insights</h2>
                    <p className="crm-pagehead__sub">Best sellers and stock health at a glance.</p>
                </div>
                <PeriodPicker range={range} onRange={onRange} />
            </div>

            {/* Stock health strip */}
            <StatGrid cols={3} label="Stock figures">
                <StatCard icon="inventory" label="Low stock" value={overview.lowStockCount.toLocaleString()} tone={overview.lowStockCount > 0 ? 'warn' : 'neutral'}
                    onClick={() => (onStockList ? onStockList('low') : onInventory())} hint="Open the list" />
                <StatCard icon="production_quantity_limits" label="Out of stock" value={overview.outOfStockCount.toLocaleString()} tone={overview.outOfStockCount > 0 ? 'danger' : 'neutral'}
                    onClick={() => (onStockList ? onStockList('out') : onInventory())} hint="Open the list" />
                <StatCard icon="sell" label="Units sold (top 5)" value={overview.topProducts.reduce((n, p) => n + p.units, 0).toLocaleString()} />
            </StatGrid>

            <section className="crm-panel">
                <div className="crm-panel__head">
                    <div>
                        <h3 className="crm-panel__title">Top Selling Products</h3>
                        <p className="crm-panel__sub">Ranked by revenue this period</p>
                    </div>
                    <button className="crm-link" type="button" onClick={onInventory}>Manage inventory</button>
                </div>
                {overview.topProducts.length === 0 ? (
                    <div className="crm-empty" style={{ padding: '48px 16px' }}>
                        <Icon name="inventory_2" size={36} />
                        <p className="crm-empty__text">No product sales recorded in this period yet.</p>
                    </div>
                ) : (
                    <div className="dash-ranklist">
                        {overview.topProducts.map((p, i) => (
                            <div className="dash-rank" key={p.id}>
                                <span className="dash-rank__no">{i + 1}</span>
                                <span className="dash-product__art">
                                    {p.image ? <img src={p.image} alt={p.name} /> : <Icon name="inventory_2" size={22} />}
                                </span>
                                <div className="dash-rank__main">
                                    <p className="dash-product__name">{p.name}</p>
                                    <div className="dash-rank__track">
                                        <div className="dash-rank__fill" style={{ width: `${Math.max(6, (p.revenue / maxRev) * 100)}%` }} />
                                    </div>
                                    <p className="dash-product__meta">{p.units.toLocaleString()} units sold</p>
                                </div>
                                <div className="dash-product__right">
                                    <p className="dash-product__rev">{formatMoney(p.revenue, storeSettings)}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {alerts > 0 && (
                <div className="crm-spotlight" style={{ marginTop: 16 }}>
                    <div>
                        <p className="crm-spotlight__label">Stock needs attention</p>
                        <p className="crm-spotlight__text">{alerts} item{alerts === 1 ? '' : 's'} low or out of stock — restock to avoid missed sales.</p>
                    </div>
                    <button className="crm-spotlight__btn" type="button" aria-label="Manage inventory" onClick={onInventory}>
                        <Icon name="arrow_forward" size={22} />
                    </button>
                </div>
            )}
        </main>
    );
};

export default BizProducts;
