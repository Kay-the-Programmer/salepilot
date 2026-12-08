import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CustomerOrder, StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';
import PosIcon from './PosIcon';

/**
 * The till's "an order has just come in" alarm.
 *
 * A customer who orders from a table has no way of knowing whether anyone saw
 * it. They sit there believing they have ordered. So this is deliberately the
 * loudest thing on the till:
 *
 *   - a bar across the top of the screen, in the colour nothing else uses,
 *     that STAYS until the order is dealt with rather than fading like a toast;
 *   - a chime, repeated every forty seconds while something is still waiting,
 *     because a till in a bar is looked at less often than it is walked past;
 *   - the tab title, so a till left on another screen still shows the count;
 *   - how long the oldest has waited, counting up, because that number is the
 *     one the customer is feeling.
 *
 * All of it can be silenced with one tap, and the mute is remembered — a
 * manager who finds it maddening must have a way out that is not "stop using
 * table codes".
 */

const MUTE_KEY = 'salepilot.pos.orderChimeMuted';

/** "3 min" — on a floor, how long they have waited is the whole story. */
const waitedFor = (iso?: string | null): string => {
    if (!iso) return '';
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    return `${hours}h ${mins % 60}m ago`;
};

/**
 * Two notes, synthesised rather than loaded.
 *
 * A sound file is one more thing to ship, cache and have blocked; an oscillator
 * is always there and always the same. It is a doorbell, not an alarm: a venue
 * hears this all evening.
 */
const useChime = (muted: boolean) => {
    const ctxRef = useRef<AudioContext | null>(null);

    return useCallback(() => {
        if (muted) return;
        try {
            const Ctor: typeof AudioContext | undefined =
                (window as any).AudioContext || (window as any).webkitAudioContext;
            if (!Ctor) return;
            if (!ctxRef.current) ctxRef.current = new Ctor();
            const ctx = ctxRef.current;
            // A browser that has not seen a gesture yet keeps the context
            // suspended. A till gets tapped constantly, so the next one frees it.
            if (ctx.state === 'suspended') void ctx.resume();

            const ring = (freq: number, at: number) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
                gain.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + at + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.45);
                osc.connect(gain).connect(ctx.destination);
                osc.start(ctx.currentTime + at);
                osc.stop(ctx.currentTime + at + 0.5);
            };
            ring(880, 0);      // A5
            ring(1174.7, 0.18); // D6 — rising, which reads as "something arrived"
        } catch { /* a till with no audio is still a working till */ }
    }, [muted]);
};

interface NewOrderAlertProps {
    /** Orders still waiting to be taken. */
    waiting: CustomerOrder[];
    storeSettings: StoreSettings;
    /** Take me to the queue. */
    onOpen: () => void;
}

export const NewOrderAlert: React.FC<NewOrderAlertProps> = ({ waiting, storeSettings, onOpen }) => {
    const [muted, setMuted] = useState<boolean>(() => {
        try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
    });
    const chime = useChime(muted);

    /** Orders already rung for, so a poll that returns the same queue is silent. */
    const rung = useRef<Set<string>>(new Set());
    const count = waiting.length;

    // Re-render once a minute so "3 min ago" is not a lie by the time it is read.
    const [, tick] = useState(0);
    useEffect(() => {
        if (count === 0) return;
        const timer = window.setInterval(() => tick(n => n + 1), 30000);
        return () => window.clearInterval(timer);
    }, [count]);

    // Ring for anything that has not been rung for yet.
    useEffect(() => {
        const fresh = waiting.filter(o => !rung.current.has(o.id));
        waiting.forEach(o => rung.current.add(o.id));
        if (fresh.length > 0) chime();
        // An order taken, or turned down, can ring again if it ever comes back.
        if (count === 0) rung.current.clear();
    }, [waiting, chime, count]);

    // Keep ringing while somebody is waiting. This is the point of the thing:
    // one chime at the moment nobody was standing there is one chime missed.
    useEffect(() => {
        if (count === 0 || muted) return;
        const timer = window.setInterval(chime, 40000);
        return () => window.clearInterval(timer);
    }, [count, muted, chime]);

    // The tab title, for a till parked on another screen.
    useEffect(() => {
        const original = document.title;
        if (count > 0) {
            document.title = `(${count}) New order${count === 1 ? '' : 's'} — SalePilot`;
        }
        return () => { document.title = original; };
    }, [count]);

    if (count === 0) return null;

    const oldest = waiting.reduce(
        (worst, o) => (!worst || (o.placedAt || '') < (worst.placedAt || '') ? o : worst),
        null as CustomerOrder | null,
    );
    const items = oldest?.itemCount ?? oldest?.items?.reduce((n, i) => n + i.quantity, 0) ?? 0;

    return (
        <div className="sale__neworder" role="alert" aria-live="assertive">
            <span className="sale__neworder-dot" aria-hidden="true" />

            <button type="button" className="sale__neworder-main" onClick={onOpen}>
                <span className="sale__neworder-head">
                    {count === 1 ? 'New order waiting' : `${count} orders waiting`}
                </span>
                {oldest && (
                    <span className="sale__neworder-sub">
                        {oldest.tableLabel} · {oldest.customerName}
                        {items > 0 ? ` · ${items} item${items === 1 ? '' : 's'}` : ''}
                        {' · '}{formatCurrency(oldest.estimatedTotal ?? oldest.menuTotal ?? 0, storeSettings)}
                        {' · '}{waitedFor(oldest.placedAt)}
                    </span>
                )}
            </button>

            <button type="button" className="sale__neworder-go" onClick={onOpen}>
                Take it
            </button>

            <button
                type="button"
                className="sale__neworder-mute"
                aria-label={muted ? 'Turn the order chime back on' : 'Silence the order chime'}
                title={muted ? 'Chime off' : 'Chime on'}
                onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    try { localStorage.setItem(MUTE_KEY, next ? '1' : '0'); } catch { /* private mode */ }
                }}
            >
                <PosIcon name={muted ? 'notifications_off' : 'notifications_active'} size={20} />
            </button>
        </div>
    );
};

export default NewOrderAlert;
