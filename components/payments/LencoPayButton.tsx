import React, { useEffect, useRef, useState } from 'react';
import { useToast } from '../../contexts/ToastContext';

interface LencoPayProps {
    amount: number;
    email: string;
    currency?: string;
    reference?: string; // New prop
    merchantPublicKey?: string; // New prop for Direct Settlement
    paymentChannel?: 'card' | 'mobile-money'; // New prop
    customerDetails?: {
        firstName?: string;
        lastName?: string;
        phone?: string;
    };
    onSuccess: (response: any) => void;
    onClose?: () => void;
    onConfirmationPending?: (response?: any) => void;
    children?: React.ReactNode;
    className?: string;
}

declare global {
    interface Window {
        LencoPay: any;
    }
}

const LencoPayButton: React.FC<LencoPayProps> = ({
    amount,
    email,
    currency,
    reference: providedReference,
    merchantPublicKey,
    paymentChannel = 'mobile-money',
    customerDetails,
    onSuccess,
    onClose,
    onConfirmationPending,
    children,
    className,
}) => {
    const { showToast } = useToast();
    const [isScriptLoaded, setIsScriptLoaded] = useState(false);
    const [isInternalProcessing, setIsInternalProcessing] = useState(false);
    /** Re-entrancy guard for `handlePayment` — see the comment there. */
    const payingRef = useRef(false);

    useEffect(() => {
        // ... (existing script loading logic remains same)
        const scriptId = 'lenco-script';
        const checkAndEnable = () => {
            if (window.LencoPay) {
                setIsScriptLoaded(true);
                return true;
            }
            return false;
        };
        if (document.getElementById(scriptId)) {
            if (!checkAndEnable()) {
                const interval = setInterval(() => {
                    if (checkAndEnable()) clearInterval(interval);
                }, 500);
                setTimeout(() => clearInterval(interval), 5000);
            }
            return;
        }
        const script = document.createElement('script');
        script.id = scriptId;
        const isProd = import.meta.env.PROD;
        script.src = isProd
            ? 'https://pay.lenco.co/js/v1/inline.js'
            : 'https://pay.sandbox.lenco.co/js/v1/inline.js';
        script.async = true;
        script.onload = () => setTimeout(checkAndEnable, 100);
        document.body.appendChild(script);
    }, []);

    const handlePayment = async () => {
        // A ref, not `isInternalProcessing`: that only disables the button on
        // the next render, and the popup path below never raised it at all.
        if (payingRef.current) return;
        payingRef.current = true;
        try {
            await startPayment();
        } finally {
            payingRef.current = false;
        }
    };

    const startPayment = async () => {
        console.log('Proceed with Lenco clicked', { paymentChannel, providedReference });

        // Use merchant key if provided, otherwise fallback to env
        const publicKey = merchantPublicKey || import.meta.env.VITE_LENCO_PUBLIC_KEY;
        // If it's a merchant key, we MUST generate a client-side reference because our backend won't know about this transaction
        const reference = providedReference || (merchantPublicKey ? `SP-${Date.now()}` : 'ref-' + Date.now());

        if (!publicKey) {
            console.error('Lenco Public Key is missing');
            showToast('Card and mobile money payments aren’t set up yet. Ask the shop owner to finish setup in Settings.', 'error');
            return;
        }

        // 1. If it's Mobile Money and we have a reference, let's try direct charge via backend first
        // This avoids the Lenco popup if a reference was already generated server-side
        // CRITICAL: We SKIP this if using a Merchant Key because our backend cannot authorize charges for their account!
        if (!merchantPublicKey && paymentChannel === 'mobile-money' && providedReference && customerDetails?.phone) {
            setIsInternalProcessing(true);
            try {
                const { api } = await import('@/services/api');

                // Determine operator
                let operator = 'airtel';
                const phone = customerDetails.phone;
                if (phone.startsWith('096') || phone.startsWith('076') || phone.startsWith('26096') || phone.startsWith('26076')) {
                    operator = 'mtn';
                }

                const result = await api.post<any>('/payments/lenco/charge-mobile-money', {
                    amount,
                    reference,
                    phone: customerDetails.phone,
                    operator
                });

                if (result.status) {
                    console.log('Direct mobile money charge successful:', result);
                    if (onConfirmationPending) {
                        onConfirmationPending({ reference });
                    }
                    setIsInternalProcessing(false);
                    return; // Exit early, no need for popup
                } else {
                    console.warn('Direct charge failed, falling back to Lenco popup:', result.message);
                }
            } catch (err) {
                console.error('Failed to trigger direct charge, falling back to popup:', err);
            } finally {
                setIsInternalProcessing(false);
            }
        }

        // 2. Fallback to Lenco Popup (or use it for Card)
        if (!isScriptLoaded || !window.LencoPay) {
            console.error('Lenco SDK not ready');
            return;
        }

        const safeCustomer = {
            firstName: customerDetails?.firstName || 'Guest',
            lastName: customerDetails?.lastName || 'User',
            phone: customerDetails?.phone || '',
        };

        const payload = {
            key: publicKey,
            reference: reference,
            email: email,
            amount: amount,
            currency: currency,
            channels: [paymentChannel],
            customer: safeCustomer,
        };

        // `getPaid` returns as soon as the popup is up, so the guard has to be
        // held until Lenco says how it went — otherwise it releases while the
        // customer is still looking at the prompt.
        setIsInternalProcessing(true);
        await new Promise<void>((resolve) => {
            let settled = false;
            const done = () => { if (!settled) { settled = true; resolve(); } };
            try {
                window.LencoPay.getPaid({
                    ...payload,
                    onSuccess: (response: any) => {
                        console.log('Lenco success:', response);
                        done();
                        onSuccess(response);
                    },
                    onClose: () => {
                        done();
                        if (onClose) onClose();
                    },
                    onConfirmationPending: () => {
                        done();
                        if (onConfirmationPending) {
                            onConfirmationPending({ reference });
                        }
                    },
                });
            } catch (err) {
                console.error('Error invoking LencoPay:', err);
                done();
            }
        });
        setIsInternalProcessing(false);
    };

    return (
        <button
            onClick={handlePayment}
            disabled={!isScriptLoaded || isInternalProcessing}
            className={className || "bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"}
        >
            {isInternalProcessing ? (
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Processing...</span>
                </div>
            ) : (
                children || "Pay with Lenco"
            )}
        </button>
    );
};

export default LencoPayButton;
