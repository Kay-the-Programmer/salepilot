import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useOptionalNotifications } from '../contexts/NotificationContext';
import { BROADCAST_PRIORITIES, broadcastPriority, nextBroadcast } from '../utils/broadcasts';
import SystemNotificationModal from './SystemNotificationModal';

/**
 * Broadcasts from the Super Admin, wherever the person happens to be.
 *
 * NotificationProvider mounts this, so every app has it. It used to be mounted
 * screen by screen and had ended up on two of them, the user guide and support,
 * so shops never saw a broadcast.
 *
 * The till is the exception: only an urgent one may interrupt a sale. The rest
 * wait in `BroadcastStrip`, above the till.
 */
const PriorityNotificationModal: React.FC = () => {
    const ctx = useOptionalNotifications();
    const onTill = useLocation().pathname.split('/')[1] === 'pos';
    const current = ctx ? nextBroadcast(ctx.notifications) : null;
    if (!ctx || !current) return null;
    const priority = broadcastPriority(current);
    if (onTill && priority !== 'urgent') return null;

    return (
        <SystemNotificationModal
            key={current.id}
            isOpen
            title={current.title}
            message={current.message}
            date={current.createdAt}
            priority={priority}
            onAcknowledge={() => { void ctx.markAsRead(current.id); }}
        />
    );
};

/** One line above the till: there is a message, read it when the customer has gone. */
export const BroadcastStrip: React.FC = () => {
    const ctx = useOptionalNotifications();
    const [openId, setOpenId] = useState<string | null>(null);
    const current = ctx ? nextBroadcast(ctx.notifications) : null;
    if (!ctx || !current) return null;
    const priority = broadcastPriority(current);
    if (priority === 'urgent') return null; // the dialog has it
    const look = BROADCAST_PRIORITIES[priority];

    return (
        <>
            <button
                type="button"
                onClick={() => setOpenId(current.id)}
                className={`shrink-0 w-full min-h-[44px] px-4 py-2 flex items-center gap-3 text-left ${look.tone}`}
            >
                <span className="material-symbols-outlined shrink-0" aria-hidden="true" style={{ fontSize: 20 }}>{look.icon}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{look.label}: {current.title}</span>
                <span className="shrink-0 text-sm font-bold underline underline-offset-2">Read</span>
            </button>
            <SystemNotificationModal
                isOpen={openId === current.id}
                title={current.title}
                message={current.message}
                date={current.createdAt}
                priority={priority}
                onAcknowledge={() => { setOpenId(null); void ctx.markAsRead(current.id); }}
            />
        </>
    );
};

export default PriorityNotificationModal;
