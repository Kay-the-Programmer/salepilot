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

/** What Tab stops on, for the focus trap below. */
const FOCUSABLE = [
    'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * How many sheets are open, so stacked ones share one scroll lock. Module
 * scope on purpose: two independent components have to agree on it.
 */
let openSheets = 0;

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

    /**
     * Escape closes, and Tab stays inside.
     *
     * Installed once, so re-renders cannot disturb it. The trap matters more
     * than it sounds: without it Tab walks out of the sheet into the page
     * behind the scrim, where every control is still focusable but none of it
     * is visible — a keyboard user ends up typing a room rate into the page
     * they cannot see.
     */
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { closeRef.current(); return; }
            if (e.key !== 'Tab') return;

            const el = panel.current;
            if (!el) return;
            const stops = Array.from(
                el.querySelectorAll<HTMLElement>(FOCUSABLE),
            ).filter(n => n.offsetParent !== null || n === document.activeElement);
            if (stops.length === 0) return;

            const first = stops[0];
            const last = stops[stops.length - 1];
            const on = document.activeElement;

            // Wrap at both ends, and also catch the case where focus is on the
            // panel itself (it is `tabIndex={-1}` and takes focus on open).
            if (e.shiftKey && (on === first || on === el)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && on === last) {
                e.preventDefault();
                first.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    /**
     * The page behind a sheet does not scroll.
     *
     * Counted rather than set and unset, because sheets stack — the document
     * editor opens over the document, and the first one closing must not give
     * the page its scrollbar back while the second is still up. The scroll
     * position of the rail's content box is put back on the way out, since
     * `overflow: hidden` can clamp it.
     */
    useEffect(() => {
        const body = document.querySelector<HTMLElement>('.crm-body');
        const at = body?.scrollTop ?? 0;
        openSheets += 1;
        document.documentElement.classList.add('ak-modal-open');
        return () => {
            openSheets -= 1;
            if (openSheets <= 0) {
                openSheets = 0;
                document.documentElement.classList.remove('ak-modal-open');
                if (body) body.scrollTop = at;
            }
        };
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

/* ----------------------------------------------------------------- toolbar */

/**
 * The row above a list: filters, then search, then whatever sorts it.
 *
 * Every app was building this out of `.ak-head` — the page-header shape, which
 * aligns its children to the top so a title can sit beside a button. Used for a
 * row of chips and a search box it left them a couple of pixels out of line on
 * every screen that did it, and no amount of per-screen `style={{...}}` was
 * going to fix that in one place.
 *
 * `stick` keeps it at the top of the scroll: on a hundred-row shelf of invoices
 * the filters are the first thing you want and the first thing that scrolls
 * away.
 */
export const Toolbar: React.FC<{
    stick?: boolean;
    className?: string;
    children: React.ReactNode;
}> = ({ stick, className, children }) => (
    <div className={`ak-toolbar${stick ? ' ak-toolbar--stick' : ''}${className ? ` ${className}` : ''}`}>
        {children}
    </div>
);

/** A one-of-many choice as a compact pill — "Newest first", a room type. */
export function Picker<T extends string>({ value, onChange, options, ariaLabel }: {
    value: T;
    onChange: (value: T) => void;
    options: { id: T; label: string }[];
    ariaLabel: string;
}) {
    return (
        <select
            className="ak-pick"
            aria-label={ariaLabel}
            value={value}
            onChange={e => onChange(e.target.value as T)}
        >
            {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
    );
}

/* ----------------------------------------------------------------- figures */

export interface FigureProps {
    label: string;
    value: React.ReactNode;
    /** A word under the figure saying what it is counting. */
    note?: React.ReactNode;
    tone?: 'plain' | 'good' | 'bad';
    /** Given, the figure becomes the filter for what it counts. */
    onClick?: () => void;
    active?: boolean;
}

/**
 * The two-to-four numbers a screen adds up to, across the top.
 *
 * A figure that names a subset is also the way to see that subset — tapping
 * "Overdue · K4,200" shows the four invoices behind it. That is the whole
 * reason for putting a number on a screen: somebody is about to want the
 * things it counts.
 */
export const Figures: React.FC<{ items: FigureProps[] }> = ({ items }) => (
    <div className="ak-figs">
        {items.map(f => {
            const body = (
                <>
                    <span className="ak-fig__label">{f.label}</span>
                    <span className="ak-fig__value">{f.value}</span>
                    {f.note && <span className="ak-fig__note">{f.note}</span>}
                </>
            );
            const cls = `ak-fig${f.tone && f.tone !== 'plain' ? ` is-${f.tone}` : ''}`;
            return f.onClick
                ? (
                    <button
                        key={f.label}
                        type="button"
                        className={`${cls}${f.active ? ' is-on' : ''}`}
                        aria-pressed={!!f.active}
                        onClick={f.onClick}
                    >
                        {body}
                    </button>
                )
                : <div key={f.label} className={cls}>{body}</div>;
        })}
    </div>
);

/* --------------------------------------------------------------- skeletons */

/** The shape of a list that has not arrived yet. */
export const SkeletonRows: React.FC<{ count?: number }> = ({ count = 5 }) => (
    <div className="ak-card" style={{ overflow: 'hidden' }} aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
            <div className="ak-skel-row" key={i}>
                <div className="ak-skel-row__main">
                    <span className="ak-skel" style={{ height: 13, width: `${48 + ((i * 13) % 30)}%` }} />
                    <span className="ak-skel" style={{ height: 10, width: `${28 + ((i * 7) % 22)}%` }} />
                </div>
                <span className="ak-skel" style={{ height: 13, width: 64 }} />
            </div>
        ))}
    </div>
);

/** The shape of a grid of tiles that has not arrived yet. */
export const SkeletonTiles: React.FC<{ count?: number }> = ({ count = 8 }) => (
    <div className="ak-skel-tiles" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <span className="ak-skel ak-skel-tile" key={i} />)}
    </div>
);

