import React from 'react';
import { XMarkIcon } from '../icons';

/**
 * The bar a dialog opens with: an icon in a tinted square, a title, a line of
 * detail under it, and the close button.
 *
 * Three dialogs drew this identically — the sales invoice, the supplier
 * invoice and Record Payment — down to the 10×10 `bg-primary/10` square and
 * the 9×9 close button. Only the subtitle differed: "#TXN-1234" against
 * "Ref: INV-99" against "Invoice 12".
 *
 * It is not folded into `Modal`'s own `title` prop because these headers
 * carry a status chip beside the heading, which that prop has no room for.
 */
export const DialogHeader: React.FC<{
    icon: React.ReactNode;
    title: string;
    /** The line under the title — a reference, a document number. */
    subtitle?: React.ReactNode;
    /** A status chip, shown beside the title. */
    badge?: React.ReactNode;
    onClose: () => void;
}> = ({ icon, title, subtitle, badge, onClose }) => (
    <div className="flex items-center justify-between gap-3 px-6 py-5 border-b border-brand-border">
        <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                {icon}
            </div>
            <div className="min-w-0">
                <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-brand-text tracking-tight leading-tight">{title}</h3>
                    {badge}
                </div>
                {subtitle && <p className="text-xs text-brand-text-muted truncate">{subtitle}</p>}
            </div>
        </div>
        <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-brand-text-muted hover:bg-surface-variant transition-colors flex-shrink-0"
        >
            <XMarkIcon className="w-5 h-5" />
        </button>
    </div>
);

export default DialogHeader;
