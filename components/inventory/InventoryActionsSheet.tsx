import React from 'react';
import { Modal } from '../ui/Modal';

/**
 * The inventory actions that do not fit on a phone's top row.
 *
 * Everything here was reachable only from the desktop toolbar, which is
 * `hidden md:flex` — so a shopkeeper on a phone, which is most of them, had
 * no way to look a barcode up, see archived products, import or export a CSV,
 * or pull the low-stock PDF. The actions were not disabled or hidden on
 * purpose; the mobile shell was simply written with a shorter list and the
 * two drifted.
 */

export interface InventoryAction {
    id: string;
    label: string;
    /** Second line, for an action whose name does not say what it does. */
    hint?: string;
    icon: React.ReactNode;
    onClick: () => void;
    /** Rendered as a pressed-looking row — used by the archived toggle. */
    active?: boolean;
}

const Row: React.FC<{ action: InventoryAction; onDone: () => void }> = ({ action, onDone }) => (
    <button
        type="button"
        onClick={() => { action.onClick(); onDone(); }}
        aria-pressed={action.active === undefined ? undefined : action.active}
        className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-xl text-left transition active:scale-[0.99] ${
            action.active
                ? 'bg-primary/10 text-primary'
                : 'text-brand-text hover:bg-surface-variant'
        }`}
    >
        <span className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center ${
            action.active ? 'bg-primary text-on-primary' : 'bg-surface-variant text-brand-text-muted'
        }`}>
            {action.icon}
        </span>
        <span className="min-w-0">
            <span className="block text-sm font-bold truncate">{action.label}</span>
            {action.hint && (
                <span className="block text-xs text-brand-text-muted truncate">{action.hint}</span>
            )}
        </span>
    </button>
);

export const InventoryActionsSheet: React.FC<{
    open: boolean;
    onClose: () => void;
    actions: InventoryAction[];
}> = ({ open, onClose, actions }) => (
    <Modal open={open} onClose={onClose} size="lg" sheet title="Stock actions">
        <div className="p-3 pb-6 space-y-1">
            {actions.map(action => (
                <Row key={action.id} action={action} onDone={onClose} />
            ))}
        </div>
    </Modal>
);

export default InventoryActionsSheet;
