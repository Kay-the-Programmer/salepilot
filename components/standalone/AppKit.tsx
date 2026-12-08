import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../crm/CrmBits';
import './appkit.css';

/**
 * The shapes every standalone app builds its screens from.
 *
 * There were two of each of these: a sheet in the Rooms app and a hand-rolled
 * overlay in Quotes & Invoices, a `.lodge-field` and a Tailwind `LABEL`
 * constant, a row in one and a `<li><button>` in the other. Having one of each
 * is worth more than the lines it saves — a fix to the Escape key, to focus
 * handling, or to a touch target now lands everywhere at once instead of in
 * whichever app somebody happened to open.
 *
 * Styles live in appkit.css against the `--c-*` tokens `.crm` defines, so these
 * work in light and dark with no second palette.
 */

/* -------------------------------------------------------------- the sheet */

export interface SheetProps {
    title: string;
    subtitle?: React.ReactNode;
    onClose: () => void;
    /**
     * `sheet` is a bottom sheet on a phone and a centred dialog on a desktop —
     * for taking an action. `drawer` slides in from the right and fills the
     * height — for reading something long, like a document.
     */
    variant?: 'sheet' | 'drawer';
    /** A wider dialog, for a form with a table in it. */
    wide?: boolean;
    /** Pinned to the bottom, so the primary action never scrolls away. */
    footer?: React.ReactNode;
    /** Lay the footer out as a row (Cancel | Save) rather than a stack. */
    footerRow?: boolean;
    children: React.ReactNode;
}

