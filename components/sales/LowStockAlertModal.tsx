import React from 'react';
import { Product, User, StoreSettings } from '../../types';
import { useGuardedAction } from '../../hooks/useGuardedAction';
import { asNumber } from '../inventory/stockStatus';
import { api } from '@/services/api';
import { BellAlertIcon } from '../icons';
import { useToast } from '../../contexts/ToastContext';
import ProductSummaryCard from './ProductSummaryCard';

interface LowStockAlertModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Null whenever no product is in hand — the dialog stays mounted. */
    product: Product | null;
    user: User;
    storeSettings: StoreSettings;
}

const LowStockAlertModal: React.FC<LowStockAlertModalProps> = ({
    isOpen,
    onClose,
    product,
    user,
    storeSettings
}) => {
    const { showToast } = useToast();

    // `product` is null whenever the till has no product in hand, which is
    // most of the time — this dialog stays mounted on /pos and is shown by a
    // flag. So nothing above the guard below may dereference it: reading
    // `product.stock` here is what broke the whole POS screen on arrival.
    const stockCount = asNumber(product?.stock);

    // Guarded: the button had no busy state at all, so two taps sent the admin
    // two identical restock alerts.
    //
    // Declared above the `isOpen` guard below, with the other hooks. Hooks
    // have to run in the same order on every render, and a hook placed under
    // an early return runs only while the dialog is open — which React
    // rejects outright the moment it opens.
    const [handleSendAlert, sending] = useGuardedAction(async () => {
        if (!product) return;
        try {
            await api.post('/notifications/low-stock', {
                productId: product.id,
                productName: product.name,
                currentStock: stockCount,
                reorderPoint: product.reorderPoint || storeSettings.lowStockThreshold,
                requestedBy: user.email || user.name,
                storeId: user.currentStoreId
            });
            showToast(`Admin notified about low stock for "${product.name}"`, 'success');
            onClose();
        } catch (error) {
            console.error('Failed to send low stock notification:', error);
            showToast('Failed to send notification. Please try again.', 'error');
        }
    });

    if (!isOpen || !product) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in">
            <div className="liquid-glass-card rounded-[2rem] max-w-md w-full mx-4 overflow-hidden animate-scale-up">
                {/* Header */}
                <div className="bg-gradient-to-r from-amber-50 to-orange-50 px-6 py-5 border-b border-amber-100">
                    <div className="flex items-center gap-3">
                        <div className="p-3 bg-amber-500 rounded-xl shadow-lg">
                            <BellAlertIcon className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-900">Low Stock Alert</h3>
                            <p className="text-xs text-slate-600 mt-0.5">Notify admin to restock</p>
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="p-6">
                    <div className="mb-4">
                        <p className="text-slate-700 font-medium mb-2">
                            Send a notification to admin about low stock for:
                        </p>
                        <p className="text-sm text-slate-500 mb-4">
                            The admin will be notified to reorder "<span className="font-bold text-slate-900">{product.name}</span>".
                        </p>
                    </div>

                    {/* Product Info Card */}
                    <ProductSummaryCard
                        product={product}
                        badge={<>
                            <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                                {stockCount} left
                            </span>
                            <span className="text-xs text-slate-500">
                                Reorder at: {product.reorderPoint || storeSettings.lowStockThreshold}
                            </span>
                        </>}
                    />
                </div>

                {/* Footer */}
                <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 px-4 py-2.5 text-sm font-bold text-slate-700 bg-white border-2 border-slate-200 rounded-xl hover:bg-slate-50 transition-all duration-200 active:scale-95 transition-all duration-300"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSendAlert}
                        disabled={sending}
                        className="flex-1 px-4 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-amber-500 to-orange-600 rounded-xl hover:shadow-lg transition-all duration-200 disabled:opacity-60"
                    >
                        {sending ? 'Sending…' : 'Send Alert'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default LowStockAlertModal;
