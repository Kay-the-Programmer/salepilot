import React from 'react';
import { Product, User, StoreSettings } from '../../types';
import { useGuardedAction } from '../../hooks/useGuardedAction';
import { asNumber } from '../inventory/stockStatus';
import { api } from '@/services/api';
import { BellAlertIcon } from '../icons';
import { Modal } from '../ui/Modal';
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

    if (!product) return null;

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            size="sm"
            zIndexClass="z-[200]"
            title="Low stock"
            icon={<BellAlertIcon className="w-5 h-5 text-warning" />}
            disabled={sending}
            sheet
        >
            <div className="px-6 py-5 space-y-4">
                <p className="text-sm text-brand-text">
                    Tell whoever buys the stock that{' '}
                    <span className="font-bold">{product.name}</span> is running out.
                </p>
                <ProductSummaryCard
                    product={product}
                    badge={<>
                        {/* Amber as TEXT has to go darker in light and lighter in
                            dark; the raw --color-warning token is a fill, and on
                            its own tint it reads at about 2:1 either way. */}
                        <span className="text-xs font-bold text-amber-700 dark:text-amber-200 bg-amber-50 dark:bg-amber-400/15 px-2 py-0.5 rounded-full">
                            {stockCount} left
                        </span>
                        <span className="text-xs text-brand-text-muted">
                            Reorder at {product.reorderPoint || storeSettings.lowStockThreshold}
                        </span>
                    </>}
                />
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-brand-border bg-surface-variant/40">
                <button type="button" className="v2-btn v2-btn--ghost" onClick={onClose} disabled={sending}>
                    Cancel
                </button>
                <button type="button" className="v2-btn v2-btn--primary" onClick={handleSendAlert} disabled={sending}>
                    {sending ? 'Sending…' : 'Send alert'}
                </button>
            </div>
        </Modal>
    );
};

export default LowStockAlertModal;
