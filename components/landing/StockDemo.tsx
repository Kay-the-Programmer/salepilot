import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './motion';

/**
 * The shelf counting itself down.
 *
 * Third hero slide: the problem is running out of the one thing that sells
 * while a slow mover sits on the shelf for months — and only finding out when
 * a customer asks for it. So the counts tick down as the day's sales go
 * through, and the fast mover crosses its reorder level and raises a flag
 * before it hits nothing.
 *
 * Reorder levels and low-stock warnings are real: the till keeps the count,
 * and `services/reorder.ts` decides what wants buying. Nothing here is
 * invented.
 */

type Item = { name: string; start: number; reorder: number; sold: number[] };

/** `sold` is the running count at each step of the script. */
const ITEMS: Item[] = [
    { name: 'Mealie meal 25kg', start: 14, reorder: 6, sold: [0, 2, 4, 6, 9] },
    { name: 'Cooking oil 2L', start: 22, reorder: 8, sold: [0, 1, 2, 3, 4] },
    { name: 'Sugar 1kg', start: 31, reorder: 10, sold: [0, 1, 1, 2, 3] },
];

const STEPS = ITEMS[0].sold.length;

const StockDemo: React.FC<{ className?: string }> = ({ className = '' }) => {
    const reduced = useReducedMotion();
    const [i, setI] = useState(0);
    const [live, setLive] = useState(false);
    const hostRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (reduced) return;
        const host = hostRef.current;
        if (!host || typeof IntersectionObserver !== 'function') { setLive(true); return; }
        let seen = false;
        const sync = () => setLive(seen && !document.hidden);
        const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { threshold: 0.3 });
        io.observe(host);
        document.addEventListener('visibilitychange', sync);
        return () => { io.disconnect(); document.removeEventListener('visibilitychange', sync); };
    }, [reduced]);

    useEffect(() => {
        if (!live || reduced) return;
        // A long hold on the last step: that is the frame with the warning on it.
        const t = window.setTimeout(() => setI(n => (n + 1) % STEPS), i === STEPS - 1 ? 3200 : 1100);
        return () => window.clearTimeout(t);
    }, [live, reduced, i]);

    // Held still, show the frame that makes the point.
    const step = reduced ? STEPS - 1 : i;

    return (
        <div
            ref={hostRef}
            aria-hidden="true"
            className={`select-none rounded-2xl border border-black/10 bg-surface shadow-2xl shadow-black/40 overflow-hidden ${className}`}
        >
            <div className="flex items-center gap-2 px-3 h-10 border-b border-brand-border bg-surface-variant/60">
                <span className="w-2 h-2 rounded-full bg-sp-orange shrink-0" />
                <span className="text-[11px] font-bold text-brand-text">Stock · today</span>
                <span className="ml-auto text-[10px] font-semibold text-brand-text-muted">Counting as you sell</span>
            </div>

            <ul className="p-2.5 space-y-1.5">
                {ITEMS.map(it => {
                    const left = it.start - it.sold[step];
                    const low = left <= it.reorder;
                    // How full the shelf is, against the level it started at.
                    const pct = Math.max(4, Math.round((left / it.start) * 100));
                    return (
                        <li key={it.name} className="rounded-lg bg-surface-variant/50 px-2.5 py-2">
                            <div className="flex items-baseline gap-2">
                                <span className="text-[11px] font-semibold text-brand-text truncate flex-1 min-w-0">
                                    {it.name}
                                </span>
                                <span className={`text-sm font-extrabold tnum ${low ? 'text-warning' : 'text-brand-text'}`}>
                                    {left}
                                </span>
                                <span className="text-[9px] text-brand-text-muted">left</span>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded-full bg-brand-border/60 overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-[width] duration-700 ease-out ${low ? 'bg-warning' : 'bg-primary'}`}
                                    style={{ width: `${pct}%` }}
                                />
                            </div>
                            {low && (
                                <p className="mt-1.5 text-[10px] font-bold text-warning animate-[tdIn_300ms_ease-out]">
                                    Below {it.reorder} — time to buy more
                                </p>
                            )}
                        </li>
                    );
                })}
            </ul>

            <div className="px-3 py-2.5 border-t border-brand-border bg-surface-variant/40 flex items-center gap-2">
                <span className="text-[10px] text-brand-text-muted">No counting after hours.</span>
                <span className="ml-auto text-[10px] font-bold text-primary">Buy stock →</span>
            </div>
        </div>
    );
};

export default StockDemo;
