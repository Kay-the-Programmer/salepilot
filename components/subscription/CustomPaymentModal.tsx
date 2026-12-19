import React, { useState } from 'react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { formatMoneyByCode } from '../../utils/currency';
import {
    CreditCardIcon,
    DevicePhoneMobileIcon,
    ShieldCheckIcon,
} from '../icons';

interface CustomPaymentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (data: { method: 'card' | 'mobile-money', phoneNumber?: string }) => void;
    planName: string;
    amount: number;
    /** Referral credit the server will take off this payment. */
    credit?: number;
    currency: string;
    loading: boolean;
    onCancelTransaction?: () => void;
}

/**
 * Paying for a plan.
 *
 * The amount and one button — the rest is whatever that payment needs. It was
 * an indigo glass card in a product that is navy and orange, with every label
 * set in black uppercase letterspacing, a "256-bit SSL" badge and VISA /
 * MASTERCARD wordmarks typed out as text. None of that was the brand, and a
 * trust badge we drew ourselves is not evidence of anything; what a payer
 * actually needs is to see what they are about to be charged and which phone
 * the prompt is going to.
 *
 * Built on the shared dialog, so it is painted in the app's tokens (and reads
 * in dark mode), and so it gets the focus trap, Esc and scroll lock.
 */
const CustomPaymentModal: React.FC<CustomPaymentModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    planName,
    amount,
    credit = 0,
    currency,
    loading,
    onCancelTransaction
}) => {
    const [method, setMethod] = useState<'card' | 'mobile-money'>('mobile-money');
    const [phoneNumber, setPhoneNumber] = useState('');

    const applied = Math.min(credit, amount);
    const due = amount - applied;
    const price = formatMoneyByCode(due, currency);
    /** Nothing to collect, so there is no phone or card to ask for. */
    const covered = amount > 0 && due <= 0;

    const handleConfirm = () => {
        if (covered) { onConfirm({ method: 'card' }); return; }
        onConfirm({ method, phoneNumber: method === 'mobile-money' ? phoneNumber : undefined });
    };

    // A tender choice, not a poster: same height, same weight, the chosen one
    // outlined in the brand colour.
    const choice = (active: boolean) =>
        `flex items-center justify-center gap-2 h-12 rounded-xl border text-sm font-bold transition-colors ${active
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-brand-border bg-surface text-brand-text-muted hover:border-brand-text-muted'
        }`;

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            size="sm"
            zIndexClass="z-[100]"
            title="Payment"
            icon={<ShieldCheckIcon className="w-5 h-5 text-brand-text-muted" />}
            // Mid-transaction a stray tap outside must not abandon a prompt the
            // customer is answering on their phone; the explicit Cancel below
            // is the way out.
            closeOnBackdrop={!loading}
            closeOnEsc={!loading}
            sheet
        >
            <div className="px-6 py-5 space-y-5">
                {/* What is being charged */}
                <div>
                    <p className="text-sm text-brand-text-muted">{planName}</p>
                    <p className="text-3xl font-extrabold tracking-tight text-brand-text tnum">{price}</p>
                    {applied > 0 && (
                        <p className="mt-1 text-sm text-brand-text-muted">
                            {formatMoneyByCode(amount, currency)} less <span className="font-semibold text-success">{formatMoneyByCode(applied, currency)} referral credit</span>
                        </p>
                    )}
                </div>

                {!covered && <div className="space-y-2">
                    <span className="text-xs font-bold text-brand-text-muted">How are you paying?</span>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setMethod('mobile-money')} className={choice(method === 'mobile-money')}>
                            <DevicePhoneMobileIcon className="w-4 h-4" />
                            Mobile money
                        </button>
                        <button type="button" onClick={() => setMethod('card')} className={choice(method === 'card')}>
                            <CreditCardIcon className="w-4 h-4" />
                            Card
                        </button>
                    </div>
                </div>}

                {!covered && method === 'mobile-money' && (
                    <div className="space-y-2">
                        <label htmlFor="pay-phone" className="text-xs font-bold text-brand-text-muted">Phone number</label>
                        <div className="flex items-center h-12 rounded-xl border border-brand-border bg-surface focus-within:border-primary transition-colors">
                            <span className="pl-4 pr-2 text-sm font-semibold text-brand-text-muted">+260</span>
                            <input
                                id="pay-phone"
                                type="tel"
                                inputMode="numeric"
                                autoComplete="tel-national"
                                value={phoneNumber}
                                onChange={(e) => setPhoneNumber(e.target.value)}
                                placeholder="970000000"
                                data-autofocus
                                className="flex-1 min-w-0 h-full pr-4 bg-transparent border-0 outline-none text-sm font-semibold text-brand-text placeholder:text-brand-text-muted/60"
                            />
                        </div>
                        <p className="text-xs text-brand-text-muted">
                            A prompt goes to this phone. Keep it nearby to approve the payment.
                        </p>
                    </div>
                )}
            </div>

            <div className="px-6 py-5 border-t border-brand-border bg-surface-variant/40 space-y-2">
                <Button
                    onClick={handleConfirm}
                    disabled={loading || (!covered && method === 'mobile-money' && !phoneNumber)}
                    isLoading={loading}
                    loadingText="Waiting for approval…"
                    className="w-full h-12 text-base font-bold"
                >
                    {covered ? 'Pay with my credit' : `Pay ${price}`}
                </Button>

                {loading && onCancelTransaction && (
                    <button
                        type="button"
                        onClick={onCancelTransaction}
                        className="w-full py-2 text-center text-sm font-semibold text-brand-text-muted hover:text-danger transition-colors"
                    >
                        Cancel payment
                    </button>
                )}
            </div>
        </Modal>
    );
};

export default CustomPaymentModal;
