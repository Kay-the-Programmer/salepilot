import React, { useEffect, useState } from 'react';
import { notificationService } from '../../services/notificationService';

/**
 * "Alerts on this device", one switch at the top of the Notifications page.
 * It used to be a Settings section (with an Edit/Save card around a single
 * toggle); you decide what reaches your phone from where those alerts land.
 */
const PushToggleRow: React.FC = () => {
    const [on, setOn] = useState(false);
    const [busy, setBusy] = useState(true);

    useEffect(() => {
        let live = true;
        notificationService.getSubscriptionStatus()
            .then(s => { if (live) setOn(!!s); })
            .catch(() => {})
            .finally(() => { if (live) setBusy(false); });
        return () => { live = false; };
    }, []);

    const toggle = async () => {
        setBusy(true);
        try {
            if (on) { await notificationService.unsubscribeUser(); setOn(false); }
            else { const token = await notificationService.subscribeUser(); if (token) setOn(true); }
        } catch (e) {
            console.error('Toggle push notification failed:', e);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex items-center justify-between gap-3 m3-bg-surface-low border m3-border-outline-variant rounded-xl px-4 py-3 mb-5">
            <div className="min-w-0">
                <p className="text-sm font-semibold m3-text-on-surface">Alerts on this device</p>
                <p className="text-xs m3-text-on-surface-variant">Get a push alert here even when SalePilot is closed.</p>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label="Alerts on this device"
                onClick={toggle}
                disabled={busy}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-primary' : 'bg-surface-variant'} ${busy ? 'opacity-50 cursor-wait' : 'cursor-pointer'}`}
            >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
        </div>
    );
};

export default PushToggleRow;