export const Sheet: React.FC<SheetProps> = ({
    title, subtitle, onClose, variant = 'sheet', wide, footer, footerRow, children,
}) => {
    const panel = useRef<HTMLDivElement>(null);

    /**
     * The latest `onClose`, held in a ref so the Escape listener below can be
     * installed ONCE.
     *
     * Every caller passes an inline arrow (`onClose={() => setAdding(false)}`),
     * which is a new function on every render. The listener and the focus call
     * used to live in one effect keyed on it, so every keystroke in a sheet
     * re-ran that effect and `panel.focus()` pulled the cursor out of the field
     * being typed into: one letter, then focus gone. It affected every sheet in
     * every standalone app, which is exactly the sort of thing this file exists
     * to fix in one place.
     */
    const closeRef = useRef(onClose);
    useEffect(() => { closeRef.current = onClose; });

    // Escape closes. Installed once, so re-renders cannot disturb it.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Focus moves into the panel when it opens, so a keyboard user is not left
    // tabbing around the page behind it — once, on open, and only if nothing
    // inside has the cursor already: a sheet with an autoFocus field has put it
    // where it belongs and must not have it taken away.
    useEffect(() => {
        const el = panel.current;
        if (el && !el.contains(document.activeElement)) el.focus();
    }, []);

    return (
        <div
            className={`ak-scrim ak-scrim--${variant === 'drawer' ? 'drawer' : 'sheet'}`}
            // Only a press that STARTED on the scrim closes it: dragging a
            // selection out of a field and releasing outside should not throw
            // away a half-typed document.
            onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div
                ref={panel}
                className={`ak-sheet${variant === 'drawer' ? ' ak-sheet--drawer' : ''}${wide ? ' ak-sheet--lg' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
            >
                <div className="ak-sheet__head">
                    <div className="ak-sheet__headtext">
                        <div className="ak-sheet__title">{title}</div>
                        {subtitle && <div className="ak-sheet__sub">{subtitle}</div>}
                    </div>
                    <button type="button" className="ak-iconbtn" onClick={onClose} aria-label="Close">
                        <Icon name="close" size={20} />
                    </button>
                </div>

                <div className="ak-sheet__body">{children}</div>

                {footer && (
                    <div className={`ak-sheet__foot${footerRow ? ' ak-sheet__foot--row' : ''}`}>{footer}</div>
                )}
            </div>
        </div>
    );
};

/* ------------------------------------------------------------------ fields */

export interface FieldProps {
    label: React.ReactNode;
    /** Prose under the input. Not a validation message — just context. */
    hint?: React.ReactNode;
    wide?: boolean;
    htmlFor?: string;
    className?: string;
    children: React.ReactNode;
}

/** A label, a control and an optional hint, stacked. */
export const Field: React.FC<FieldProps> = ({ label, hint, wide, htmlFor, className, children }) => {
    const body = (
        <>
            <span>{label}</span>
            {children}
            {hint && <span className="ak-field__hint">{hint}</span>}
        </>
    );
    const cls = `ak-field${wide ? ' ak-field--wide' : ''}${className ? ` ${className}` : ''}`;
    // A `label` that wraps its control needs no `for`; one that names a control
    // elsewhere does. Both exist, so both are supported.
    return htmlFor
        ? <div className={cls}><label htmlFor={htmlFor} style={{ display: 'contents' }}>{body}</label></div>
        : <label className={cls}>{body}</label>;
};

/* ------------------------------------------------------------------- chips */

export type ChipTone = 'neutral' | 'info' | 'good' | 'warn' | 'bad';

export const Chip: React.FC<{ tone?: ChipTone; children: React.ReactNode }> = ({ tone = 'neutral', children }) => (
    <span className={`ak-chip${tone === 'neutral' ? '' : ` is-${tone}`}`}>{children}</span>
);

export interface SegmentedOption<T extends string> {
    id: T;
    label: string;
    /** Shown beside the label — how many things are behind this filter. */
    count?: number;
}

/** One-of-many filter, as a row of chips. Always exactly one selected. */
export function Segmented<T extends string>({ options, value, onChange, ariaLabel }: {
    options: SegmentedOption<T>[];
    value: T;
    onChange: (id: T) => void;
    ariaLabel: string;
}) {
    return (
        <div className="ak-segmented" role="tablist" aria-label={ariaLabel}>
            {options.map(o => (
                <button
                    key={o.id}
                    type="button"
                    role="tab"
                    aria-selected={value === o.id}
                    className={`ak-seg${value === o.id ? ' is-on' : ''}`}
                    onClick={() => onChange(o.id)}
                >
                    {o.label}
                    {o.count !== undefined && o.count > 0 && <span className="ak-seg__count"> {o.count}</span>}
                </button>
            ))}
        </div>
    );
}

/* ------------------------------------------------------------------ search */

export const SearchBox: React.FC<{
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    ariaLabel?: string;
    className?: string;
}> = ({ value, onChange, placeholder, ariaLabel, className }) => (
    <div className={`ak-search${className ? ` ${className}` : ''}`}>
        <Icon name="search" size={18} />
        <input
            className="ak-input"
            type="search"
            value={value}
            aria-label={ariaLabel || placeholder || 'Search'}
            placeholder={placeholder}
            onChange={e => onChange(e.target.value)}
        />
    </div>
);

/* ------------------------------------------------------------------- empty */

export const EmptyState: React.FC<{
    icon: string;
    title: string;
    body?: React.ReactNode;
    action?: React.ReactNode;
}> = ({ icon, title, body, action }) => (
    <div className="ak-empty">
        <Icon name={icon} size={38} />
        <h2 className="ak-empty__title">{title}</h2>
        {body && <p className="ak-empty__body">{body}</p>}
        {action}
    </div>
);

/* ----------------------------------------------------------------- numbers */

/**
 * A small whole number, picked by tapping rather than typed.
 *
 * Nights on a booking and the quantity on a line are nearly always 1, 2 or 3,
 * and on a tablet a tap beats selecting a field and typing. The box stays for
 * the twelfth night.
 */
export const StepPicker: React.FC<{
    value: number;
    onChange: (value: number) => void;
    steps?: number[];
    max?: number;
    ariaLabel: string;
}> = ({ value, onChange, steps = [1, 2, 3, 7], max = 365, ariaLabel }) => {
    // The box is hidden until it is wanted, because a number box sitting beside
    // four number chips reads as a fifth chip. It appears on "More", and on its
    // own whenever the value is not one of the chips — editing a twelve-night
    // stay must not silently offer only 1, 2, 3 and 7.
    const [free, setFree] = useState(false);
    const box = useRef<HTMLInputElement>(null);
    const off = !steps.includes(value);

    return (
        <div className="ak-steps">
            {steps.map(n => (
                <button
                    key={n}
                    type="button"
                    className={`ak-step${value === n ? ' is-on' : ''}`}
                    aria-pressed={value === n}
                    onClick={() => { setFree(false); onChange(n); }}
                >
                    {n}
                </button>
            ))}

            {(free || off) ? (
                <input
                    ref={box}
                    className="ak-input ak-input--num"
                    style={{ width: 82, minHeight: 40 }}
                    type="number"
                    min={1}
                    max={max}
                    inputMode="numeric"
                    autoFocus={free}
                    aria-label={ariaLabel}
                    value={value}
                    onChange={e => {
                        const n = Number.parseInt(e.target.value, 10);
                        onChange(Number.isFinite(n) && n > 0 ? Math.min(max, n) : 1);
                    }}
                />
            ) : (
                <button
                    type="button"
                    className="ak-step"
                    aria-label={`${ariaLabel} — type another number`}
                    onClick={() => { setFree(true); box.current?.focus(); }}
                >
                    …
                </button>
            )}
        </div>
    );
};

/* -------------------------------------------------------------- disclosure */

/** "More details" — the fields most people leave alone, hidden until wanted. */
export const Disclosure: React.FC<{
    label: string;
    open: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}> = ({ label, open, onToggle, children }) => (
    <>
        <button type="button" className={`ak-more${open ? ' is-open' : ''}`} aria-expanded={open} onClick={onToggle}>
            {label} <Icon name="expand_more" size={18} />
        </button>
        {open && children}
    </>
);

/* ------------------------------------------------------------------ banner */

export const Banner: React.FC<{
    tone: 'info' | 'good' | 'bad';
    icon?: string;
    onDismiss?: () => void;
    children: React.ReactNode;
}> = ({ tone, icon, onDismiss, children }) => (
    <div className={`ak-banner is-${tone}`} role={tone === 'bad' ? 'alert' : undefined}>
        {icon && <Icon name={icon} size={18} />}
        <span className="ak-banner__text">{children}</span>
        {onDismiss && (
            <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss"
                style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
            >
                <Icon name="close" size={16} />
            </button>
        )}
    </div>
);
