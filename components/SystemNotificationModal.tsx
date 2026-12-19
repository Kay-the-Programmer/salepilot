import React from 'react';
import Modal from './ui/Modal';
import { BROADCAST_PRIORITIES, BroadcastPriority } from '../utils/broadcasts';

interface SystemNotificationModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    date: string;
    priority?: BroadcastPriority;
    onAcknowledge: () => void;
}

const SystemNotificationModal: React.FC<SystemNotificationModalProps> = ({
    isOpen,
    title,
    message,
    date,
    priority = 'info',
    onAcknowledge,
}) => {
    const look = BROADCAST_PRIORITIES[priority];
    return (
        <Modal
            open={isOpen}
            onClose={() => { /* Must be acknowledged: no dismiss on backdrop/Esc */ }}
            closeOnBackdrop={false}
            closeOnEsc={false}
            size="md"
            className={`p-6 border-t-4 ${priority === 'urgent' ? 'border-t-danger' : 'border-t-sp-green'}`}
            zIndexClass="z-[300]"
            ariaLabel={title}
        >
            <div className="flex items-start gap-4 min-h-0">
                <div className={`p-3 rounded-xl shrink-0 flex ${look.tone}`}>
                    <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 28 }}>{look.icon}</span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col">
                    {/* Focus starts on the heading, not the button: a barcode
                        scanner ends in Enter and would dismiss it unread. */}
                    <h3 tabIndex={-1} data-autofocus style={{ outline: 'none', boxShadow: 'none' }} className="text-xl font-extrabold tracking-tight text-brand-text break-words">
                        {title}
                    </h3>
                    <div className="mt-1 flex items-center gap-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${look.tone}`}>
                            {look.label}
                        </span>
                        <span className="text-xs text-brand-text-muted">
                            {new Date(date).toLocaleDateString('en-ZM', { dateStyle: 'medium' })}
                        </span>
                    </div>
                    {/* Scrolls by itself, so a long message cannot push the
                        button off the screen. */}
                    <p className="mt-4 max-h-[50vh] overflow-y-auto text-sm text-brand-text-muted whitespace-pre-wrap break-words leading-relaxed">
                        {message}
                    </p>
                </div>
            </div>

            <div className="mt-6 flex justify-end shrink-0">
                <button
                    type="button"
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-sp-amber text-white text-sm font-bold hover:bg-sp-green-dark transition-all active:scale-95"
                    onClick={onAcknowledge}
                >
                    Got it
                </button>
            </div>
        </Modal>
    );
};

export default SystemNotificationModal;
