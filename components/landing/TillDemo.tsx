import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useReducedMotion } from './motion';
import { formatMoneyByCode } from '../../utils/currency';

/**
 * The till, running, in the hero.
 *
 * The page used to describe point-of-sale software without ever showing any.
 * Half the hero was empty navy, and a shopkeeper deciding whether this is for
 * them had nothing to look at — the trade photos further down are stock art of
 * shops, not of the product.
 *
 * So this is the real thing, rebuilt small: the same two-tap checkout the till
 * actually does (tap items, Pay, tap a tender, done), the same tenders a new
 * store is seeded with, kwacha, and the offline behaviour the page claims a
 * screen above. Nothing here is a capability SalePilot does not have — if the
 * till changes, this must change with it.
 *
 * It is drawn in the app's own tokens rather than screenshotted, so it is sharp
 * at any size, follows light and dark, weighs nothing on a slow line, and
 * cannot go stale as a PNG does.
 *
 * It stops when it cannot be seen — scrolled away or the tab in the background —
 * because a looping animation nobody is watching is just battery on somebody's
 * cheap phone. `prefers-reduced-motion` gets the finished sale, held still.
 */

type Line = { id: string; name: string; price: number; cost: number; qty: number };

/**
 * A tuck-shop basket. Ordinary Zambian shelf prices, and ordinary grocery
 * margins against them — thin, because they are thin. An inflated profit here
 * would be the one thing on this page a shopkeeper could tell was a lie.
 */
const CATALOGUE: { id: string; name: string; short: string; price: number; cost: number }[] = [
    { id: 'mealie', name: 'Mealie meal 25kg', short: 'Mealie 25kg', price: 280, cost: 248 },
    { id: 'oil', name: 'Cooking oil 2L', short: 'Oil 2L', price: 95, cost: 82 },
    { id: 'eggs', name: 'Eggs ×30', short: 'Eggs ×30', price: 85, cost: 72 },
    { id: 'sugar', name: 'Sugar 1kg', short: 'Sugar 1kg', price: 42, cost: 35 },
    { id: 'bread', name: 'Bread', short: 'Bread', price: 18, cost: 13 },
    { id: 'soap', name: 'Washing soap', short: 'Soap', price: 15, cost: 11 },
];

const byId = (id: string) => CATALOGUE.find(p => p.id === id)!;

/** The tenders a new store is seeded with. Same list the real till offers. */
const TENDERS = [
    { id: 'cash', label: 'Cash' },
    { id: 'airtel', label: 'Airtel Money' },
    { id: 'mtn', label: 'MTN MoMo' },
    { id: 'card', label: 'Card' },
];

type Phase = 'ringing' | 'tender' | 'paid';

type Frame =
    | { do: 'tap'; id: string; ms: number }
    | { do: 'offline'; ms: number }
    | { do: 'pay'; ms: number }
    | { do: 'tender'; id: string; ms: number }
    | { do: 'reset'; ms: number };

/**
 * One sale, start to finish. The connection drops mid-ticket on purpose: that
 * is the claim this page makes hardest, and it is easier to believe once seen.
 */
const SCRIPT: Frame[] = [
    { do: 'tap', id: 'mealie', ms: 1050 },
    { do: 'tap', id: 'bread', ms: 850 },
    { do: 'offline', ms: 900 },
    { do: 'tap', id: 'oil', ms: 900 },
    { do: 'tap', id: 'bread', ms: 1000 },
    { do: 'pay', ms: 1500 },
    { do: 'tender', id: 'airtel', ms: 2600 },
    { do: 'reset', ms: 900 },
];

type State = {
    lines: Line[];
    phase: Phase;
    online: boolean;
    flash: string | null;
    tender: string | null;
    sale: number;
};

const START: State = { lines: [], phase: 'ringing', online: true, flash: null, tender: null, sale: 1042 };

const reduce = (s: State, f: Frame): State => {
    switch (f.do) {
        case 'tap': {
            const p = byId(f.id);
            const has = s.lines.find(l => l.id === p.id);
            return {
                ...s,
                flash: p.id,
                lines: has
                    ? s.lines.map(l => (l.id === p.id ? { ...l, qty: l.qty + 1 } : l))
                    : [...s.lines, { id: p.id, name: p.name, price: p.price, cost: p.cost, qty: 1 }],
            };
        }
        case 'offline':
            return { ...s, online: false, flash: null };
        case 'pay':
            return { ...s, phase: 'tender', flash: null };
        case 'tender':
            return { ...s, phase: 'paid', tender: f.id };
        case 'reset':
            return { ...START, sale: s.sale + 1 };
    }
};

