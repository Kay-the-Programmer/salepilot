import React from 'react';
import { StatCard, StatGrid } from '../ui/StatCard';
import { StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import ListGridToggle from '../ui/ListGridToggle';

interface OrdersMetricsProps {
    stats: {
        total: number;
        pending: number;
        revenue: number;
        avgOrderValue: number;
    };
    storeSettings: StoreSettings;
    viewMode: 'grid' | 'list';
    setViewMode: (mode: 'grid' | 'list') => void;
}

const OrdersMetrics: React.FC<OrdersMetricsProps> = ({
    stats,
    storeSettings,
    viewMode,
    setViewMode
}) => {
    return (
        <div className="px-4 sm:px-6 pt-3">
            <StatGrid cols={4} label="Order figures">
                <StatCard icon="shopping_cart" label="Orders" value={stats.total} />
                <StatCard icon="schedule" label="Pending" value={stats.pending} />
                <StatCard icon="payments" label="Order value" value={formatCurrency(stats.revenue, storeSettings)} />
                <StatCard icon="analytics" label="Average order" value={formatCurrency(stats.avgOrderValue, storeSettings)} />
            </StatGrid>
            <div className="hidden md:flex justify-end mb-3">
                <ListGridToggle viewMode={viewMode} onViewModeChange={setViewMode} />
            </div>
        </div>
    );
};

export default OrdersMetrics;
