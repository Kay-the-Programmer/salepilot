import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import salepilot from '../assets/salepilot.png';
import { useReducedMotion } from '../components/landing/motion';
import TillDemo from '../components/landing/TillDemo';
import SyncDemo from '../components/landing/SyncDemo';
import StockDemo from '../components/landing/StockDemo';
import { Fit, TourRunning, usePageVisible } from '../components/about/stage';
import {
    BooksVisual, BuyStockVisual, CashUpVisual, ControlVisual, CustomersVisual,
    DevicesVisual, DocsVisual, HospitalityVisual, PlansVisual, ReportsVisual,
    RoomsVisual,
} from '../components/about/visuals';

/**
 * The tour. `/about`: what SalePilot is and what it does, as a timeline that
 * plays itself.
 *
 * It exists to be SCREEN-RECORDED and talked over — shown across a table at a
 * first meeting, or posted with a voice-over — so it is built as a video would
 * be rather than as a web page:
 *
 *  - One scene on screen at a time, each holding long enough to say a sentence
 *    or two over it, advancing on its own. There is nothing to scroll, because
 *    a recording of someone scrolling is a recording of someone scrolling.
 *  - The chrome (controls, chapter rail, narration) fades out while the
 *    pointer is still and hides entirely with one key, so the capture is the
 *    product and nothing else. Nothing in the recorded frame says "demo".
 *
 * What is in it is the product as it stands today. Every figure, account name,
 * role and step comes from the running system — see the header of
 * `components/about/visuals.tsx` for where each one is read from. Two things
 * are deliberately ABSENT because they are built but not shipped: ZRA Smart
 * Invoice and the Marketing Suite. A demo that shows something the buyer
 * cannot have on Monday is the one mistake this page cannot recover from.
 *
 * `prefers-reduced-motion` gets the whole thing as a still, navigable deck:
 * no autoplay, no rotation, every visual showing its finished frame.
 */

type Scene = {
    id: string;
    /** The chapter label, for the rail and the eyebrow. */
    chapter: string;
    head: string;
    /** The part of the headline that carries the promise. */
    accent?: string;
    body?: string;
    points?: string[];
    /** A function, so the visual is mounted only while its scene is on stage. */
    visual?: () => React.ReactNode;
    kind?: 'title' | 'split' | 'close';
    /** How long this scene holds, in milliseconds. */
    ms: number;
    /** What to say over it. Shown only when the narration panel is open. */
    say: string;
};

const TRIAL_DAYS = 14;