/** The finished sale, for anyone who has asked not to be animated. */
const STILL: State = SCRIPT.reduce<State>(
    (s, f) => (f.do === 'reset' ? s : reduce(s, f)),
    { ...START, flash: null },
);

const TillDemo: React.FC<{ className?: string }> = ({ className = '' }) => {
    const reduced = useReducedMotion();
    const [state, apply] = useReducer(reduce, START);
    const [live, setLive] = useState(false);
    const hostRef = useRef<HTMLDivElement | null>(null);
    const step = useRef(0);

    // Only while it is on screen and the tab is in front.
    useEffect(() => {
        if (reduced) return;
        const host = hostRef.current;
        if (!host || typeof IntersectionObserver !== 'function') { setLive(true); return; }
        let seen = false;
        const sync = () => setLive(seen && !document.hidden);
        const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { threshold: 0.2 });
        io.observe(host);
        document.addEventListener('visibilitychange', sync);
        return () => { io.disconnect(); document.removeEventListener('visibilitychange', sync); };
    }, [reduced]);

    useEffect(() => {
        if (!live || reduced) return;
        let timer = 0;
        const tick = () => {
            const frame = SCRIPT[step.current % SCRIPT.length];
            step.current += 1;
            apply(frame);
            timer = window.setTimeout(tick, frame.ms);
        };
        timer = window.setTimeout(tick, 650);
        return () => window.clearTimeout(timer);
    }, [live, reduced]);

    const shown = reduced ? STILL : state;
    const total = useMemo(
        () => shown.lines.reduce((n, l) => n + l.price * l.qty, 0),
        [shown.lines],
    );
    const count = shown.lines.reduce((n, l) => n + l.qty, 0);
    const money = (n: number) => formatMoneyByCode(n, 'ZMW');
    const settled = shown.phase === 'paid';

    const costTotal = shown.lines.reduce((n, l) => n + l.cost * l.qty, 0);

    /**
     * What the hero promises, worked out in front of the visitor: takings,
     * what the goods cost, and what is actually left. Every till shows the
     * first number. The third is the one a shopkeeper cannot get from a
     * cash box, and the reason to read the rest of the page — so it is shown
     * happening rather than claimed in a sentence.
     */
    // An empty ticket has nothing to say yet: "−0 items" is noise.
    const CHAIN: { label: string; value: string; lead?: boolean }[] = count === 0
        ? [{ label: 'Took', value: '—' }, { label: 'Goods cost', value: '—' }, { label: 'Profit', value: '—', lead: true }]
        : [
            { label: 'Took', value: money(total) },
            { label: 'Goods cost', value: `−${money(costTotal)}` },
            { label: 'Profit', value: money(total - costTotal), lead: true },
        ];

    return (
        <div
            ref={hostRef}
            aria-hidden="true"
            className={`select-none rounded-2xl border border-black/10 bg-surface shadow-2xl shadow-black/40 overflow-hidden ${className}`}
        >
            {/* Top bar — what the real till shows: who is on, and the line */}
            <div className="flex items-center gap-2 px-3 h-10 border-b border-brand-border bg-surface-variant/60">
                <span className="w-2 h-2 rounded-full bg-sp-orange shrink-0" />
                <span className="text-[11px] font-bold text-brand-text">Till · Shop</span>
                <span
                    className={`ml-auto inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors duration-500 ${shown.online
                        ? 'bg-success/15 text-success'
                        : 'bg-warning/20 text-warning'
                        }`}
                >
                    <span className={`w-1.5 h-1.5 rounded-full ${shown.online ? 'bg-success' : 'bg-warning'}`} />
                    {shown.online ? 'Online' : 'Offline'}
                </span>
            </div>

            <div className="grid grid-cols-5 min-h-[260px] sm:min-h-[300px]">
                {/* Products — hidden on the narrowest phones, where the ticket is the point */}
                <div className="hidden min-[420px]:block col-span-2 border-r border-brand-border p-2.5 bg-background">
                    <div className="h-7 rounded-md border border-brand-border bg-surface flex items-center px-2 mb-2">
                        <span className="text-[10px] text-brand-text-muted">Search or scan…</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                        {CATALOGUE.map(p => {
                            const hot = shown.flash === p.id;
                            return (
                                <div
                                    key={p.id}
                                    className={`rounded-lg border p-1.5 transition-all duration-200 ${hot
                                        ? 'border-primary bg-primary/10 scale-[0.97]'
                                        : 'border-brand-border bg-surface'
                                        }`}
                                >
                                    <p className="text-[9px] font-semibold leading-tight text-brand-text truncate">{p.short}</p>
                                    <p className="text-[9px] font-bold text-brand-text-muted mt-0.5 tnum">{money(p.price)}</p>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* The ticket */}
                <div className="col-span-5 min-[420px]:col-span-3 flex flex-col">
                    <div className="flex-1 p-2.5 space-y-1.5 min-h-[150px]">
                        {shown.phase === 'paid' ? (
                            <div className="h-full min-h-[150px] flex flex-col items-center justify-center text-center px-3">
                                <div className="w-9 h-9 rounded-full bg-success/15 grid place-items-center">
                                    <span className="text-success text-base font-bold">✓</span>
                                </div>
                                <p className="mt-2 text-sm font-extrabold text-brand-text tnum">{money(total)} paid</p>
                                <p className="text-[10px] text-brand-text-muted mt-0.5">
                                    {TENDERS.find(t => t.id === shown.tender)?.label} · Sale #{shown.sale}
                                </p>
                                <p className={`mt-2 text-[10px] font-semibold ${shown.online ? 'text-success' : 'text-warning'}`}>
                                    {shown.online ? 'Receipt sent' : 'Saved here — syncs when the line returns'}
                                </p>
                            </div>
                        ) : shown.lines.length === 0 ? (
                            <p className="text-[10px] text-brand-text-muted py-6 text-center">Nothing on the ticket yet</p>
                        ) : (
                            shown.lines.map(l => (
                                <div
                                    key={l.id}
                                    className="flex items-center gap-2 rounded-lg bg-surface-variant/50 px-2 py-1.5 animate-[tdIn_260ms_ease-out]"
                                >
                                    <span className="w-4 h-4 rounded bg-primary/15 text-primary text-[9px] font-bold grid place-items-center shrink-0 tnum">
                                        {l.qty}
                                    </span>
                                    <span className="text-[10px] font-semibold text-brand-text truncate flex-1 min-w-0">{l.name}</span>
                                    <span className="text-[10px] font-bold text-brand-text tnum">{money(l.price * l.qty)}</span>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Foot — one action, as the real checkout now is */}
                    <div className="border-t border-brand-border p-2.5 bg-surface">
                        {shown.phase === 'paid' ? (
                            // The sale is closed; offering Pay again under it
                            // would be nonsense.
                            <div className="h-9 rounded-lg border border-brand-border grid place-items-center text-[10px] font-bold text-brand-text-muted">
                                New sale
                            </div>
                        ) : shown.phase === 'tender' ? (
                            <div className="grid grid-cols-2 gap-1.5 animate-[tdIn_220ms_ease-out]">
                                {TENDERS.map(t => (
                                    <div
                                        key={t.id}
                                        className={`h-9 rounded-lg border grid place-items-center text-[10px] font-bold transition-colors duration-200 ${shown.tender === t.id
                                            ? 'border-sp-orange bg-sp-orange text-white'
                                            : 'border-brand-border bg-surface text-brand-text'
                                            }`}
                                    >
                                        {t.label}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <>
                                <div className="flex items-baseline justify-between mb-2">
                                    <span className="text-[10px] text-brand-text-muted">
                                        {count} item{count === 1 ? '' : 's'}
                                    </span>
                                    <span className="text-lg font-extrabold text-brand-text tnum tabular-nums">{money(total)}</span>
                                </div>
                                <div
                                    className={`h-9 rounded-lg grid place-items-center text-xs font-bold text-white transition-opacity duration-200 ${count === 0 ? 'bg-sp-orange/40' : 'bg-sp-orange'
                                        }`}
                                >
                                    Pay
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Sale → stock → books, in that order, once the sale closes. */}
            <div className="grid grid-cols-3 border-t border-brand-border bg-surface-variant/40">
                {CHAIN.map((c, i) => (
                    <div
                        key={c.label}
                        className={`relative px-2 py-2.5 text-center border-r border-brand-border last:border-r-0 transition-opacity duration-300 ${settled ? 'opacity-100' : 'opacity-55'
                            }`}
                        style={settled && !reduced
                            ? { animation: `tdPop 420ms ease-out ${i * 230}ms both` }
                            : undefined}
                    >
                        {i > 0 && (
                            <span
                                aria-hidden="true"
                                className="absolute -left-[6px] top-1/2 -translate-y-1/2 text-sm font-bold text-brand-text-muted"
                                style={settled && !reduced
                                    ? { animation: `tdFlow 300ms ease-out ${i * 230 - 90}ms both` }
                                    : undefined}
                            >
                                ›
                            </span>
                        )}
                        <p className="text-[9px] font-bold uppercase tracking-wider text-brand-text-muted">{c.label}</p>
                        <p className={`font-extrabold tnum leading-tight ${c.lead ? 'text-sm sm:text-base' : 'text-xs sm:text-[13px]'
                            } ${settled && c.lead ? 'text-success' : settled ? 'text-brand-text' : 'text-brand-text-muted'}`}>
                            {c.value}
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default TillDemo;
