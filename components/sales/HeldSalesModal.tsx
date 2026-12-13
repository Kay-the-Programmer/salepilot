import React from 'react';
import { CartItem, StoreSettings } from '@/types';
import { formatCurrency } from '@/utils/currency';
import { Modal } from '../ui/Modal';
import PosIcon from './PosIcon';

interface HeldSalesModalProps {
    isOpen: boolean;
    onClose: () => void;
    heldSales: CartItem[][];
    onRecallSale: (index: number) => void;
    storeSettings: StoreSettings;
}

/**
 * The stack of sales parked on this till, and one tap to bring one back.
 *
 * Built on the shared dialog and the till's own `.heldcard` row — the same row
 * the cart shows when the till is idle, so a held sale looks the same wherever
 * it is listed, in either theme. It used to be a glass card painted in fixed
 * slate, which in dark mode left the figures washed out and the chips light
 * grey on light grey.
 */
const HeldSalesModal: React.FC<HeldSalesModalProps> = ({
    isOpen,
    onClose,
    heldSales,
    onRecallSale,
    storeSettings
}) => (
    <Modal
        open={isOpen}
        onClose={onClose}
        size="md"
        zIndexClass="z-[200]"
        title={`Held sales${heldSales.length ? ` (${heldSales.length})` : ''}`}
        icon={<PosIcon name="pause_circle" size={20} fill={1} />}
        sheet
    >
        <div className="px-4 sm:px-6 py-5 overflow-y-auto">
            {heldSales.length === 0 ? (
                <div className="sale__empty" style={{ padding: '2.5rem 0' }}>
                    <PosIcon name="pause_circle" size={40} />
                    <p>No held sales</p>
                    <p style={{ marginTop: 4 }}>
                        Park a sale with Hold on the cart, and it waits here until you bring it back.
                    </p>
                </div>
            ) : (
                <div className="flex flex-col gap-2">
                    {heldSales.map((heldCart, index) => {
                        const total = heldCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
                        const units = heldCart.reduce((sum, item) => sum + item.quantity, 0);
                        return (
                            <div className="heldcard" key={index}>
                                <div className="heldcard__info">
                                    <span className="heldcard__title">Held #{index + 1}</span>
                                    <span className="heldcard__sub tnum">
                                        {units} {units === 1 ? 'item' : 'items'} · {formatCurrency(total, storeSettings)}
                                    </span>
                                    <span className="heldcard__sub heldcard__sub--preview">
                                        {heldCart.slice(0, 3).map(i => `${i.quantity}× ${i.name}`).join(', ')}
                                        {heldCart.length > 3 ? ` +${heldCart.length - 3} more` : ''}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    className="v2-btn v2-btn--secondary"
                                    onClick={() => { onRecallSale(index); onClose(); }}
                                >
                                    <PosIcon name="restore" size={18} /> Recall
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    </Modal>
);

export default HeldSalesModal;
