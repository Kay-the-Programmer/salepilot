import React from 'react';
import { Product } from '../../types';
import { Modal } from '../ui/Modal';
import PosIcon from './PosIcon';
import ProductSummaryCard from './ProductSummaryCard';

interface OutOfStockModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Null whenever no product is in hand — the dialog stays mounted. */
    product: Product | null;
}

/**
 * "You cannot sell this one." Built on the shared dialog so it is painted in
 * the app's tokens — it used to be a light gradient card with slate text,
 * which in dark mode was dark-on-dark — and so it gets the focus trap, Esc and
 * scroll lock every other dialog has.
 */
const OutOfStockModal: React.FC<OutOfStockModalProps> = ({ isOpen, onClose, product }) => {
    if (!product) return null;

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            size="sm"
            zIndexClass="z-[200]"
            title="Out of stock"
            icon={<PosIcon name="error" size={20} fill={1} className="text-danger" />}
            sheet
        >
            <div className="px-6 py-5 space-y-4">
                <p className="text-sm text-brand-text">
                    <span className="font-bold">{product.name}</span> has nothing left to sell.
                </p>
                <ProductSummaryCard
                    product={product}
                    badge={
                        <span className="text-xs font-bold text-danger bg-danger-muted px-2 py-0.5 rounded-full">
                            0 in stock
                        </span>
                    }
                />
                <p className="text-xs text-brand-text-muted">
                    Receive stock against a purchase order, or adjust the count in Inventory, and it
                    can be rung up again.
                </p>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-brand-border bg-surface-variant/40">
                <button type="button" className="v2-btn v2-btn--primary" onClick={onClose}>
                    Got it
                </button>
            </div>
        </Modal>
    );
};

export default OutOfStockModal;
