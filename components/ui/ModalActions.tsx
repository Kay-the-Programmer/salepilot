import React from 'react';

/**
 * The Cancel / confirm row a dialog ends with.
 *
 * Four dialogs carried their own copy — Account Adjustment, Account Form,
 * Change Password and Edit Profile — and the copies had collected the usual
 * drift:
 *
 *  - Two ended `transition-all duration-200 active:scale-95 transition-all
 *    duration-300`: `transition-all` and `duration-` each twice, so the
 *    second silently won and the button animated at 300ms where its own
 *    class said 200.
 *  - The Account Form's footer was `bg-white/50`, a literal white that does
 *    not follow the theme, so that one strip stayed pale in dark mode while
 *    the identical strip in the dialog beside it went dark.
 *
 * Reversed on a phone (`flex-col-reverse`) so the confirming button sits
 * under the thumb and Cancel is the one you have to reach for, and in source
 * order the confirm button still comes first for the keyboard.
 */
export const ModalActions: React.FC<{
    onCancel: () => void;
    /** Text on the confirming button — "Save Account", "Apply Adjustment". */
    submitLabel: string;
    /** Shown instead of `submitLabel` while the request is in flight. */
    busyLabel?: string;
    busy?: boolean;
    cancelLabel?: string;
    /** Omit to let a surrounding `<form onSubmit>` handle it. */
    onSubmit?: () => void;
    className?: string;
}> = ({
    onCancel,
    submitLabel,
    busyLabel = 'Saving…',
    busy = false,
    cancelLabel = 'Cancel',
    onSubmit,
    className = '',
}) => (
    <div className={`bg-surface-variant px-6 py-5 border-t border-brand-border flex flex-col-reverse sm:flex-row justify-end gap-3 ${className}`}>
        <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="w-full sm:w-auto px-6 py-2.5 text-sm font-bold text-brand-text-muted hover:bg-surface rounded-xl transition-all duration-200 active:scale-95 disabled:opacity-50"
        >
            {cancelLabel}
        </button>
        <button
            type={onSubmit ? 'button' : 'submit'}
            onClick={onSubmit}
            disabled={busy}
            className="w-full sm:w-auto px-6 py-2.5 text-sm font-black text-on-primary bg-primary rounded-xl hover:shadow-lg transition-all duration-200 active:scale-95 disabled:opacity-60"
        >
            {busy ? busyLabel : submitLabel}
        </button>
    </div>
);

export default ModalActions;
