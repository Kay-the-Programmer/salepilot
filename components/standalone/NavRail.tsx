import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import './nav-rail.css';

/**
 * The desktop sidebar's frame, shared by every app and the till. It rests as a
 * strip of icons and opens to full size while the pointer is on it (or the
 * keyboard is in it), drawn over the page so nothing underneath moves. The pin
 * keeps it open for good, and then the page makes room for it.
 *
 * Text inside goes in `.sp-rail__label`, which is what fades when it closes.
 */
const PIN_KEY = 'sp.nav.pinned';
/** A pointer only crossing the strip should not throw the menu open. */
const OPEN_AFTER_MS = 90;

const readPinned = () => { try { return localStorage.getItem(PIN_KEY) === '1'; } catch { return false; } };

// Going to another app mounts a new frame under a pointer that has not moved,
// so the new one starts the way the old one was left.
let wasOpen = false;

/** Whether the full menu is showing. True outside a NavRail, e.g. in the till's phone drawer. */
export const RailOpenContext = createContext(true);

export const NavRail: React.FC<{ className: string; label: string; children: React.ReactNode }> = ({ className, label, children }) => {
    const ref = useRef<HTMLElement>(null);
    const timer = useRef<number | undefined>(undefined);
    // A touch screen has nothing to hover with, so there the menu stays full size.
    const [canHover] = useState(() => window.matchMedia?.('(hover: hover)').matches ?? false);
    const [pinned, setPinned] = useState(readPinned);
    const [hovered, setHovered] = useState(wasOpen);

    const setOpen = useCallback((on: boolean) => {
        window.clearTimeout(timer.current);
        wasOpen = on;
        setHovered(on);
    }, []);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    // Watch the whole page rather than the frame's own pointerleave: a frame
    // that mounted open may never have had the pointer enter it.
    useEffect(() => {
        if (!hovered) return;
        const keyboardInside = () => {
            const el = document.activeElement;
            return !!el && !!ref.current?.contains(el) && el.matches(':focus-visible');
        };
        const onPointer = (e: PointerEvent) => {
            if (!ref.current?.contains(e.target as Node) && !keyboardInside()) setOpen(false);
        };
        const onLeaveWindow = () => { if (!keyboardInside()) setOpen(false); };
        const root = document.documentElement;
        document.addEventListener('pointermove', onPointer);
        document.addEventListener('pointerdown', onPointer);
        root.addEventListener('pointerleave', onLeaveWindow);
        return () => {
            document.removeEventListener('pointermove', onPointer);
            document.removeEventListener('pointerdown', onPointer);
            root.removeEventListener('pointerleave', onLeaveWindow);
        };
    }, [hovered, setOpen]);

    const togglePin = () => {
        const next = !pinned;
        setPinned(next);
        try { localStorage.setItem(PIN_KEY, next ? '1' : '0'); } catch { /* private mode: lasts until reload */ }
        // Unpinning closes it at once, so the button visibly does something.
        if (!next) setOpen(false);
    };

    const docked = pinned || !canHover;
    return (
        <aside
            ref={ref}
            className={`${className} sp-rail`}
            aria-label={label}
            data-docked={docked}
            data-open={docked || hovered}
            onPointerEnter={() => {
                window.clearTimeout(timer.current);
                timer.current = window.setTimeout(() => setOpen(true), OPEN_AFTER_MS);
            }}
            onPointerLeave={() => window.clearTimeout(timer.current)}
            onFocus={e => { if (e.target.matches(':focus-visible')) setOpen(true); }}
            onBlur={e => {
                if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
            }}
        >
            <div className="sp-rail__panel">
                <RailOpenContext.Provider value={docked || hovered}>{children}</RailOpenContext.Provider>
                {canHover && (
                    <button
                        type="button"
                        className="sp-rail__pin"
                        onClick={togglePin}
                        aria-pressed={pinned}
                        aria-label="Keep menu open"
                        title={pinned ? 'Collapse to icons' : 'Keep menu open'}
                    >
                        <span
                            className="material-symbols-rounded"
                            aria-hidden="true"
                            style={{ fontSize: 20, fontVariationSettings: `'FILL' ${pinned ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' 20` }}
                        >keep</span>
                    </button>
                )}
            </div>
        </aside>
    );
};

export default NavRail;