const SCENES: Scene[] = [
    {
        id: 'open',
        kind: 'title',
        chapter: 'SalePilot',
        head: 'Know your profit',
        accent: 'before you lock up.',
        body: 'A till, a stock book and an accounts book in one — for shops, bars, restaurants and guesthouses.',
        ms: 8000,
        say:
            'This is SalePilot. It is a till, a stock book and an accounts book in one — '
            + 'built for shops, bars, restaurants and guesthouses here in Zambia. In the next '
            + 'few minutes I will show you everything it does.',
    },
    {
        id: 'till',
        chapter: 'Selling',
        head: 'Two taps,',
        accent: 'and the sale is done.',
        body: 'Tap the items, tap Pay, tap how they paid. Cash, Airtel Money, MTN MoMo or card — and the receipt prints or goes to their phone.',
        points: [
            'Scan a barcode or search by name',
            'Split a payment, hold a sale, give money back',
            'The profit on that basket, worked out as it rings',
        ],
        visual: () => <TillDemo className="w-full" />,
        ms: 16000,
        say:
            'Start at the till. Tap the items — or scan them. Tap Pay, tap how the customer '
            + 'paid, and the sale is closed. Watch the bottom of the screen: it is not just '
            + 'telling you what you took, it is telling you what the goods cost you and what '
            + 'you actually made. That is the number a cash box can never give you.',
    },
    {
        id: 'offline',
        chapter: 'No network',
        head: 'The queue does not stop',
        accent: 'because the internet did.',
        body: 'Sales, refunds and receipts keep working with no signal. Everything goes up the moment the line returns.',
        points: [
            'Nothing is lost and nothing is charged twice',
            'The phone and the counter PC catch each other up',
            'No waiting for a connection to serve a customer',
        ],
        visual: () => <SyncDemo tone="card" className="w-full" />,
        ms: 14000,
        say:
            'Now the part most shop software gets wrong. When the network goes down, SalePilot '
            + 'keeps selling. The sales wait on the device, and the moment the line comes back '
            + 'they go up on their own — nothing lost, and nothing charged to a customer twice.',
    },
    {
        id: 'stock',
        chapter: 'Stock',
        head: 'The shelf',
        accent: 'counts itself.',
        body: 'Every sale takes the item off the count, and SalePilot tells you what is running out before a customer does.',
        points: [
            'Unlimited products, imported from a spreadsheet',
            'Barcodes, categories, stock takes and write-offs',
            'What your stock is worth, right now',
        ],
        visual: () => <StockDemo className="w-full" />,
        ms: 14000,
        say:
            'Every sale takes the item off the shelf count. So you are never guessing. And when '
            + 'something drops below the level you set, SalePilot raises it — before the customer '
            + 'is the one who tells you that you have run out.',
    },
    {
        id: 'buy',
        chapter: 'Buying',
        head: 'It tells you what to buy,',
        accent: 'then checks the delivery.',
        body: 'Place the order with your supplier, receive the goods against that order, and match the bill to what actually arrived.',
        points: [
            'Suppliers, orders and what each one charges you over time',
            'Short deliveries caught at the door, not at the bank',
            'What you owe, and what you have paid',
        ],
        visual: () => <BuyStockVisual />,
        ms: 15000,
        say:
            'Buying is the other half of stock. SalePilot works out what is running out and '
            + 'turns it into an order. When the delivery arrives you receive it against that '
            + 'order — so if twenty were ordered and eighteen came, your stock says eighteen '
            + 'and your bill says eighteen. You pay for what arrived.',
    },
    {
        id: 'books',
        chapter: 'The books',
        head: 'The sale writes',
        accent: 'its own entry.',
        body: 'Money in, revenue, stock off the shelf and the cost of it — posted the moment the sale is saved, into real double-entry accounts.',
        points: [
            'Profit and loss, cash flow and a balance sheet',
            'Expenses, supplier bills and your VAT return',
            'Close a month so it cannot be changed',
        ],
        visual: () => <BooksVisual />,
        ms: 15000,
        say:
            'And here is what that sale did in your books. Money into mobile money, revenue '
            + 'recognised, the stock taken off your inventory and its cost recorded — real '
            + 'double-entry bookkeeping, balanced, and nobody typed a line of it. At the end of '
            + 'the month your profit and loss is already written.',
    },
    {
        id: 'cash',
        chapter: 'Cashing up',
        head: 'Count the drawer.',
        accent: 'Then find out.',
        body: 'The cashier enters what is in the drawer before the till says what should be there — so the figure is a count, not a copy.',
        points: [
            'Opening float, cash sales, refunds, pay-ins and pay-outs',
            'The shortfall, against the shift and the person',
            'An X read during the day, a Z report at close',
        ],
        visual: () => <CashUpVisual />,
        ms: 15000,
        say:
            'At the end of the day the cashier counts the drawer and types what is in it — '
            + 'before SalePilot shows what should be there. Then it does the arithmetic. '
            + 'Eighteen kwacha short, against that shift and that person. You find out tonight, '
            + 'not in three months.',
    },
    {
        id: 'control',
        chapter: 'Control',
        head: 'Nothing happens',
        accent: 'without a name on it.',
        body: 'Staff see only the screens their job needs. Discounts, refunds and pay-outs can be set to need a manager, and every approval is recorded.',
        points: [
            'Three roles, each with its own reach',
            'A PIN to switch cashier at the till',
            'An activity log of who did what, and when',
        ],
        visual: () => <ControlVisual />,
        ms: 15000,
        say:
            'You decide who sees what. A cashier sells and sees their own day. A manager sees '
            + 'the shop. And the things that cost you money — big discounts, refunds, cash out '
            + 'of the drawer — can be set to need a manager’s PIN, which is then recorded '
            + 'against the sale and the person who gave it.',
    },
    {
        id: 'customers',
        chapter: 'Customers',
        head: 'The list in somebody’s phone,',
        accent: 'in your shop instead.',
        body: 'Who buys what, who owes you, a loyalty scheme that runs itself, and your shop WhatsApp answered from the same screen.',
        points: [
            'Points earned automatically on every attributed sale',
            'Customer accounts, credit limits and statements',
            'Receipts and messages on WhatsApp or SMS',
        ],
        visual: () => <CustomersVisual />,
        ms: 15000,
        say:
            'Put a customer on a sale and SalePilot remembers them. What they buy, what they '
            + 'owe you, and the loyalty points they earn — one for every ten kwacha, without '
            + 'anyone keeping a card. You can send their receipt on WhatsApp, and answer your '
            + 'shop WhatsApp from the same screen.',
    },
    {
        id: 'docs',
        chapter: 'Quotes',
        head: 'Quote it, bill it,',
        accent: 'chase it.',
        body: 'A price offer becomes an invoice without retyping, and what is still owed shows on the customer’s statement.',
        points: [
            'Quotes for the jobs you are bidding for',
            'Invoices for the customers who pay later',
            'Payments taken against an invoice or an account',
        ],
        visual: () => <DocsVisual />,
        ms: 13000,
        say:
            'For the customers who ask for a price first — schools, contractors, offices — you '
            + 'send a quote. When they accept, it becomes an invoice without retyping a thing, '
            + 'and what is still owed sits on their statement until it is paid.',
    },
    {
        id: 'hospitality',
        chapter: 'Bars & kitchens',
        head: 'Switch it to',
        accent: 'a restaurant or a bar.',
        body: 'The same till, with a menu, open tabs on tables, and customers who can order from their own phone.',
        points: [
            'Your menu, its sections, and anything sold out',
            'Open a tab, add rounds to it, settle at the end',
            'A QR code on the table — the order rings at the till',
        ],
        visual: () => <HospitalityVisual />,
        ms: 15000,
        say:
            'If you run a bar or a restaurant, the same till changes to suit it. You build your '
            + 'menu, open a tab on a table and add rounds to it all evening. And you can put a '
            + 'QR code on the table so customers order from their own phone — the order rings '
            + 'at the till, and goes straight onto that table’s bill.',
    },
    {
        id: 'rooms',
        chapter: 'Rooms',
        head: 'Rooms, bookings,',
        accent: 'and what they earned.',
        body: 'For lodges and guesthouses: who is in which room tonight, and the stay charged at check-in.',
        points: [
            'Rates per room and availability across dates',
            'A room can never be let twice for the same night',
            'Room takings in the same books as the bar',
        ],
        visual: () => <RoomsVisual />,
        ms: 13000,
        say:
            'And if you let rooms, SalePilot keeps those too — who is in which room tonight, '
            + 'what the rates are, and the stay charged when the guest arrives. The room '
            + 'takings land in the same books as the bar and the kitchen.',
    },
    {
        id: 'reports',
        chapter: 'Reports',
        head: 'The answer,',
        accent: 'before you ask.',
        body: 'What you took, what it cost and what you made — by day, by item, by cashier. And you can ask in your own words.',
        points: [
            'Your best sellers and your best margins — not the same list',
            'Dead stock sitting on the shelf, by value',
            'Each cashier’s own scorecard',
        ],
        visual: () => <ReportsVisual />,
        ms: 15000,
        say:
            'All of it comes back as figures you can act on. What you took, what it cost, what '
            + 'you made — by day, by item, by cashier. Your best seller and your best margin are '
            + 'rarely the same thing, and this is where you see that. You can even ask a '
            + 'question in your own words and get it answered from your own numbers.',
    },
    {
        id: 'devices',
        chapter: 'Devices',
        head: 'The counter, the phone,',
        accent: 'the tablet by the door.',
        body: 'SalePilot runs in a browser, as a Windows app and as an Android app. One subscription covers the shop.',
        points: [
            'Not per till and not per computer',
            'Sign in anywhere — same shop, same stock, same figures',
            'A sale at the counter is on the owner’s phone',
        ],
        visual: () => <DevicesVisual />,
        ms: 13000,
        say:
            'It runs in a browser, as a Windows app on the counter, and as an Android app in '
            + 'your pocket. One subscription covers the shop — not per till, not per computer. '
            + 'A sale rung up at the counter is on the owner’s phone wherever they are.',
    },
    {
        id: 'plans',
        chapter: 'Price',
        head: 'One price per shop.',
        accent: 'Every device included.',
        body: 'Three plans. Each one sells, counts stock and keeps the books — they differ in how much of the business they run.',
        points: [
            `${TRIAL_DAYS} days free, no card and no deposit`,
            'Pay by mobile money when the trial ends',
            'Each shop you run is its own subscription',
        ],
        visual: () => <PlansVisual />,
        ms: 14000,
        say:
            'There are three plans, and this is today’s price — read live from our own system, '
            + 'so it is the price you would actually pay. Every one of them sells, counts stock '
            + 'and keeps the books. They differ in how much of the business they run.',
    },
    {
        id: 'close',
        kind: 'close',
        chapter: 'Start',
        head: 'Try it on',
        accent: 'tomorrow’s trading.',
        body: `${TRIAL_DAYS} days, the whole product, nothing to pay up front. If it has not earned its keep by then, walk away.`,
        ms: 10000,
        say:
            'You can have all of that running in your shop today. Fourteen days, the whole '
            + 'product, nothing to pay up front — and if it has not earned its keep by then, '
            + 'you walk away. Let us set it up together.',
    },
];

