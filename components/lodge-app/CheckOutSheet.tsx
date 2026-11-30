import React, { useMemo, useState } from 'react';
import { Payment, Sale, StoreSettings, User } from '../../types';
import { api } from '../../services/api';
import { paymentMethodsOf, isCashMethod } from '../../utils/currency';
import { useToast } from '../../contexts/ToastContext';
import { checkOutBooking, lodgeErrorMessage, updateBooking } from '../../services/lodge';
import { Field, Sheet, StepPicker } from '../standalone/AppKit';
import {
    addDays,
    chargeForStay,
    lodgeMoney,
    nightsBetween,
    stayCartLine,
    stayLabel,
    type LodgeBooking,
    type LodgeRoom,
} from './lodgeModel';

interface CheckOutSheetProps {
    booking: LodgeBooking;
    room?: LodgeRoom;
    user: User;
    storeSettings: StoreSettings | null;
    onClose: () => void;
    /** Called once the stay is settled and closed, so the app can refetch. */
    onDone: (booking: LodgeBooking, sale: Sale) => void;
}

/**
 * Check out and charge — the only place in this app where money moves.
 *
 * Two taps, like the till: pick a tender, press the one orange button. The
 * sequence is deliberately the same as settling an open bill:
 *
 *      POST /sales   →   POST /lodge/bookings/:id/check-out { saleId }
 *
 * The sale goes FIRST and the booking is closed against it, because `POST
 * /sales` is the one authority on totals, tax, COGS, the journal, the till stamp
 * and loyalty. If the close call fails the stay is still checked in and can be
 * closed again — whereas a sale posted twice has charged a guest twice.
 *
 * Nothing here queues offline. A booking is shared state and a guest standing at
 * the desk needs a real answer, so a lost connection fails loudly rather than
 * promising a receipt that does not exist yet.
 */