/* ------------------------------------------------------------- collapsible */

/**
 * A card whose heading opens and closes it.
 *
 * Different from `Disclosure`, which is a text link for "the fields nobody
 * fills in". This is a section of content with a count and its own actions in
 * the head — a menu section, a group of rooms — and the actions must stay
 * usable whether it is open or shut, which is why they sit outside the button
 * rather than in it.
 */
export const Fold: React.FC<{
    title: React.ReactNode;
    /** Shown in the head, right of the title — a count, a chip. */
    aside?: React.ReactNode;
    /** Buttons in the head. Outside the toggle, so they are their own targets. */
    actions?: React.ReactNode;
    open: boolean;
    onToggle: () => void;
    className?: string;
    children: React.ReactNode;
}> = ({ title, aside, actions, open, onToggle, className, children }) => (
    <section className={`ak-card ak-fold${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingRight: 8 }}>
            <button
                type="button"
                className="ak-fold__head"
                aria-expanded={open}
                onClick={onToggle}
            >
                <span className="ak-fold__caret"><Icon name="chevron_right" size={20} /></span>
                <span className="ak-grow">{title}</span>
                {aside}
            </button>
            {actions}
        </div>
        {open && <div className="ak-fold__body">{children}</div>}
    </section>
);

/* ------------------------------------------------------------------- money */

/**
 * A price box with the currency in front of it.
 *
 * `value` is held as the string the user typed, not as a number: parsing on
 * every keystroke is how a field ends up refusing the "." in "45." and the
 * empty string while somebody clears it. Everything that is not a figure or a
 * single point is dropped, so a price can never become `NaN` on its way to the
 * server — which it could in the document editor, where the raw input value was
 * being cast with `as any`.
 */
export const MoneyInput: React.FC<{
    value: string;
    onChange: (value: string) => void;
    unit?: string;
    id?: string;
    ariaLabel?: string;
    placeholder?: string;
    className?: string;
    onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}> = ({ value, onChange, unit, id, ariaLabel, placeholder, className, onKeyDown }) => (
    <div className={`ak-money${className ? ` ${className}` : ''}`}>
        {unit && <span className="ak-money__unit" aria-hidden="true">{unit}</span>}
        <input
            id={id}
            className="ak-input"
            type="text"
            inputMode="decimal"
            aria-label={ariaLabel}
            placeholder={placeholder ?? '0.00'}
            value={value}
            onKeyDown={onKeyDown}
            onChange={e => onChange(decimalOnly(e.target.value))}
        />
    </div>
);

/**
 * Keep only what can be part of a decimal number: digits and one point.
 *
 * Deliberately permissive about half-typed values — "", "4." and "." all pass,
 * because a field that corrects you mid-number is worse than one that waits.
 * It is the parse at save time that decides whether it is a number.
 */
export const decimalOnly = (raw: string): string => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const at = cleaned.indexOf('.');
    if (at === -1) return cleaned;
    return cleaned.slice(0, at + 1) + cleaned.slice(at + 1).replace(/\./g, '');
};

/** The same, for a whole number — a quantity, a capacity. */
export const digitsOnly = (raw: string): string => raw.replace(/[^0-9]/g, '');
