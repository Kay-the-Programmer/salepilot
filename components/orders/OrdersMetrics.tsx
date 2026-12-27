import React from 'react';
import { StatCard, StatGrid } from '../ui/StatCard';
import { StoreSettings } from '../../types';
import { formatMetric, MetricsResponse } from '../../services/metrics';
import ListGridToggle from '../ui/ListGridToggle';

interface OrdersMetricsProps {
    /** Null until they load, and money is left out for whoever may not see it. */
    figures: MetricsResponse | null;
    storeSettings: StoreSettings;
    viewMode: 'grid' | 'list';
    setViewMode: (mode: 'grid' | 'list') => void;
}

const CARDS = [
    { key: 'online_orders', icon: 'shopping_cart' },
    { key: 'online_pending', icon: 'schedule' },
    { key: 'online_value', icon: 'payments' },
    { key: 'online_average', icon: 'analytics' },
];

const OrdersMetrics: React.FC<OrdersMetricsProps> = ({
    figures,
    storeSettings,
    viewMode,
    setViewMode
}) => {
    const shown = CARDS.flatMap(({ key, icon }) => {
        const m = figures?.metrics[key];
        return m ? [{ icon, m }] : [];
    });
    return (
        <div className="px-4 sm:px-6 pt-3">
            {shown.length > 0 && <StatGrid cols={4} label="Order figures">
                {shown.map(({ icon, m }) => (
                    <StatCard key={m.key} icon={icon} label={m.label} value={formatMetric(m, storeSettings)} note={m.note} />
                ))}
            </StatGrid>}
            <div className="hidden md:flex justify-end mb-3">
                <ListGridToggle viewMode={viewMode} onViewModeChange={setViewMode} />
            </div>
        </div>
    );
};

export default OrdersMetrics;
