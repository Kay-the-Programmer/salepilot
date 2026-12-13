import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './motion';

/**
 * The offline queue, emptying.
 *
 * This section used to sit beside `offline.png` — decorative art, not the
 * product, next to the page's strongest and least believable claim. A shop
 * owner who has been told "it works offline" before has every reason to want
 * to see what that means. So: the tickets taken with no signal, waiting, then
 * going up one by one when the line returns.
 *
 * It depicts the real queue — sales and refunds hold on the device, each with
 * an idempotency key so the server cannot take one twice, and nothing is
 * dropped. See the offline sync work in the app itself.
 */

type Row = { id: string; label: string; amount: string };

const QUEUE: Row[] = [
    { id: 'a', label: 'Sale #1043', amount: 'K411' },
    { id: 'b', label: 'Sale #1044', amount: 'K96' },
    { id: 'c', label: 'Refund #12', amount: '−K42' },
];

/** -1 = still offline. 0..n = that many sent. */
const SCRIPT: { sent: number; online: boolean; ms: number }[] = [
    { sent: -1, online: false, ms: 2000 },
    { sent: 0, online: true, ms: 700 },
    { sent: 1, online: true, ms: 650 },
    { sent: 2, online: true, ms: 650 },
    { sent: 3, online: true, ms: 2600 },
];

/**
 * `tone` is where it is drawn. "onNavy" is the glass panel inside the dark
 * offline section; "card" is a device screen, to sit beside the till and the
 * stock list in the hero without looking like it came from another product.
 */
const SyncDemo: React.FC<{ className?: string; tone?: 'onNavy' | 'card' }> = ({
    className = '',
    tone = 'onNavy',
}) => {
    const card = tone === 'card';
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
        const t = window.setTimeout(() => setI(n => (n + 1) % SCRIPT.length), SCRIPT[i].ms);
        return () => window.clearTimeout(t);
    }, [live, reduced, i]);

    // Held still, the honest frame is the one that makes the point: everything sent.
    const frame = reduced ? SCRIPT[SCRIPT.length - 1] : SCRIPT[i];
    const done = frame.sent >= QUEUE.length;

    return (
        <div
            ref={hostRef}
            aria-hidden="true"
            className={`select-none rounded-2xl ${card
                ? 'border border-black/10 bg-surface shadow-2xl shadow-black/40 p-4'
                : 'border border-white/10 bg-white/[0.06] backdrop-blur-sm p-4 sm:p-5'
                } ${className}`}
        >
            <div className={`flex items-center gap-2 pb-3 border-b ${card ? 'border-brand-border' : 'border-white/10'}`}>
                <span className={`text-sm font-bold ${card ? 'text-brand-text' : 'text-white'}`}>This device</span>
                <span
                    className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors duration-500 ${frame.online
                        ? (card ? 'bg-success/15 text-success' : 'bg-emerald-400/15 text-emerald-300')
                        : (card ? 'bg-warning/20 text-warning' : 'bg-amber-400/15 text-amber-300')
                        }`}
                >
                    <span className={`w-1.5 h-1.5 rounded-full ${frame.online
                        ? (card ? 'bg-success' : 'bg-emerald-400')
                        : (card ? 'bg-warning' : 'bg-amber-400')}`} />
                    {frame.online ? 'Back online' : 'No connection'}
                </span>
            </div>

            <ul className="py-2">
                {QUEUE.map((r, n) => {
                    const sent = frame.sent > n;
                    return (
                        <li key={r.id} className={`flex items-center gap-3 py-2.5 border-b last:border-0 ${card ? 'border-brand-border/60' : 'border-white/5'}`}>
                            <span
                                className={`w-5 h-5 rounded-full grid place-items-center text-[10px] font-bold shrink-0 transition-colors duration-300 ${sent
                                    ? (card ? 'bg-success/20 text-success' : 'bg-emerald-400/20 text-emerald-300')
                                    : (card ? 'bg-surface-variant text-brand-text-muted' : 'bg-white/10 text-white/50')
                                    }`}
                            >
                                {sent ? '✓' : '•'}
                            </span>
                            <span className={`text-sm font-semibold ${card ? 'text-brand-text' : 'text-white/90'}`}>{r.label}</span>
                            <span className={`text-sm tnum ml-auto ${card ? 'text-brand-text-muted' : 'text-white/60'}`}>{r.amount}</span>
                            <span
                                className={`w-[86px] text-right text-[11px] font-bold transition-colors duration-300 ${sent
                                    ? (card ? 'text-success' : 'text-emerald-300')
                                    : (card ? 'text-brand-text-muted' : 'text-white/40')
                                    }`}
                            >
                                {sent ? 'Sent' : 'Held here'}
                            </span>
                        </li>
                    );
                })}
            </ul>

            <div className={`pt-3 border-t flex items-center gap-2 ${card ? 'border-brand-border' : 'border-white/10'}`}>
                <span className={`text-xs ${card ? 'text-brand-text-muted' : 'text-white/60'}`}>
                    {done
                        ? 'All caught up — nothing entered twice'
                        : frame.online
                            ? 'Sending…'
                            : 'Takings keep running. Nothing is lost.'}
                </span>
                <span className={`ml-auto text-xs font-bold tnum ${card ? 'text-brand-text' : 'text-white/80'}`}>
                    {Math.max(0, QUEUE.length - Math.max(0, frame.sent))} waiting
                </span>
            </div>
        </div>
    );
};

export default SyncDemo;
