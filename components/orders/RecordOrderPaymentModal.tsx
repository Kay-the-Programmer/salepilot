import React from 'react';
import { Sale, Payment, StoreSettings } from '../../types';
import { paymentMethodsOf } from '../../utils/currency';
import { owedOnSale } from '../accounting/settlement';
import UnifiedRecordPaymentModal from '../accounting/UnifiedRecordPaymentModal';

interface RecordOrderPaymentModalProps {
    isOpen: boolean;
    onClose: () => void;
    order: Sale;
    onSave: (order: Sale, payment: Omit<Payment, 'id'>) => void;
    storeSettings: StoreSettings;
}

/**
 * Take a payment against an order.
 *
 * This was 178 lines of its own — the same four fields, the same "default to
 * the balance", the same submit — written again because the books' modal
 * said "Invoice" in one place. The copies had drifted where it counts:
 *
 *  - It read `storeSettings.paymentMethods?.[0]` directly rather than through
 *    `paymentMethodsOf`, so a store that had never configured its tenders got
 *    an empty method and saved a payment with no way to say how it was paid.
 *  - It allowed a penny more overpayment than the books did (0.01 against
 *    0.001), so the same figure was accepted here and refused there.
 *  - Its only complaint was "Invalid payment amount.", where the books' modal
 *    names the amount still due.
 *  - It had no "Pay full" shortcut, which is the common case.
 *
 * So it is the one modal now, and this adapts the order to it. The file stays
 * because the Orders page speaks in orders and payments, not invoice ids.
 */
const RecordOrderPaymentModal: React.FC<RecordOrderPaymentModalProps> = ({
    isOpen, onClose, order, onSave, storeSettings,
}) => {
    const balanceDue = owedOnSale(order);

    return (
        <UnifiedRecordPaymentModal
            isOpen={isOpen}
            onClose={onClose}
            documentLabel="Order"
            invoiceId={order.transactionId}
            invoiceNumber={`#${String(order.transactionId).slice(-6)}`}
            balanceDue={balanceDue}
            customerOrSupplierName={order.customerName}
            paymentMethods={paymentMethodsOf(storeSettings)}
            onSave={(_id, payment) => onSave(order, payment)}
            storeSettings={storeSettings}
        />
    );
};

export default RecordOrderPaymentModal;
