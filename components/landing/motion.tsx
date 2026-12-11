import React, {
    useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react';

/**
 * Motion and pointer effects for the public pages.
 *
 * Three constraints shape everything here, and they are the reason this is a
 * module rather than a handful of inline handlers:
 *
 *  1. THE WINDOW DOES NOT SCROLL. App.tsx lays the shell out as
 *     `h-screen overflow-hidden` with an inner `flex-1 overflow-auto`, so
 *     `window.scrollY` is permanently 0 and `window.scrollTo` does nothing.
 *     Anything that reacts to or drives scrolling has to find that inner
 *     element first — see `findScroller`.
 *
 *  2. NOTHING MAY DEPEND ON MOTION TO BE READABLE. A reveal that fails to
 *     fire must leave text on screen, not hidden. So an element only starts
 *     hidden when we have already confirmed we can un-hide it, and there is a
 *     failsafe besides.
 *
 *  3. A TOUCH DEVICE GETS NONE OF THE POINTER EFFECTS. Magnetism, tilt and
 *     the spotlight are meaningless without a hovering cursor, and on a phone
 *     they cost battery to compute something nobody sees.
 *
 * Everything animates `transform` and `opacity` only. A good share of the
 * people opening this page are on a cheap Android phone over a slow link, and
 * a landing page that stutters is an advertisement for software that stutters.
 */

// ── Environment ─────────────────────────────────────────────────────────────

const mediaMatches = (query: string): boolean =>
    typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(query).matches;

/** Live `prefers-reduced-motion`. Honoured by every effect in this file. */
export const useReducedMotion = (): boolean => {
    const [reduced, setReduced] = useState(() =>
        mediaMatches('(prefers-reduced-motion: reduce)'));

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = () => setReduced(mq.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    return reduced;
};

/**
 * True only for a real hovering cursor. `(hover: hover)` alone is not enough:
 * some Android browsers report it while reporting a coarse pointer, which is
 * how magnetic buttons end up jumping around under a thumb.
 */
export const useFinePointer = (): boolean => {
    const [fine, setFine] = useState(() =>
        mediaMatches('(hover: hover) and (pointer: fine)'));

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
        const onChange = () => setFine(mq.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    return fine;
};

/** Pointer effects run only when the cursor is real AND motion is welcome. */
const usePointerEffects = (): boolean => {
    const fine = useFinePointer();
    const reduced = useReducedMotion();
    return fine && !reduced;
};

// ── The scrolling element ───────────────────────────────────────────────────

type Scroller = HTMLElement | Window;

/**
 * The nearest ancestor that actually scrolls, falling back to the window.
 *
 * Two passes on purpose. The first looks for an ancestor that is overflowing
 * right now, which is the honest test. The second accepts a scrollable
 * ancestor that merely could overflow, because on the first paint the images
 * have no height yet and nothing is overflowing — and getting this wrong means
 * a header that never shrinks and a back-to-top button that does nothing.
 */
const findScroller = (start: HTMLElement | null): Scroller => {
    const scrollable = (node: HTMLElement) =>
        /(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY);

    for (const requireOverflow of [true, false]) {
        let node: HTMLElement | null = start?.parentElement ?? null;
        while (node && node !== document.body) {
            if (scrollable(node) && (!requireOverflow || node.scrollHeight > node.clientHeight)) {
                return node;
            }
            node = node.parentElement;
        }
    }
    return window;
};

const scrollTopOf = (s: Scroller): number =>
    s instanceof Window ? s.scrollY : s.scrollTop;

const setScrollTop = (s: Scroller, top: number) => {
    if (s instanceof Window) s.scrollTo(0, top);
    else s.scrollTop = top;
};

/**
 * Scrolls to a position, animating it ourselves.
 *
 * The native `behavior: 'smooth'` is the obvious tool and it is NOT reliable
 * here: on this app's scroll container both `scrollTo({behavior:'smooth'})`
 * and `scrollIntoView({behavior:'smooth'})` were measured doing nothing at
 * all — not jumping, not scrolling, no movement — while a direct `scrollTop`
 * assignment worked. A smooth scroll that silently does nothing is worse than
 * no animation, because the button looks broken. Driving the tween from rAF
 * costs a few lines and behaves the same everywhere.
 *
 * It yields to the user, and it works out that they have taken over by
 * watching the scroll position rather than by listening for wheel and touch
 * events. Listening was tried first and cancelled the animation almost
 * immediately — something in the stack delivers one of those events during a
 * programmatic scroll. Comparing where the scroller actually is against where
 * we last put it cannot be fooled that way, needs no listeners to clean up,
 * and catches every way a person can take over, including ones that fire no
 * event we subscribed to.
 */
const DURATION = 480;
const DRIFT_TOLERANCE = 3; // px; sub-pixel rounding is not a person scrolling
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

const animateScrollTo = (scroller: Scroller, to: number, instant: boolean) => {
    const from = scrollTopOf(scroller);
    const distance = to - from;
    if (instant || Math.abs(distance) < 2) {
        setScrollTop(scroller, to);
        return;
    }

    const started = performance.now();
    // Where we last left it. Read back after each write, because the scroller
    // clamps at its own bounds and would otherwise look like user drift.
    let expected = from;

    const step = (now: number) => {
        if (Math.abs(scrollTopOf(scroller) - expected) > DRIFT_TOLERANCE) return;

        const t = Math.min(1, (now - started) / DURATION);
        setScrollTop(scroller, from + distance * easeOutCubic(t));
        expected = scrollTopOf(scroller);

        if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
};

/** Where an element sits in its scroller, allowing for its `scroll-mt-*`. */
const offsetWithinScroller = (el: HTMLElement, scroller: Scroller): number => {
    const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    const top = el.getBoundingClientRect().top;
    if (scroller instanceof Window) return top + scroller.scrollY - margin;
    return top - scroller.getBoundingClientRect().top + scroller.scrollTop - margin;
};

/**
 * Resolves the scrolling element once the subtree is mounted. Returns a ref to
 * attach to any element inside the scroller, plus a getter — a getter rather
 * than state because callers read it inside scroll handlers, where a stale
 * closure would be a bug and a re-render would be waste.
 */
const useScroller = () => {
    const anchorRef = useRef<HTMLElement | null>(null);
    const scrollerRef = useRef<Scroller | null>(null);

    useLayoutEffect(() => {
        scrollerRef.current = findScroller(anchorRef.current);
    }, []);

    const get = useCallback((): Scroller => {
        if (!scrollerRef.current) scrollerRef.current = findScroller(anchorRef.current);
        return scrollerRef.current;
    }, []);

    return { anchorRef, getScroller: get };
};

/**
 * Smooth-scrolls to an element id inside whatever is doing the scrolling.
 *
 * `scrollIntoView` is used deliberately rather than a computed `scrollTo`: it
 * already knows which ancestor scrolls and it honours the `scroll-mt-*` the
 * sections carry for the fixed header. Reduced motion gets the jump, which is
 * the whole point of asking for reduced motion.
 */
export const useScrollToId = () => {
    const reduced = useReducedMotion();
    return useCallback((id: string) => {
        const el = document.getElementById(id);
        if (!el) return false;
        const scroller = findScroller(el);
        animateScrollTo(scroller, offsetWithinScroller(el, scroller), reduced);
        return true;
    }, [reduced]);
};

/**
 * Whether the page has been scrolled past `threshold`.
 *
 * rAF-throttled, passive, and it re-renders only when the boolean flips rather
 * than on every scroll event — this drives the header, which is fixed over
 * everything and is the last thing that should be re-rendering 60 times a
 * second.
 */
export const useScrolledPast = (threshold: number) => {
    const { anchorRef, getScroller } = useScroller();
    const [past, setPast] = useState(false);
    const frame = useRef(0);

    useEffect(() => {
        const scroller = getScroller();
        const target: EventTarget = scroller;

        const read = () => {
            frame.current = 0;
            setPast(prev => {
                const now = scrollTopOf(scroller) > threshold;
                return now === prev ? prev : now;
            });
        };
        const onScroll = () => {
            if (frame.current) return;
            frame.current = requestAnimationFrame(read);
        };

        read();
        target.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            target.removeEventListener('scroll', onScroll);
            if (frame.current) cancelAnimationFrame(frame.current);
        };
    }, [getScroller, threshold]);

    return { anchorRef, past };
};

// ── Scroll reveal ───────────────────────────────────────────────────────────

/**
 * Fades a block up into place as it comes into view.
 *
 * It starts hidden ONLY when we have already established that we can reveal
 * it: a real browser with IntersectionObserver and no reduced-motion
 * preference. Anywhere else it renders plainly from the first paint. On top of
 * that, `revealAllAfter` un-hides everything after a few seconds whatever
 * happened — if some future change breaks the observer, the failure mode is a
 * page that does not animate, never a page that is blank.
 *
 * Once revealed it stays revealed. Re-hiding a section when it leaves the
 * viewport makes scrolling back up feel broken.
 */
const canAnimateReveal = (): boolean =>
    typeof window !== 'undefined'
    && typeof IntersectionObserver !== 'undefined'
    && !mediaMatches('(prefers-reduced-motion: reduce)');

const REVEAL_FAILSAFE_MS = 4000;

export const Reveal: React.FC<{
    children: React.ReactNode;
    /** Stagger, in ms, for items revealed as a group. */
    delay?: number;
    className?: string;
    /** Render as this element instead of a div, to keep the page's semantics. */
    as?: 'div' | 'section' | 'li';
}> = ({ children, delay = 0, className = '', as = 'div' }) => {
    const animate = useMemo(canAnimateReveal, []);
    const [shown, setShown] = useState(!animate);
    const ref = useRef<HTMLElement | null>(null);

    useEffect(() => {
        if (!animate || shown) return;
        const el = ref.current;
        if (!el) return;

        const io = new IntersectionObserver(
            entries => {
                if (entries.some(e => e.isIntersecting)) {
                    setShown(true);
                    io.disconnect();
                }
            },
            // A little way in, so a section announces itself just before it is
            // fully on screen rather than popping once it already is.
            { threshold: 0.08, rootMargin: '0px 0px -8% 0px' },
        );
        io.observe(el);

        const failsafe = window.setTimeout(() => setShown(true), REVEAL_FAILSAFE_MS);
        return () => {
            io.disconnect();
            window.clearTimeout(failsafe);
        };
    }, [animate, shown]);

    const Tag = as as React.ElementType;
    return (
        <Tag
            ref={ref as React.Ref<HTMLDivElement>}
            style={shown && delay ? { transitionDelay: `${delay}ms` } : undefined}
            className={[
                className,
                animate ? 'transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none' : '',
                animate && !shown ? 'opacity-0 translate-y-8' : 'opacity-100 translate-y-0',
            ].filter(Boolean).join(' ')}
        >
            {children}
        </Tag>
    );
};

// ── Magnetic button ─────────────────────────────────────────────────────────

/**
 * A button that leans toward the cursor as it approaches.
 *
 * The pull is applied to a wrapper and the label is pulled slightly further
 * than the body, which is what makes it read as weight rather than as the
 * whole thing sliding. `PULL` is deliberately small: this is the button that
 * starts a paid trial, and a target that runs away from the pointer is a
 * target people miss.
 *
 * The hit area is never moved by more than a few pixels and the button keeps
 * its own bounds, so this cannot cause a click to land somewhere else.
 */
const MAGNET_RADIUS = 90;   // px beyond the button where the pull begins
const PULL = 0.28;          // how much of the offset the button takes up
const MAX_SHIFT = 14;       // px, hard cap on how far it may actually move

export const MagneticButton: React.FC<
    React.ButtonHTMLAttributes<HTMLButtonElement> & { children: React.ReactNode }
> = ({ children, className = '', ...rest }) => {
    const enabled = usePointerEffects();
    const wrapRef = useRef<HTMLSpanElement | null>(null);
    const btnRef = useRef<HTMLButtonElement | null>(null);
    const labelRef = useRef<HTMLSpanElement | null>(null);
    const frame = useRef(0);

    useEffect(() => {
        if (!enabled) return;
        const wrap = wrapRef.current;
        const btn = btnRef.current;
        const label = labelRef.current;
        if (!wrap || !btn || !label) return;

        let targetX = 0, targetY = 0;

        /**
         * The button's box, cached.
         *
         * This listener sees every pointer move on the page, and
         * `getBoundingClientRect` forces layout. Measuring on each one is how
         * a decorative flourish turns into jank on the kind of machine a shop
         * actually owns, so the box is measured once and thrown away only
         * when something could have moved it. The transform does not count —
         * `getBoundingClientRect` reports the moved box, so re-measuring
         * while displaced would feed the pull back into itself.
         */
        let box: DOMRect | null = null;
        const invalidate = () => { box = null; };
        const boxOf = () => {
            if (!box) {
                const t = btn.style.transform;
                btn.style.transform = '';
                box = btn.getBoundingClientRect();
                btn.style.transform = t;
            }
            return box;
        };

        const apply = () => {
            frame.current = 0;
            btn.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
            label.style.transform = `translate3d(${targetX * 0.35}px, ${targetY * 0.35}px, 0)`;
        };
        const schedule = () => {
            if (!frame.current) frame.current = requestAnimationFrame(apply);
        };

        const onMove = (e: PointerEvent) => {
            const r = boxOf();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const dx = e.clientX - cx;
            const dy = e.clientY - cy;

            // Distance to the button's edge, not its centre, so a wide button
            // does not start pulling from halfway across the hero.
            const outsideX = Math.max(0, Math.abs(dx) - r.width / 2);
            const outsideY = Math.max(0, Math.abs(dy) - r.height / 2);
            const distance = Math.hypot(outsideX, outsideY);

            if (distance > MAGNET_RADIUS) {
                if (targetX || targetY) { targetX = 0; targetY = 0; schedule(); }
                return;
            }

            const strength = 1 - distance / MAGNET_RADIUS;
            let px = dx * PULL * strength;
            let py = dy * PULL * strength;

            // Clamp the magnitude. Without this the pull scales with half the
            // button's width, so the widest button on the page — this one —
            // lurches furthest, which is the opposite of what it should do.
            const mag = Math.hypot(px, py);
            if (mag > MAX_SHIFT) {
                px = (px / mag) * MAX_SHIFT;
                py = (py / mag) * MAX_SHIFT;
            }
            targetX = px;
            targetY = py;
            schedule();
        };

        const release = () => { targetX = 0; targetY = 0; schedule(); };

        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('resize', invalidate);
        // The box moves with the page, and this page scrolls inside a div.
        const scroller = findScroller(wrap);
        scroller.addEventListener('scroll', invalidate, { passive: true });
        wrap.addEventListener('pointerleave', release);
        // A press that ends anywhere should not leave the button displaced.
        window.addEventListener('blur', release);

        return () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('resize', invalidate);
            scroller.removeEventListener('scroll', invalidate);
            wrap.removeEventListener('pointerleave', release);
            window.removeEventListener('blur', release);
            if (frame.current) cancelAnimationFrame(frame.current);
            btn.style.transform = '';
            label.style.transform = '';
        };
    }, [enabled]);

    return (
        <span ref={wrapRef} className="inline-block">
            <button
                ref={btnRef}
                {...rest}
                className={`${className} ${enabled ? 'will-change-transform' : ''}`}
                style={enabled ? { transition: 'transform 220ms cubic-bezier(0.22,1,0.36,1)' } : undefined}
            >
                <span
                    ref={labelRef}
                    className="inline-flex items-center justify-center"
                    style={enabled ? { transition: 'transform 220ms cubic-bezier(0.22,1,0.36,1)' } : undefined}
                >
                    {children}
                </span>
            </button>
        </span>
    );
};

// ── Tilt card ───────────────────────────────────────────────────────────────

/**
 * Tips a card toward the cursor, with a soft highlight where the pointer is.
 *
 * `MAX_TILT` is small for a reason: these cards hold body text, and text on a
 * steeply rotated plane is genuinely harder to read. The effect should be felt
 * more than seen.
 */
const MAX_TILT = 6; // degrees

export const TiltCard: React.FC<{
    children: React.ReactNode;
    className?: string;
}> = ({ children, className = '' }) => {
    const enabled = usePointerEffects();
    const ref = useRef<HTMLDivElement | null>(null);
    const frame = useRef(0);

    useEffect(() => {
        if (!enabled) return;
        const el = ref.current;
        if (!el) return;

        let rx = 0, ry = 0, lift = 0;

        const apply = () => {
            frame.current = 0;
            el.style.transform =
                `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(0, ${lift}px, 0)`;
        };
        const schedule = () => {
            if (!frame.current) frame.current = requestAnimationFrame(apply);
        };

        const onMove = (e: PointerEvent) => {
            const r = el.getBoundingClientRect();
            const px = (e.clientX - r.left) / r.width;   // 0..1
            const py = (e.clientY - r.top) / r.height;   // 0..1
            ry = (px - 0.5) * 2 * MAX_TILT;
            rx = -(py - 0.5) * 2 * MAX_TILT;
            lift = -4;
            el.style.setProperty('--tilt-x', `${px * 100}%`);
            el.style.setProperty('--tilt-y', `${py * 100}%`);
            el.style.setProperty('--tilt-glow', '1');
            schedule();
        };
        const onLeave = () => {
            rx = 0; ry = 0; lift = 0;
            el.style.setProperty('--tilt-glow', '0');
            schedule();
        };

        el.addEventListener('pointermove', onMove, { passive: true });
        el.addEventListener('pointerleave', onLeave);
        return () => {
            el.removeEventListener('pointermove', onMove);
            el.removeEventListener('pointerleave', onLeave);
            if (frame.current) cancelAnimationFrame(frame.current);
            el.style.transform = '';
        };
    }, [enabled]);

    return (
        <div
            ref={ref}
            className={`${className} ${enabled ? 'relative will-change-transform' : ''}`}
            style={enabled
                ? {
                    transition: 'transform 300ms cubic-bezier(0.22,1,0.36,1)',
                    transformStyle: 'preserve-3d',
                }
                : undefined}
        >
            {enabled && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
                    style={{
                        opacity: 'var(--tilt-glow, 0)' as unknown as number,
                        background:
                            'radial-gradient(420px circle at var(--tilt-x,50%) var(--tilt-y,50%),'
                            + ' rgba(255,127,39,0.10), transparent 60%)',
                    }}
                />
            )}
            {children}
        </div>
    );
};

// ── Cursor spotlight ────────────────────────────────────────────────────────

/**
 * A warm glow that follows the cursor across a dark band.
 *
 * Scoped to a container rather than the whole page: on the light sections it
 * would be invisible at best and grubby at worst, and a single page-wide
 * overlay would have to sit above everything and then opt out of pointer
 * events everywhere. Here it is one absolutely-positioned layer inside the
 * section that wants it.
 */
export const CursorSpotlight: React.FC<{
    /** Radius of the glow in px. */
    size?: number;
    /** Any CSS colour; defaults to the brand orange at low alpha. */
    color?: string;
}> = ({ size = 520, color = 'rgba(255,127,39,0.16)' }) => {
    const enabled = usePointerEffects();
    const ref = useRef<HTMLDivElement | null>(null);
    const frame = useRef(0);

    useEffect(() => {
        if (!enabled) return;
        const el = ref.current;
        const host = el?.parentElement;
        if (!el || !host) return;

        let x = 0, y = 0;
        const apply = () => {
            frame.current = 0;
            el.style.setProperty('--sx', `${x}px`);
            el.style.setProperty('--sy', `${y}px`);
        };
        const onMove = (e: PointerEvent) => {
            const r = host.getBoundingClientRect();
            x = e.clientX - r.left;
            y = e.clientY - r.top;
            if (!frame.current) frame.current = requestAnimationFrame(apply);
        };
        const onEnter = () => { el.style.opacity = '1'; };
        const onLeave = () => { el.style.opacity = '0'; };

        host.addEventListener('pointermove', onMove, { passive: true });
        host.addEventListener('pointerenter', onEnter);
        host.addEventListener('pointerleave', onLeave);
        return () => {
            host.removeEventListener('pointermove', onMove);
            host.removeEventListener('pointerenter', onEnter);
            host.removeEventListener('pointerleave', onLeave);
            if (frame.current) cancelAnimationFrame(frame.current);
        };
    }, [enabled]);

    if (!enabled) return null;

    return (
        <div
            ref={ref}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500"
            style={{
                background: `radial-gradient(${size}px circle at var(--sx, 50%) var(--sy, 50%), ${color}, transparent 65%)`,
            }}
        />
    );
};

// ── Back to top ─────────────────────────────────────────────────────────────

/**
 * Appears once there is a meaningful way back, and scrolls the real scroller.
 *
 * `window.scrollTo(0, 0)` is the obvious implementation and it does nothing at
 * all in this app — see the note at the top of the file.
 */
export const BackToTop: React.FC<{ showAfter?: number }> = ({ showAfter = 700 }) => {
    const { anchorRef, past } = useScrolledPast(showAfter);
    const reduced = useReducedMotion();

    const toTop = () => animateScrollTo(findScroller(anchorRef.current), 0, reduced);

    return (
        <div ref={anchorRef as React.Ref<HTMLDivElement>}>
            <button
                type="button"
                onClick={toTop}
                aria-label="Back to top"
                // Hidden from the tab order when off screen: a focusable
                // control nobody can see is a trap for keyboard users.
                tabIndex={past ? 0 : -1}
                aria-hidden={!past}
                className={[
                    'fixed z-40 bottom-6 right-6 w-12 h-12 rounded-full grid place-items-center',
                    'bg-sp-navy text-white shadow-lg shadow-sp-navy/25 ring-1 ring-white/10',
                    'hover:bg-sp-navy-light focus-visible:outline-none focus-visible:ring-2',
                    'focus-visible:ring-sp-orange transition-all duration-300 motion-reduce:transition-none',
                    past ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none',
                ].join(' ')}
            >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="M12 19V5M12 5l-7 7M12 5l7 7"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            </button>
        </div>
    );
};