export const CheckOutSheet: React.FC<CheckOutSheetProps> = ({
    booking, room, user, storeSettings, onClose, onDone,
}) => {
    const { showToast } = useToast();

    // What was actually slept. A guest who stayed on gets the extra night added
    // here, and the booking's departure date is corrected to match before it is
    // settled — otherwise the sale and the stay would disagree about the nights.
    const bookedNights = nightsBetween(booking.checkIn, booking.checkOut);
    const [nights, setNights] = useState(Math.max(1, bookedNights));
    const [tender, setTender] = useState<string | null>(null);
    const [cashGiven, setCashGiven] = useState('');
    const [busy, setBusy] = useState(false);

    const tenders = useMemo(() => paymentMethodsOf(storeSettings), [storeSettings]);
    const charge = useMemo(
        () => chargeForStay(booking, storeSettings, 'standard', nights),
        [booking, storeSettings, nights],
    );

    const cashSelected = !!tender && isCashMethod(tender, storeSettings);
    const given = Number.parseFloat(cashGiven);
    const change = cashSelected && Number.isFinite(given) ? given - charge.total : 0;
    const shortOfCash = cashSelected && Number.isFinite(given) && given < charge.total;

    const settle = async () => {
        if (!tender || busy) return;
        if (shortOfCash) { showToast('That is less than the bill comes to.', 'warning'); return; }
        setBusy(true);
        try {
            // Correct the stay's dates first, if the guest slept a different
            // number of nights than was booked. Done before the money so the
            // booking the sale is filed against is the stay that happened.
            let settling = booking;
            if (nights !== bookedNights) {
                settling = await updateBooking(booking.id, { checkOut: addDays(booking.checkIn, nights) });
            }

            const line = stayCartLine(settling, room?.roomType || 'Room', nights);
            const timestamp = new Date().toISOString();
            const sale: Partial<Sale> = {
                timestamp,
                cart: [{
                    productId: line.productId,
                    name: line.name,
                    // The server re-reads price, cost and tax class off the
                    // product; these travel only so the receipt reads right.
                    sku: '',
                    price: line.price,
                    quantity: line.quantity,
                    stock: 0,
                    trackStock: false,
                    returnedQuantity: 0,
                }],
                subtotal: charge.subtotal,
                tax: charge.tax,
                total: charge.total,
                discount: 0,
                refundStatus: 'none',
                paymentStatus: 'paid',
                amountPaid: charge.total,
                customerId: settling.customerId || undefined,
                customerName: settling.guestName,
                customerPhone: settling.guestPhone || undefined,
                attendedBy: user?.name,
                // Frozen onto the sale so the receipt and the sales history
                // still name the room and the guest once the stay is history.
                tabLabel: stayLabel(settling),
                cashReceived: cashSelected && Number.isFinite(given) ? given : undefined,
                changeDue: cashSelected && Number.isFinite(given) ? Math.max(0, change) : undefined,
                payments: [{
                    id: Date.now().toString(),
                    amount: charge.total,
                    method: tender,
                    date: timestamp,
                } as Payment],
            };

            // skipQueue: a stay must not settle into the offline queue. The
            // close call below needs a real sale id, and a queued sale has a
            // temporary one the server would rightly refuse.
            const posted = await api.post<Sale>('/sales', sale, { skipQueue: true });
            const saleId = (posted as any)?.transactionId;
            if (!saleId) throw new Error('The sale did not come back with a reference.');

            // The money is taken. From here the stay MUST be closed, so the
            // call is retried — and even if every attempt fails the guest has a
            // valid sale and the stay can be closed again by hand.
            let closed: LodgeBooking | null = null;
            for (let attempt = 0; attempt < 3 && !closed; attempt += 1) {
                try {
                    closed = await checkOutBooking(settling.id, saleId);
                } catch (err) {
                    if (attempt === 2) {
                        showToast(
                            `Charged ${lodgeMoney(charge.total, storeSettings)} for ${settling.roomName}, but the stay could not be closed. `
                            + `Check it out again — sale ${saleId}.`,
                            'error',
                            { duration: 12000 },
                        );
                    } else {
                        await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
                    }
                }
            }

            showToast(
                cashSelected && change > 0
                    ? `Checked out. Change ${lodgeMoney(change, storeSettings)}.`
                    : 'Checked out and charged.',
                'success',
            );
            onDone(closed ?? { ...settling, status: 'checked_out', saleId }, posted);
        } catch (err: any) {
            showToast(lodgeErrorMessage(err, 'Could not take the payment. Nothing has been charged.'), 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Sheet
            title={`Check out ${booking.roomName}`}
            subtitle={`${booking.guestName} · arrived ${booking.checkIn}`}
            onClose={onClose}
            footer={(
                <>
                    <button
                        type="button"
                        className="ak-btn-pay"
                        onClick={settle}
                        disabled={!tender || busy || shortOfCash}
                    >
                        {busy
                            ? 'Charging…'
                            : tender
                                ? `Charge ${lodgeMoney(charge.total, storeSettings)} · ${tender}`
                                : `Pick how they are paying`}
                    </button>
                    <button type="button" className="ak-btn-ghost" onClick={onClose} disabled={busy}>
                        Not yet
                    </button>
                </>
            )}
        >
            {/* The bill first: the guest is standing there asking what it comes
                to, and that is the one figure this sheet exists to produce. */}
            <div className="ak-bill">
                <div className="ak-bill__line">
                    <span>{nights} night{nights === 1 ? '' : 's'} × {lodgeMoney(booking.rate, storeSettings)}</span>
                    <span>{lodgeMoney(charge.subtotal, storeSettings)}</span>
                </div>
                {charge.tax > 0 && (
                    <div className="ak-bill__line">
                        <span>Tax</span>
                        <span>{lodgeMoney(charge.tax, storeSettings)}</span>
                    </div>
                )}
                <div className="ak-bill__line is-total">
                    <span>To pay</span>
                    <span>{lodgeMoney(charge.total, storeSettings)}</span>
                </div>
            </div>

            {/* Nights are tapped, not typed — a guest who stayed on is the
                common correction and it should cost one tap. */}
            <div style={{ marginTop: 14 }}>
                <Field
                    label="Nights stayed"
                    wide
                    hint={nights !== bookedNights
                        ? `Booked for ${bookedNights}. The departure date will be corrected to `
                          + `${addDays(booking.checkIn, nights)}.`
                        : undefined}
                >
                    <StepPicker
                        ariaLabel="Nights stayed"
                        value={nights}
                        onChange={setNights}
                        steps={Array.from(new Set([1, 2, bookedNights, bookedNights + 1]))
                            .filter(n => n >= 1)
                            .sort((a, b) => a - b)
                            .slice(0, 4)}
                    />
                </Field>
            </div>

            <div style={{ marginTop: 16 }}>
                <span className="ak-label">How they are paying</span>
                <div className="ak-tenders" style={{ marginTop: 8 }}>
                    {tenders.map(method => (
                        <button
                            key={method.id}
                            type="button"
                            className={`ak-tender${tender === method.name ? ' is-on' : ''}`}
                            onClick={() => setTender(method.name)}
                            disabled={busy}
                        >
                            {method.name}
                        </button>
                    ))}
                </div>
            </div>

            {cashSelected && (
                <div style={{ marginTop: 14 }}>
                    <Field
                        label="Cash given (optional)"
                        wide
                        hint={Number.isFinite(given)
                            ? (shortOfCash
                                ? `Short by ${lodgeMoney(charge.total - given, storeSettings)}`
                                : `Change ${lodgeMoney(Math.max(0, change), storeSettings)}`)
                            : undefined}
                    >
                        <input
                            className="ak-input ak-input--num"
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            value={cashGiven}
                            onChange={e => setCashGiven(e.target.value)}
                            placeholder={String(charge.total)}
                        />
                    </Field>
                </div>
            )}
        </Sheet>
    );
};

export default CheckOutSheet;
