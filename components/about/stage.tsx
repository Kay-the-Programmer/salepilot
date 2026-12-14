import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../landing/motion';
import { formatMoneyByCode } from '../../utils/currency';

/**
 * The parts every scene of the About tour is built from.
 *
 * The tour is meant to be screen-recorded and talked over, so the visuals have
 * to be legible at video size and they have to move on a clock somebody can
 * narrate to. Two rules follow from that, and both live here:
 *
 *  - A scene's visual is a pure function of a STEP index, and {@link useSteps}
 *    is the only clock. Nothing animates off a scroll position or a pointer,
 *    because neither exists in a recording.
 *  - A visual is mounted only while its scene is on stage, so it always starts
 *    at step 0 when the narrator gets to it — no scene is half-played when the
 *    tour arrives at it, and nothing animates behind an invisible slide.
 *
 * Everything is drawn in the app's own tokens, exactly as the landing-page
 * demos are, rather than screenshotted: sharp at any recording resolution,
 * correct in light and dark, and unable to go stale the way a PNG does.
 */

/**
 * Whether the tour is playing, read by every clock inside a scene.
 *
 * Pausing has to stop the WHOLE frame, not just the timeline: a presenter who
 * hits Space to answer a question and then watches the screen carry on
 * animating behind them has not really paused anything. The page puts its own
 * run state in here and {@link useSteps} obeys it, so one key freezes the
 * captions and the picture together.
 */
const RunningContext = React.createContext(true);
export const TourRunning = RunningContext.Provider;

export const money = (n: number) => formatMoneyByCode(n, 'ZMW');

/**
 * The clock a scene's visual runs on.
 *
 * Advances 0 → count-1 and then stops; `loop` keeps it going round. `ms` is
 * either one duration for every step or the duration of each step in turn,
 * which is how a scene holds on the frame that makes its point.
 *
 * Someone who has asked not to be animated is given the LAST step — the
 * finished state, which is the one that carries the information — rather than
 * a blank panel.
 */