const TOTAL_MS = SCENES.reduce((n, s) => n + s.ms, 0);

const mmss = (ms: number) => {
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Hand focus back to the page after a control is clicked.
 *
 * The keyboard shortcuts deliberately stand aside for a focused button, so
 * without this the first Space after any click would re-press that button
 * instead of pausing — which is exactly what a presenter does: click Next,
 * then reach for Space.
 */
const blurAfter = (e: React.MouseEvent<HTMLElement>) => e.currentTarget.blur();

/* ───────────────────────── The caption track ──────────────────────────── */

/**
 * A scene's words, one line at a time, under the picture.
 *
 * The tour is watched, not read: a wall of copy beside a small screenshot is
 * something a visitor skims and a narrator has to fight. So the picture takes
 * the whole frame and the writing arrives the way a subtitle does — the
 * promise first, then what it means, then the detail — each line replacing the
 * last on a clock derived from the scene's own length. Whoever is talking over
 * it has one line on screen at a time to say, which is the only arrangement
 * that keeps a voice-over and a picture in step.
 *
 * The weights below are reading time, not importance: a headline is short but
 * wants a beat to land, a detail line is read and gone.
 */
type Beat = { kind: 'head' | 'body' | 'point'; text: string; accent?: string };

const BEAT_WEIGHT: Record<Beat['kind'], number> = { head: 1.6, body: 1.5, point: 1.1 };

const beatsOf = (s: Scene): Beat[] => [
    { kind: 'head', text: s.head, accent: s.accent },
    ...(s.body ? [{ kind: 'body' as const, text: s.body }] : []),
    ...(s.points || []).map(text => ({ kind: 'point' as const, text })),
];

const BeatLine: React.FC<{ beat: Beat; reduced: boolean; dim?: boolean }> = ({ beat, reduced, dim }) => {
    if (beat.kind === 'head') {
        return (
            <p
                className={`text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] ${dim ? 'text-white/45' : ''}`}
                style={reduced ? undefined : { animation: 'abRise 520ms ease-out both' }}
            >
                {beat.text}{' '}
                <span className={dim ? 'text-sp-orange/50' : 'text-sp-orange'}>{beat.accent}</span>
            </p>
        );
    }
    if (beat.kind === 'body') {
        return (
            <p
                className={`text-xl sm:text-2xl lg:text-3xl leading-snug ${dim ? 'text-white/40' : 'text-white/85'}`}
                style={reduced ? undefined : { animation: 'abRise 520ms ease-out both' }}
            >
                {beat.text}
            </p>
        );
    }
    return (
        <p
            className={`flex gap-4 text-xl sm:text-2xl lg:text-3xl leading-snug ${dim ? 'text-white/40' : 'text-white/85'}`}
            style={reduced ? undefined : { animation: 'abRise 520ms ease-out both' }}
        >
            <span aria-hidden="true" className="mt-[0.62em] w-2.5 h-2.5 rounded-full bg-sp-orange shrink-0" />
            <span>{beat.text}</span>
        </p>
    );
};

const Captions: React.FC<{
    scene: Scene;
    running: boolean;
    reduced: boolean;
    /** Whether the control bar is on screen; it needs the space below. */
    chrome: boolean;
}> = ({ scene, running, reduced, chrome }) => {
    const beats = useMemo(() => beatsOf(scene), [scene]);
    /** Each line's share of the scene, so the last one lands as the scene ends. */
    const holds = useMemo(() => {
        const w = beats.map(b => BEAT_WEIGHT[b.kind]);
        const total = w.reduce((a, b) => a + b, 0) || 1;
        return w.map(x => Math.round((scene.ms * x) / total));
    }, [beats, scene.ms]);

    const [n, setN] = useState(0);

    useEffect(() => {
        if (reduced || !running || n >= beats.length - 1) return;
        const t = window.setTimeout(() => setN(v => v + 1), holds[n]);
        return () => window.clearTimeout(t);
    }, [n, running, reduced, beats.length, holds]);

    return (
        <div
            className={`relative shrink-0 px-5 sm:px-10 transition-[padding] duration-500 motion-reduce:transition-none ${
                chrome ? 'pb-24' : 'pb-10'
            }`}
        >
            {/* The picture runs to the bottom of the frame, so the words need
                their own ground to sit on rather than whatever happens to be
                behind them. */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -top-16 bottom-0 bg-gradient-to-t from-sp-navy via-sp-navy/95 to-transparent"
            />
            <div className="relative max-w-5xl mx-auto min-h-[140px] sm:min-h-[172px] flex flex-col justify-end">
                <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.24em] text-sp-orange mb-3">
                    {scene.chapter}
                </p>

                {reduced ? (
                    // Nobody is going to watch a line disappear before they have
                    // finished reading it: held still, the scene says everything.
                    <div className="space-y-3">
                        {beats.map(b => <BeatLine key={b.text} beat={b} reduced />)}
                    </div>
                ) : (
                    <BeatLine key={`${scene.id}-${n}`} beat={beats[n]} reduced={false} />
                )}
            </div>
        </div>
    );
};

/* ─────────────────────────── The page ─────────────────────────────────── */

const AboutPage: React.FC = () => {
    const navigate = useNavigate();
    const reduced = useReducedMotion();
    const visible = usePageVisible();

    const [i, setI] = useState(0);
    const [playing, setPlaying] = useState(true);
    const [chromeOn, setChromeOn] = useState(true);
    const [idle, setIdle] = useState(false);
    const [script, setScript] = useState(false);
    const [done, setDone] = useState(false);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const idleTimer = useRef(0);

    const scene = SCENES[i];
    const last = i === SCENES.length - 1;
    const running = playing && visible && !reduced && !done;

    const go = useCallback((n: number) => {
        setDone(false);
        setI(Math.max(0, Math.min(SCENES.length - 1, n)));
    }, []);

    const next = useCallback(() => {
        setI(n => {
            if (n >= SCENES.length - 1) { setDone(true); return n; }
            return n + 1;
        });
    }, []);

    /** The timeline. One timer, restarted whenever the scene or the run state changes. */
    useEffect(() => {
        if (!running) return;
        const t = window.setTimeout(next, scene.ms);
        return () => window.clearTimeout(t);
    }, [running, i, scene.ms, next]);

    /**
     * Let the chrome get out of the way.
     *
     * Whoever is recording this wants the product in the frame and not a set of
     * player buttons, so the controls fade once the pointer has been still for
     * a moment — and `H` takes them away altogether.
     */
    useEffect(() => {
        const wake = () => {
            setIdle(false);
            window.clearTimeout(idleTimer.current);
            idleTimer.current = window.setTimeout(() => setIdle(true), 2600);
        };
        wake();
        window.addEventListener('pointermove', wake);
        window.addEventListener('pointerdown', wake);
        return () => {
            window.clearTimeout(idleTimer.current);
            window.removeEventListener('pointermove', wake);
            window.removeEventListener('pointerdown', wake);
        };
    }, []);

    /**
     * Keys a presenter can reach without looking.
     *
     * A control that still has focus keeps its own meaning — Space on a focused
     * button presses THAT button, which is what every other page does and what
     * a keyboard user expects. Without this the shortcut and the button both
     * fired, so Space from the Pause button toggled twice and did nothing. The
     * controls blur themselves after a click (see `blurAfter`), so a presenter
     * who used the mouse still gets Space back on the next press.
     */
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(el.tagName)) return;
            switch (e.key) {
                case ' ': case 'k': e.preventDefault(); setPlaying(p => !p); setDone(false); break;
                case 'ArrowRight': case 'n': e.preventDefault(); next(); break;
                case 'ArrowLeft': case 'p': e.preventDefault(); go(i - 1); break;
                case 'Home': case 'r': e.preventDefault(); go(0); setPlaying(true); break;
                case 'h': setChromeOn(c => !c); break;
                case 's': setScript(s => !s); break;
                case 'f': {
                    const host = stageRef.current;
                    if (!host) break;
                    if (document.fullscreenElement) void document.exitFullscreen();
                    else void host.requestFullscreen?.();
                    break;
                }
                default: break;
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [i, go, next]);

    const elapsed = useMemo(
        () => SCENES.slice(0, i).reduce((n, s) => n + s.ms, 0),
        [i],
    );

    const showChrome = chromeOn && (!idle || !playing);
    const visual = scene.visual?.();

    return (
        <TourRunning value={running}>
        <div
            ref={stageRef}
            className="relative h-[100dvh] bg-sp-navy text-white overflow-hidden flex flex-col"
        >
            {/* The same warm bloom the hero carries, so the tour is recognisably
                the same product and not a separate microsite. */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-32 -right-32 w-[40rem] h-[40rem] rounded-full bg-sp-orange/20 blur-3xl"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-40 -left-32 w-[36rem] h-[36rem] rounded-full bg-primary/10 blur-3xl"
            />

            {/* ── Chapter rail ─────────────────────────────────────────── */}
            <div
                className={`absolute top-0 inset-x-0 z-30 px-4 sm:px-8 pt-4 transition-opacity duration-500 ${
                    showChrome ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
            >
                <div className="max-w-6xl mx-auto flex items-center gap-4">
                    <Link to="/" aria-label="SalePilot home" className="shrink-0">
                        <img src={salepilot} alt="SalePilot" className="w-28 h-auto brightness-0 invert" />
                    </Link>
                    <div className="flex-1 flex gap-1">
                        {SCENES.map((s, n) => (
                            <button
                                key={s.id}
                                onClick={e => { go(n); blurAfter(e); }}
                                title={s.chapter}
                                aria-label={`Go to ${s.chapter}`}
                                className="group flex-1 h-6 flex items-center"
                            >
                                <span aria-hidden="true" className="w-full h-1 rounded-full bg-white/15 overflow-hidden group-hover:bg-white/30 transition-colors">
                                    {/*
                                      * Keyed on the scene we are ON, not on its own, so moving
                                      * between scenes remounts the fill and the animation starts
                                      * again. Without that, stepping back to a chapter left its
                                      * bar sitting full from the first time through.
                                      *
                                      * Pausing freezes the fill where it is rather than swapping
                                      * it for a width, so the bar always says how far into the
                                      * scene we are — which is what a presenter reads it for.
                                      */}
                                    <span
                                        key={`${s.id}-${i}`}
                                        className="block h-full rounded-full bg-sp-orange"
                                        style={
                                            n < i
                                                ? { width: '100%' }
                                                : n > i
                                                    ? { width: '0%' }
                                                    : reduced
                                                        ? { width: '100%' }
                                                        : {
                                                            animation: `abFill ${s.ms}ms linear forwards`,
                                                            animationPlayState: running ? 'running' : 'paused',
                                                        }
                                        }
                                    />
                                </span>
                            </button>
                        ))}
                    </div>
                    <span className="shrink-0 text-[11px] font-bold tnum text-white/50 tabular-nums">
                        {mmss(elapsed)} / {mmss(TOTAL_MS)}
                    </span>
                </div>
            </div>

            {/* ── Stage ────────────────────────────────────────────────── */}
            <main
                className={`relative z-10 flex-1 min-h-0 flex flex-col transition-[padding] duration-500 motion-reduce:transition-none ${
                    showChrome ? 'pt-14 sm:pt-16' : 'pt-6'
                }`}
            >
                {(scene.kind === 'title' || scene.kind === 'close') ? (
                    <div key={scene.id} className="flex-1 min-h-0 grid place-items-center px-6">
                        <div className="text-center max-w-4xl">
                            <p
                                className="text-xs sm:text-sm font-bold uppercase tracking-[0.24em] text-sp-orange"
                                style={reduced ? undefined : { animation: 'abRise 600ms ease-out both' }}
                            >
                                {scene.kind === 'title' ? 'What it is' : `Free for ${TRIAL_DAYS} days`}
                            </p>
                            <h1
                                className="mt-6 text-5xl sm:text-7xl lg:text-8xl font-extrabold tracking-tight leading-[1.02]"
                                style={reduced ? undefined : { animation: 'abRise 700ms ease-out 120ms both' }}
                            >
                                {scene.head}{' '}
                                <span className="text-sp-orange">{scene.accent}</span>
                            </h1>
                            {scene.body && (
                                <p
                                    className="mt-7 text-xl sm:text-2xl text-white/75 leading-relaxed max-w-3xl mx-auto"
                                    style={reduced ? undefined : { animation: 'abRise 700ms ease-out 280ms both' }}
                                >
                                    {scene.body}
                                </p>
                            )}
                            {scene.kind === 'close' && (
                                <div
                                    className="mt-12 flex flex-col sm:flex-row gap-3 justify-center"
                                    style={reduced ? undefined : { animation: 'abRise 700ms ease-out 440ms both' }}
                                >
                                    <button
                                        onClick={() => navigate('/register')}
                                        className="min-h-[60px] px-10 rounded-xl bg-sp-orange text-white text-lg font-semibold hover:brightness-95 transition-all"
                                    >
                                        Start your free trial
                                    </button>
                                    <Link
                                        to="/pricing"
                                        className="min-h-[60px] px-10 rounded-xl border border-white/30 text-white text-lg font-semibold hover:bg-white/10 transition-colors grid place-items-center"
                                    >
                                        See the prices
                                    </Link>
                                </div>
                            )}
                            {scene.kind === 'title' && (
                                <p
                                    className="mt-12 text-sm sm:text-base text-white/40"
                                    style={reduced ? undefined : { animation: 'abRise 700ms ease-out 560ms both' }}
                                >
                                    {reduced
                                        ? 'Use the arrows to move through the tour.'
                                        : `${mmss(TOTAL_MS)} · plays by itself`}
                                </p>
                            )}
                        </div>
                    </div>
                ) : (
                    <>
                        {/*
                          * The picture, as big as the frame will take it. It is
                          * the thing being sold, so it gets the room — the words
                          * are captions under it, not a column beside it.
                          */}
                        <div key={scene.id} className="flex-1 min-h-0 px-4 sm:px-10 pt-2">
                            <Fit base={420}>{visual}</Fit>
                        </div>
                        <Captions
                            key={`cap-${scene.id}`}
                            scene={scene}
                            running={running}
                            reduced={reduced}
                            chrome={showChrome}
                        />
                    </>
                )}
            </main>

            {/* ── Narration, for whoever is talking over it ────────────── */}
            {script && (
                <div className="absolute bottom-[86px] inset-x-0 z-30 px-4 sm:px-8">
                    <div className="max-w-6xl mx-auto rounded-xl border border-white/15 bg-black/40 backdrop-blur px-4 py-3">
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sp-orange mb-1.5">
                            Say over this scene — press S to hide
                        </p>
                        <p className="text-sm text-white/80 leading-relaxed">{scene.say}</p>
                    </div>
                </div>
            )}

            {/* ── Controls ─────────────────────────────────────────────── */}
            <div
                className={`absolute bottom-0 inset-x-0 z-30 px-4 sm:px-8 pb-4 transition-opacity duration-500 ${
                    showChrome ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
            >
                <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-2">
                    <button
                        onClick={e => { go(i - 1); blurAfter(e); }}
                        disabled={i === 0}
                        aria-label="Previous scene"
                        className="min-h-[40px] px-3 rounded-lg border border-white/20 text-white/80 text-sm font-semibold hover:bg-white/10 disabled:opacity-30 transition-colors"
                    >
                        ‹ Back
                    </button>
                    <button
                        onClick={e => { setPlaying(p => !p); setDone(false); blurAfter(e); }}
                        className="min-h-[40px] px-5 rounded-lg bg-sp-orange text-white text-sm font-bold hover:brightness-95 transition-all"
                    >
                        {done ? 'Play again' : playing ? 'Pause' : 'Play'}
                    </button>
                    <button
                        onClick={e => { next(); blurAfter(e); }}
                        disabled={last}
                        aria-label="Next scene"
                        className="min-h-[40px] px-3 rounded-lg border border-white/20 text-white/80 text-sm font-semibold hover:bg-white/10 disabled:opacity-30 transition-colors"
                    >
                        Next ›
                    </button>

                    <span className="ml-1 text-xs font-semibold text-white/50 tnum">
                        {i + 1} / {SCENES.length} · {scene.chapter}
                    </span>

                    <div className="ml-auto flex items-center gap-2">
                        <button
                            onClick={e => { setScript(v => !v); blurAfter(e); }}
                            className="min-h-[40px] px-3 rounded-lg border border-white/20 text-white/70 text-xs font-semibold hover:bg-white/10 transition-colors"
                        >
                            {script ? 'Hide script' : 'Script'}
                        </button>
                        <button
                            onClick={e => {
                                blurAfter(e);
                                const host = stageRef.current;
                                if (!host) return;
                                if (document.fullscreenElement) void document.exitFullscreen();
                                else void host.requestFullscreen?.();
                            }}
                            className="min-h-[40px] px-3 rounded-lg border border-white/20 text-white/70 text-xs font-semibold hover:bg-white/10 transition-colors"
                        >
                            Full screen
                        </button>
                        <button
                            onClick={() => setChromeOn(false)}
                            className="min-h-[40px] px-3 rounded-lg border border-white/20 text-white/70 text-xs font-semibold hover:bg-white/10 transition-colors"
                        >
                            Hide controls
                        </button>
                        <button
                            onClick={() => navigate('/register')}
                            className="min-h-[40px] px-4 rounded-lg bg-white text-sp-navy text-xs font-bold hover:bg-white/90 transition-colors"
                        >
                            Start free
                        </button>
                    </div>
                </div>

                <p className="max-w-6xl mx-auto mt-2 text-[11px] text-white/35">
                    Space play · ← → move · H controls · S script · F full screen · R restart
                </p>
            </div>

            {/* With the chrome hidden there has to be one way back, or the page
                is a trap for anyone who pressed H and meant something else.
                It shows itself only while the pointer is moving, so a still
                frame — which is every frame of a recording — has nothing in
                the corner. */}
            {!chromeOn && (
                <button
                    onClick={() => setChromeOn(true)}
                    className={`fixed bottom-3 right-3 z-30 w-9 h-9 rounded-full bg-white/10 text-white/40 text-xs font-bold hover:bg-white/20 transition-opacity duration-500 ${
                        idle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                    aria-label="Show controls"
                >
                    ⌃
                </button>
            )}
        </div>
        </TourRunning>
    );
};

export default AboutPage;
