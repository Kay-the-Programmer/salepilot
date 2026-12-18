import React from 'react';
import './subnav.css';

/**
 * The ONE in-page sub-navigation (Profit & loss / Balance sheet…, Chats /
 * Compose / Broadcast…). Before this, each page drew its own pill row and
 * they disagreed: one wrapped onto two lines on a phone, one squeezed six
 * tools into 10px stacked labels, one lost its active colour in dark mode.
 *
 * Behaviour, the same everywhere:
 *  - never wraps or squeezes: on narrow screens the row scrolls sideways,
 *    with a soft fade on whichever edge has more tabs behind it;
 *  - the active tab is scrolled into view when it changes;
 *  - Left/Right/Home/End move between tabs (WAI-ARIA tabs pattern);
 *  - colours come from the global --color-* tokens, which `.dark` redefines,
 *    so it reads correctly in both themes without per-page overrides.
 */

export interface SubNavItem<T extends string> {
    id: T;
    label: string;
    icon?: string;
    /** A small badge after the label; hidden when 0/undefined. */
    count?: number;
    /**
     * A link to another app rather than a view of this one (e.g. the till's
     * Quotes & invoices). Clicking runs this instead of onChange; it is
     * never the selected tab.
     */
    onClick?: () => void;
    /** Only on phones, where the desktop sidebar that lists it is gone. */
    phoneOnly?: boolean;
}

export interface SubNavProps<T extends string> {
    items: SubNavItem<T>[];
    value: T;
    onChange: (id: T) => void;
    ariaLabel: string;
    /** Stretch to the container width with equal tabs (scrolls if they don't fit). */
    fill?: boolean;
    /**
     * Stick under the app's section bar while the page scrolls (default on).
     * Once stuck it condenses (shorter tabs, icons tucked away) and, on a
     * phone scrolling down, takes the section bar's place so only one nav row
     * is left on screen. Turn off where the parent is too short to stick in.
     */
    sticky?: boolean;
    className?: string;
}

/** Tracks whether a scroller has hidden content on either side. */
export function useScrollEdges(ref: React.RefObject<HTMLElement | null>) {
    const [edges, setEdges] = React.useState({ start: false, end: false });
    React.useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const update = () => {
            const max = el.scrollWidth - el.clientWidth;
            const x = Math.abs(el.scrollLeft);
            setEdges(prev => {
                const next = { start: x > 2, end: max - x > 2 };
                return prev.start === next.start && prev.end === next.end ? prev : next;
            });
        };
        update();
        el.addEventListener('scroll', update, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
        ro?.observe(el);
        Array.from(el.children).forEach(c => ro?.observe(c));
        return () => { el.removeEventListener('scroll', update); ro?.disconnect(); };
    }, [ref]);
    return edges;
}

/*
 * How many SubNavs are stuck right now, mirrored on <html data-subnav-stuck>
 * so global CSS can let the section bar step aside for them on phones.
 */
let stuckCount = 0;
const syncStuckFlag = () => {
    const el = document.documentElement;
    if (stuckCount > 0) el.dataset.subnavStuck = ''; else delete el.dataset.subnavStuck;
};

/** True while a position:sticky element is pinned at its `top`. */
export function useStuck(ref: React.RefObject<HTMLElement | null>, enabled = true) {
    const [stuck, setStuck] = React.useState(false);
    React.useEffect(() => {
        const el = ref.current;
        if (!el || !enabled) return;
        let frame = 0;
        let mine = false;
        // The app frame scrolls a wrapper, not always the window: measure
        // against whichever ancestor actually scrolls.
        // Which ancestor scrolls depends on screen width (the frame swaps
        // scrollers at the desktop breakpoint), so look it up on every check:
        // the nearest overflow:auto ancestor that has actually moved.
        const scrollOf = (): number => {
            for (let p = el.parentElement; p; p = p.parentElement) {
                const oy = getComputedStyle(p).overflowY;
                if (oy !== 'auto' && oy !== 'scroll') continue;
                if (p.scrollTop > 0) return p.scrollTop;
            }
            return window.scrollY;
        };
        const check = () => {
            frame = 0;
            const top = parseFloat(getComputedStyle(el).top) || 0;
            // Pinned = sitting at its sticky offset AND the page has moved.
            // (Every scroller in the frame starts at the top of the viewport.)
            const now = scrollOf() > 0 && el.getBoundingClientRect().top <= top + 1;
            if (now !== mine) {
                mine = now;
                stuckCount += now ? 1 : -1;
                syncStuckFlag();
                setStuck(now);
            }
        };
        const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
        check();
        // Capture: scroll events don't bubble, and the scroller may change.
        document.addEventListener('scroll', onScroll, { passive: true, capture: true });
        window.addEventListener('resize', onScroll);
        return () => {
            document.removeEventListener('scroll', onScroll, { capture: true });
            window.removeEventListener('resize', onScroll);
            if (frame) cancelAnimationFrame(frame);
            if (mine) { stuckCount -= 1; syncStuckFlag(); }
        };
    }, [ref, enabled]);
    return stuck;
}