export const useSteps = (
    count: number,
    ms: number | number[],
    opts?: { loop?: boolean },
): number => {
    const reduced = useReducedMotion();
    const running = useContext(RunningContext);
    const [i, setI] = useState(0);
    const loop = !!opts?.loop;

    useEffect(() => {
        if (reduced || count <= 1 || !running) return;
        if (!loop && i >= count - 1) return;
        const hold = Array.isArray(ms) ? (ms[i] ?? ms[ms.length - 1]) : ms;
        const t = window.setTimeout(() => setI(n => (n + 1) % count), hold);
        return () => window.clearTimeout(t);
        // `ms` is a literal in every caller, so it is stable by construction.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [i, count, loop, reduced, running]);

    return reduced ? count - 1 : i;
};

/**
 * A number arriving rather than appearing.
 *
 * Only for figures the tour is making a point of — a total, a profit, a
 * variance. Counting up every number on screen would be noise.
 */
export const CountUp: React.FC<{
    to: number;
    ms?: number;
    format?: (n: number) => string;
    className?: string;
}> = ({ to, ms = 900, format = money, className = '' }) => {
    const reduced = useReducedMotion();
    const [n, setN] = useState(reduced ? to : 0);

    useEffect(() => {
        if (reduced) { setN(to); return; }
        let raf = 0;
        const t0 = performance.now();
        const tick = (now: number) => {
            const p = Math.min(1, (now - t0) / ms);
            // Ease out, so it lands rather than stops.
            setN(to * (1 - Math.pow(1 - p, 3)));
            if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [to, ms, reduced]);

    return <span className={`tnum tabular-nums ${className}`}>{format(Math.round(n))}</span>;
};

/**
 * A device screen.
 *
 * The same chrome as the landing-page till demo — a dot, what the screen is,
 * and a status on the right — so the tour and the front page look like the
 * same product, because they are.
 */
export const Screen: React.FC<{
    title: string;
    right?: React.ReactNode;
    foot?: React.ReactNode;
    className?: string;
    children: React.ReactNode;
}> = ({ title, right, foot, className = '', children }) => (
    <div
        aria-hidden="true"
        className={`select-none rounded-2xl border border-black/10 bg-surface shadow-2xl shadow-black/40 overflow-hidden ${className}`}
    >
        <div className="flex items-center gap-2 px-3 h-10 border-b border-brand-border bg-surface-variant/60 shrink-0">
            <span className="w-2 h-2 rounded-full bg-sp-orange shrink-0" />
            <span className="text-[11px] font-bold text-brand-text truncate">{title}</span>
            {right && <span className="ml-auto shrink-0">{right}</span>}
        </div>
        <div className="p-2.5">{children}</div>
        {foot && (
            <div className="px-3 py-2.5 border-t border-brand-border bg-surface-variant/40 flex items-center gap-2 text-[10px]">
                {foot}
            </div>
        )}
    </div>
);

/** A status chip for the screen's top bar. */
export const Status: React.FC<{
    tone?: 'ok' | 'warn' | 'idle';
    children: React.ReactNode;
}> = ({ tone = 'idle', children }) => {
    const skin = tone === 'ok'
        ? 'bg-success/15 text-success'
        : tone === 'warn'
            ? 'bg-warning/20 text-warning'
            : 'bg-brand-border/50 text-brand-text-muted';
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors duration-500 ${skin}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${tone === 'ok' ? 'bg-success' : tone === 'warn' ? 'bg-warning' : 'bg-brand-text-muted'}`} />
            {children}
        </span>
    );
};

/** A row in any of the tour's lists. `state` drives how it arrives. */
export const Row: React.FC<{
    on?: boolean;
    tone?: 'plain' | 'ok' | 'warn' | 'lead';
    className?: string;
    children: React.ReactNode;
}> = ({ on = true, tone = 'plain', className = '', children }) => {
    const skin = tone === 'ok'
        ? 'bg-success/10 border-success/30'
        : tone === 'warn'
            ? 'bg-warning/10 border-warning/30'
            : tone === 'lead'
                ? 'bg-primary/10 border-primary/30'
                : 'bg-surface-variant/50 border-transparent';
    return (
        <div
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 transition-all duration-300 ${skin} ${
                on ? 'opacity-100' : 'opacity-0 translate-y-1'
            } ${className}`}
        >
            {children}
        </div>
    );
};

/** ✓ in a disc. Used wherever the tour shows a step completing. */
export const Tick: React.FC<{ className?: string }> = ({ className = '' }) => (
    <span className={`shrink-0 grid place-items-center rounded-full bg-success/15 text-success font-bold ${className}`}>
        ✓
    </span>
);

/** A shelf / progress bar. */
export const Bar: React.FC<{ pct: number; tone?: 'ok' | 'warn' | 'lead' }> = ({ pct, tone = 'lead' }) => (
    <div className="h-1.5 rounded-full bg-brand-border/60 overflow-hidden">
        <div
            className={`h-full rounded-full transition-[width] duration-700 ease-out ${
                tone === 'warn' ? 'bg-warning' : tone === 'ok' ? 'bg-success' : 'bg-primary'
            }`}
            style={{ width: `${Math.max(3, Math.min(100, pct))}%` }}
        />
    </div>
);

/** A small labelled figure — the unit the tour's summary strips are made of. */
export const Figure: React.FC<{
    label: string;
    value: React.ReactNode;
    tone?: 'plain' | 'ok' | 'warn';
    lead?: boolean;
    on?: boolean;
}> = ({ label, value, tone = 'plain', lead = false, on = true }) => (
    <div className={`px-2 py-2.5 text-center transition-opacity duration-300 ${on ? 'opacity-100' : 'opacity-50'}`}>
        <p className="text-[9px] font-bold uppercase tracking-wider text-brand-text-muted">{label}</p>
        <p
            className={`font-extrabold tnum leading-tight ${lead ? 'text-sm sm:text-base' : 'text-xs sm:text-[13px]'} ${
                tone === 'ok' ? 'text-success' : tone === 'warn' ? 'text-warning' : 'text-brand-text'
            }`}
        >
            {value}
        </p>
    </div>
);

/**
 * Whether the tour may run at all: it stops dead on a background tab.
 *
 * A 3-minute autoplaying timeline left running behind another window is pure
 * battery on somebody's phone, and worse, it would have moved on by the time
 * they came back.
 */
export const usePageVisible = (): boolean => {
    const [visible, setVisible] = useState(true);
    useEffect(() => {
        const sync = () => setVisible(!document.hidden);
        sync();
        document.addEventListener('visibilitychange', sync);
        return () => document.removeEventListener('visibilitychange', sync);
    }, []);
    return visible;
};

/** Tracks the latest value without re-running an effect that reads it. */
export const useLatest = <T,>(value: T) => {
    const ref = useRef(value);
    ref.current = value;
    return ref;
};

/**
 * Blow a scene's screen up to fill the frame it is given.
 *
 * The screens are drawn small — 9, 10 and 11 pixel type, the size this UI
 * really is on a phone — and a recording wants them filling a 1080p frame.
 * Rewriting every size for the video would fork them from the product, so the
 * whole screen is laid out at one fixed design width and scaled to fit
 * instead. Everything keeps its proportions, the type stays the type the
 * product uses, and one number here changes the size of all sixteen scenes.
 *
 * A transform rather than a width, deliberately: the layout is computed once
 * at `base` and never reflows, so nothing inside re-wraps or re-rounds as the
 * window changes — which is what would make a recording jitter. Nothing sets
 * `will-change` here, so the browser rasterises the text at its final size and
 * it stays sharp however far it is blown up.
 */
export const Fit: React.FC<{
    base?: number;
    max?: number;
    className?: string;
    children: React.ReactNode;
}> = ({ base = 420, max = 3.4, className = '', children }) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const innerRef = useRef<HTMLDivElement | null>(null);
    const [k, setK] = useState(1);

    useLayoutEffect(() => {
        const host = hostRef.current;
        const inner = innerRef.current;
        if (!host || !inner) return;

        const measure = () => {
            const box = host.getBoundingClientRect();
            // The transform does not touch the layout box, so this is the
            // unscaled height and there is no feedback loop.
            const h = inner.offsetHeight;
            if (!h || !box.width || !box.height) return;
            setK(Math.max(0.6, Math.min(max, Math.min(box.width / base, box.height / h))));
        };

        measure();
        if (typeof ResizeObserver !== 'function') return;
        const ro = new ResizeObserver(measure);
        ro.observe(host);
        ro.observe(inner);
        return () => ro.disconnect();
    }, [base, max]);

    return (
        <div ref={hostRef} className={`relative w-full h-full grid place-items-center ${className}`}>
            <div
                ref={innerRef}
                style={{ width: base, transform: `scale(${k})` }}
                className="origin-center transition-transform duration-500 ease-out motion-reduce:transition-none"
            >
                {children}
            </div>
        </div>
    );
};