/** Brings the active child into view inside its own scroller only (never scrolls the page). */
export function scrollChildIntoView(scroller: HTMLElement | null, child: HTMLElement | null, smooth = true) {
    if (!scroller || !child) return;
    const pad = 24;
    const left = child.offsetLeft - scroller.offsetLeft;
    const right = left + child.offsetWidth;
    let target: number | null = null;
    if (left - pad < scroller.scrollLeft) target = left - pad;
    else if (right + pad > scroller.scrollLeft + scroller.clientWidth) target = right + pad - scroller.clientWidth;
    if (target !== null) scroller.scrollTo({ left: Math.max(0, target), behavior: smooth ? 'smooth' : 'auto' });
}

/** Arrow-key movement across a row of buttons. Returns the handler for the row. */
export function rovingKeys(onPick: (index: number) => void, count: number, current: number) {
    return (e: React.KeyboardEvent) => {
        let next = -1;
        if (e.key === 'ArrowRight') next = (current + 1) % count;
        else if (e.key === 'ArrowLeft') next = (current - 1 + count) % count;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = count - 1;
        if (next < 0) return;
        e.preventDefault();
        onPick(next);
    };
}

export function SubNav<T extends string>({ items, value, onChange, ariaLabel, fill, sticky = true, className }: SubNavProps<T>) {
    const root = React.useRef<HTMLDivElement>(null);
    const stuck = useStuck(root, sticky);
    const scroller = React.useRef<HTMLDivElement>(null);
    const btns = React.useRef<(HTMLButtonElement | null)[]>([]);
    const edges = useScrollEdges(scroller);
    const activeIndex = Math.max(0, items.findIndex(i => i.id === value));
    const first = React.useRef(true);

    React.useEffect(() => {
        scrollChildIntoView(scroller.current, btns.current[activeIndex], !first.current);
        first.current = false;
    }, [activeIndex]);

    const pick = (i: number) => {
        if (!items[i].onClick) onChange(items[i].id);
        btns.current[i]?.focus();
    };

    return (
        <div
            ref={root}
            className={[
                'sp-subnav',
                sticky ? 'sp-subnav--sticky' : '',
                stuck ? 'is-stuck' : '',
                fill ? 'sp-subnav--fill' : '',
                edges.start ? 'has-start' : '',
                edges.end ? 'has-end' : '',
                className || '',
            ].filter(Boolean).join(' ')}
        >
            <div
                ref={scroller}
                className="sp-subnav__track"
                role="tablist"
                aria-label={ariaLabel}
                onKeyDown={rovingKeys(pick, items.length, activeIndex)}
            >
                {items.map((it, i) => {
                    const on = i === activeIndex;
                    return (
                        <button
                            key={it.id}
                            ref={el => { btns.current[i] = el; }}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            tabIndex={on ? 0 : -1}
                            className={`sp-subnav__tab${on ? ' is-on' : ''}${it.onClick ? ' sp-subnav__tab--link' : ''}${it.phoneOnly ? ' sp-subnav__tab--phone' : ''}`}
                            onClick={() => (it.onClick ? it.onClick() : onChange(it.id))}
                        >
                            {it.icon && (
                                <span
                                    className="material-symbols-rounded sp-subnav__icon"
                                    aria-hidden="true"
                                    style={{ fontVariationSettings: `'FILL' ${on ? 1 : 0}` }}
                                >
                                    {it.icon}
                                </span>
                            )}
                            <span className="sp-subnav__label">{it.label}</span>
                            {it.count !== undefined && it.count > 0 && (
                                <span className="sp-subnav__count">{it.count}</span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default SubNav;
