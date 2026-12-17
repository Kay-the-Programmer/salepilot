import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
 * first meeting, or posted to WhatsApp Status — so it is composed as a VIDEO,
 * not as a web page. Four rules do most of that work:
 *
 *  1. A FIXED FRAME. The picture is a 9:16 stage matted in black, not a page
 *     that reflows to the window. Whatever size the browser is, the shot is
 *     the same shot, so a recording is a crop and never a re-composition.
 *  2. EVERYTHING SIZED TO THE FRAME. `--u` is one percent of the stage's own
 *     height (see `index.css`). Type, spacing and margins are multiples of it,
 *     so the composition at 405px tall in a dev window is the composition at
 *     1920px tall in the capture. Nothing is in px or rem.
 *  3. SUBTITLE DISCIPLINE. On-screen text is caption-length — a short line at
 *     a time, held for as long as it takes to read it, never more than two
 *     lines. The full sentence lives in the voice-over (`say`), which is where
 *     a sentence belongs. Burned-in paragraphs are the mark of a slide deck
 *     being filmed.
 *  4. OVERLAY-SAFE MARGINS. The top 11% and bottom 16% of the frame carry
 *     nothing. That is where WhatsApp Status puts its progress bar and sender
 *     name, and where Reels and TikTok put the caption and the buttons. Text
 *     that lives there is text nobody reads.
 *
 * It also plays in two cuts: the full tour for a meeting, and a ~70s cut of
 * the strongest scenes for social, where attention is measured in seconds.
 *
 * What is in it is the product as it stands today. Every figure, account name,
 * role and step comes from the running system — see the header of
 * `components/about/visuals.tsx` for where each one is read from. Two things
 * are deliberately ABSENT because they are built but not shipped: ZRA Smart
 * Invoice and the Marketing Suite. A demo that shows something the buyer
 * cannot have on Monday is the one mistake this page cannot recover from.
 *
 * `prefers-reduced-motion` gets the whole thing as a still, navigable deck:
 * no autoplay, no rotation, every caption shown at once.
 */

type Scene = {
    id: string;
    /** The chapter label, for the rail and the eyebrow. */
    chapter: string;
    head: string;
    /** The part of the headline that carries the promise. */
    accent?: string;
    /**
     * The caption lines, in order. Subtitle length — about 45 characters, and
     * never past 70, which is two lines in this frame. Anything longer than
     * that cannot be read in the time it is up, so it goes in `say` instead.
     */
    cap: string[];
    /** A function, so the visual is mounted only while its scene is on stage. */
    visual?: () => React.ReactNode;
    kind?: 'title' | 'split' | 'close';
    /** How long this scene holds in the full cut, in milliseconds. */
    ms: number;
    /** In the short cut, and for how long. Omitted = cut from it. */
    shortMs?: number;
    /** What to say over it. Shown only when the narration panel is open. */
    say: string;
};

const TRIAL_DAYS = 14;

/**
 * The end card has to carry readable contact details, because a button does
 * nothing in a recording. Set this to the number you want people to message
 * and it appears under the domain; left empty, the card shows the domain only.
 * Deliberately not guessed at.
 */
const WHATSAPP = '';
const DOMAIN = 'salepilot.space';

const SCENES: Scene[] = [
    {
        id: 'open',
        kind: 'title',
        chapter: 'SalePilot',
        head: 'Know your profit',
        accent: 'before you lock up.',
        cap: ['A till, a stock book and an accounts book — in one.'],
        ms: 8000,
        shortMs: 6000,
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
        cap: [
            'Tap the items. Tap Pay. Done.',
            'Cash, Airtel Money, MTN MoMo or card.',
            'It shows your profit, not just your takings.',
        ],
        visual: () => <TillDemo className="w-full" />,
        ms: 16000,
        shortMs: 13000,
        say:
            'Start at the till. Tap the items — or scan them. Tap Pay, tap how the customer '
            + 'paid, and the sale is closed. Watch the bottom of the screen: it is not just '
            + 'telling you what you took, it is telling you what the goods cost you and what '
            + 'you actually made. That is the number a cash box can never give you.',
    },
    {
        id: 'offline',
        chapter: 'No network',
        head: 'Sell when',
        accent: 'the line goes down.',
        cap: [
            'No network? The till keeps working.',
            'Sales go up the moment the signal is back.',
            'Nothing lost. Nothing charged twice.',
        ],
        visual: () => <SyncDemo tone="card" className="w-full" />,
        ms: 14000,
        shortMs: 12000,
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
        cap: [
            'Every sale takes the item off the count.',
            'It warns you before the fast movers run out.',
            'Barcodes, stock takes, import from a spreadsheet.',
        ],
        visual: () => <StockDemo className="w-full" />,
        ms: 14000,
        shortMs: 11000,
        say:
            'Every sale takes the item off the shelf count. So you are never guessing. And when '
            + 'something drops below the level you set, SalePilot raises it — before the customer '
            + 'is the one who tells you that you have run out.',
    },
    {
        id: 'buy',
        chapter: 'Buying',
        head: 'It tells you',
        accent: 'what to buy.',
        cap: [
            'Order from your supplier in a few taps.',
            'Twenty ordered, eighteen came? Stock says eighteen.',
            'You pay for what arrived.',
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
        cap: [
            'Real double-entry books. Balanced.',
            'Nobody types a thing.',
            'Your profit and loss is already written.',
        ],
        visual: () => <BooksVisual />,
        ms: 15000,
        shortMs: 12000,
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
        cap: [
            'The cashier counts before the till tells.',
            'Short by K18 — against that shift, that person.',
            'You know tonight, not in three months.',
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
        cap: [
            'Staff see only what their job needs.',
            'Big discounts and refunds need a manager’s PIN.',
            'Every approval is recorded.',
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
        head: 'Your customer list,',
        accent: 'in your shop.',
        cap: [
            'What they buy. What they owe you.',
            'Loyalty points, earned automatically.',
            'Send the receipt on WhatsApp.',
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
        cap: [
            'A quote becomes an invoice. Nothing retyped.',
            'What is owed sits on their statement.',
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
        accent: 'a bar or restaurant.',
        cap: [
            'Your menu. Open tabs on every table.',
            'A QR code on the table takes the order.',
            'It rings at the till.',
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
        cap: [
            'Who is in which room tonight.',
            'Charged at check-in, not at the door.',
            'Never let the same room twice.',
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
        cap: [
            'By day, by item, by cashier.',
            'Your best seller is not your best margin.',
            'Ask a question in your own words.',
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
        head: 'Counter, phone,',
        accent: 'tablet.',
        cap: [
            'Browser, Windows app, Android app.',
            'One price covers the whole shop.',
            'Not per till. Not per computer.',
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
        accent: 'Every device.',
        cap: [
            'Three plans. All of them sell and keep books.',
            `${TRIAL_DAYS} days free. No card, no deposit.`,
            'Pay by mobile money.',
        ],
        visual: () => <PlansVisual />,
        ms: 14000,
        shortMs: 10000,
        say:
            'There are three plans, and this is today’s price — read live from our own system, '
            + 'so it is the price you would actually pay. Every one of them sells, counts stock '
            + 'and keeps the books. They differ in how much of the business they run.',
    },
    {
        id: 'close',
        kind: 'close',
        chapter: 'Start',
        head: 'Start tomorrow',
        accent: 'morning.',
        cap: [`${TRIAL_DAYS} days free. Nothing to pay up front.`],
        ms: 10000,
        shortMs: 8000,
        say:
            'You can have all of that running in your shop today. Fourteen days, the whole '
            + 'product, nothing to pay up front — and if it has not earned its keep by then, '
            + 'you walk away. Let us set it up together.',
    },
];

/**
 * The two shapes this records in.
 *
 * 9:16 is WhatsApp Status, Reels and TikTok. 16:9 is YouTube, a laptop turned
 * round at a meeting, a projector. The page picks by the shape of the window
 * it is actually being watched in — a visitor on a phone gets the portrait
 * cut, a visitor on a desktop gets the wide one — and `?format=16x9` or
 * `?format=9x16` forces it, so both can be recorded from the same machine.
 *
 * They are not the same layout. The product screens are nearly square, so in
 * a wide frame a centred picture can only ever fill about a third of the
 * width; landscape therefore puts the picture and the caption column side by
 * side, which is how it earns the whole frame.
 */
type Format = '9x16' | '16x9';
const FORMATS: Record<Format, { w: number; h: number; label: string }> = {
    '9x16': { w: 9, h: 16, label: '9:16' },
    '16x9': { w: 16, h: 9, label: '16:9' },
};
const formatFor = (w: number, h: number): Format => (w >= h ? '16x9' : '9x16');

/** The dip between scenes. Short enough to read as a cut, long enough to see. */
const DIP_MS = 200;

const fmtClock = (ms: number) => {
    const t = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/* ───────────────────────────── captions ─────────────────────────────── */

type Beat = { kind: 'head' | 'line'; text: string; accent?: string };

const beatsOf = (s: Scene, short: boolean): Beat[] => {
    const head: Beat = { kind: 'head', text: s.head, accent: s.accent };
    const lines = short ? s.cap.slice(0, 1) : s.cap;
    return [head, ...lines.map((text): Beat => ({ kind: 'line', text }))];
};

/**
 * How long a caption is held, as a share of its scene.
 *
 * Subtitling sizes a card by how long it takes to READ, not by what kind of
 * card it is: roughly 17 characters a second for an adult, which this rounds
 * down to a slower, sales-pitch pace. The headline gets a flat bonus on top,
 * because it is the line the scene is about and wants to sit for a moment
 * after it has been read.
 */
const weightOf = (b: Beat) => {
    const chars = b.text.length + (b.accent ? b.accent.length + 1 : 0);
    const read = Math.max(1, chars / 24);
    return b.kind === 'head' ? read * 1.2 + 0.7 : read;
};

const BeatLine: React.FC<{ beat: Beat; dim?: boolean }> = ({ beat, dim }) => {
    if (beat.kind === 'head') {
        return (
            <p className={`v-head text-[#F3F5F9] ${dim ? '' : 'v-rise'}`}>
                {beat.text}{' '}
                {beat.accent && <span className="text-sp-orange">{beat.accent}</span>}
            </p>
        );
    }
    return (
        <p className={`v-line text-[#D7DEEA] ${dim ? '' : 'v-rise'}`}>{beat.text}</p>
    );
};

/**
 * The caption track. One line at a time, bottom-aligned so a two-line caption
 * grows upward instead of shoving the picture — a caption that moves the shot
 * every time it changes length is a caption you notice.
 */
const Captions: React.FC<{
    scene: Scene;
    short: boolean;
    running: boolean;
    reduced: boolean;
    /** build = the lines stack and stay; replace = one at a time, subtitle
        style. A card people screenshot builds; a scene with a picture replaces. */
    mode: 'build' | 'replace';
    align: 'left' | 'center';
    vAlign: 'center' | 'end';
}> = ({ scene, short, running, reduced, mode, align, vAlign }) => {
    const beats = useMemo(() => beatsOf(scene, short), [scene, short]);
    const holds = useMemo(() => {
        const total = beats.reduce((n, b) => n + weightOf(b), 0) || 1;
        const span = (short ? scene.shortMs ?? scene.ms : scene.ms) - DIP_MS;
        return beats.map(b => (span * weightOf(b)) / total);
    }, [beats, scene, short]);
    const [n, setN] = useState(0);

    useEffect(() => { setN(0); }, [scene.id, short]);

    useEffect(() => {
        if (!running || reduced) return;
        if (n >= beats.length - 1) return;
        const t = window.setTimeout(() => setN(v => v + 1), holds[n]);
        return () => window.clearTimeout(t);
    }, [n, running, reduced, holds, beats.length]);

    const box = [
        align === 'center' ? 'items-center text-center' : 'items-start text-left',
        vAlign === 'center' ? 'justify-center' : 'justify-end',
    ].join(' ');

    if (reduced) {
        return (
            <div className={`flex flex-col ${box}`} style={{ gap: 'calc(var(--u) * 1.1)' }}>
                {beats.map((b, i) => <BeatLine key={i} beat={b} dim />)}
            </div>
        );
    }

    /* A title or end card BUILDS: the lines arrive one after another and all
       stay, because that frame is the one people screenshot and the one a
       scroller sees first, so it has to hold the whole thought at once. A
       scene in the middle REPLACES, like a subtitle, because the picture is
       the thing being watched and stacked text would bury it. */
    if (mode === 'build') {
        return (
            <div className={`flex flex-col ${box}`} style={{ gap: 'calc(var(--u) * 1.6)' }}>
                {beats.slice(0, n + 1).map((b, idx) => <BeatLine key={idx} beat={b} />)}
            </div>
        );
    }

    return (
        <div className={`h-full flex flex-col ${box}`}>
            {/* Keyed on the beat so each one re-mounts and plays its entrance. */}
            <div key={`${scene.id}-${n}`}>
                <BeatLine beat={beats[n]} />
            </div>
        </div>
    );
};

/* ────────────────────────────── the page ────────────────────────────── */

const AboutPage: React.FC = () => {
    const navigate = useNavigate();
    const reduced = useReducedMotion();
    const visible = usePageVisible();

    const [short, setShort] = useState(() =>
        new URLSearchParams(window.location.search).get('cut') === 'short');
    const scenes = useMemo(
        () => (short ? SCENES.filter(s => s.shortMs != null) : SCENES), [short]);

    const [forcedFormat, setForcedFormat] = useState<Format | null>(() => {
        const q = new URLSearchParams(window.location.search).get('format');
        return q === '16x9' || q === '9x16' ? q : null;
    });
    const [autoFormat, setAutoFormat] = useState<Format>(
        () => formatFor(window.innerWidth, window.innerHeight));
    useEffect(() => {
        const on = () => setAutoFormat(formatFor(window.innerWidth, window.innerHeight));
        on();
        window.addEventListener('resize', on);
        return () => window.removeEventListener('resize', on);
    }, []);
    const format = forcedFormat ?? autoFormat;
    const shape = FORMATS[format];

    const [i, setI] = useState(0);
    const [playing, setPlaying] = useState(true);
    const [done, setDone] = useState(false);
    const [dip, setDip] = useState(false);
    const [showChrome, setShowChrome] = useState(true);
    const [idle, setIdle] = useState(false);
    const [script, setScript] = useState(false);

    const scene = scenes[Math.min(i, scenes.length - 1)];
    const msOf = useCallback(
        (s: Scene) => (short ? s.shortMs ?? s.ms : s.ms), [short]);
    const runtime = useMemo(
        () => scenes.reduce((n, s) => n + msOf(s), 0), [scenes, msOf]);
    const elapsed = useMemo(
        () => scenes.slice(0, i).reduce((n, s) => n + msOf(s), 0), [scenes, i, msOf]);

    const running = playing && visible && !reduced && !done && !dip;

    /* The stage measures itself, and everything inside it is a multiple of
       one percent of that height. See the note at the top of the file. */
    const stageRef = useRef<HTMLDivElement | null>(null);
    const [u, setU] = useState(0);
    useLayoutEffect(() => {
        const el = stageRef.current;
        if (!el) return;
        const measure = () => setU(el.clientHeight / 100);
        measure();
        if (typeof ResizeObserver !== 'function') return;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    /* Scene changes dip through the background rather than hard-cutting, which
       is the difference between a video and a slideshow. */
    const dipRef = useRef<number | null>(null);
    useEffect(() => () => { if (dipRef.current) window.clearTimeout(dipRef.current); }, []);

    /* Where we are HEADING, which is not where we are during a dip. Stepping
       through scenes quickly has to accumulate — if each press only restarted
       the fade, five presses would advance one scene and the thing would feel
       broken. So the target moves at once and the frame lands on it. */
    const targetRef = useRef(0);

    const jump = useCallback((to: (n: number) => number) => {
        const want = to(targetRef.current);
        if (want >= scenes.length) { setDone(true); return; }
        const landing = Math.max(0, want);
        targetRef.current = landing;
        const land = () => {
            setI(landing);
            setDone(false);
            setDip(false);
            dipRef.current = null;
        };
        if (reduced) { land(); return; }
        if (dipRef.current) window.clearTimeout(dipRef.current);
        setDip(true);
        dipRef.current = window.setTimeout(land, DIP_MS);
    }, [reduced, scenes.length]);

    const next = useCallback(() => jump(n => n + 1), [jump]);
    const prev = useCallback(() => jump(n => n - 1), [jump]);
    const restart = useCallback(() => {
        if (dipRef.current) window.clearTimeout(dipRef.current);
        dipRef.current = null;
        targetRef.current = 0;
        setDip(false); setI(0); setDone(false); setPlaying(true);
    }, []);

    /* Auto-advance. The scene's own length minus the dip, so adding the
       transition does not stretch the runtime the script is written to. */
    useEffect(() => {
        if (!running) return;
        const t = window.setTimeout(next, Math.max(400, msOf(scene) - DIP_MS));
        return () => window.clearTimeout(t);
    }, [running, scene, msOf, next]);

    const setFmt = useCallback((f: Format | null) => {
        setForcedFormat(f);
        const url = new URL(window.location.href);
        if (f) url.searchParams.set('format', f);
        else url.searchParams.delete('format');
        window.history.replaceState(null, '', url.toString());
    }, []);

    /* Switching cut mid-play would land on a scene that is not in the new cut. */
    const setCut = useCallback((wantShort: boolean) => {
        setShort(wantShort);
        if (dipRef.current) { window.clearTimeout(dipRef.current); dipRef.current = null; }
        targetRef.current = 0;
        setI(0); setDone(false); setPlaying(true); setDip(false);
        const url = new URL(window.location.href);
        if (wantShort) url.searchParams.set('cut', 'short');
        else url.searchParams.delete('cut');
        window.history.replaceState(null, '', url.toString());
    }, []);

    /* The chrome fades while the pointer is still, so a recording that starts
       mid-session is not a recording of a toolbar. */
    useEffect(() => {
        if (!showChrome) return;
        let t = window.setTimeout(() => setIdle(true), 2600);
        const wake = () => {
            setIdle(false);
            window.clearTimeout(t);
            t = window.setTimeout(() => setIdle(true), 2600);
        };
        window.addEventListener('pointermove', wake);
        window.addEventListener('keydown', wake);
        return () => {
            window.clearTimeout(t);
            window.removeEventListener('pointermove', wake);
            window.removeEventListener('keydown', wake);
        };
    }, [showChrome]);

    const fullscreen = useCallback(() => {
        const el = document.documentElement;
        if (document.fullscreenElement) void document.exitFullscreen();
        else void el.requestFullscreen?.();
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const tag = (e.target as HTMLElement | null)?.tagName || '';
            if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(tag)) return;
            const k = e.key.toLowerCase();
            if (e.key === ' ' || k === 'k') { e.preventDefault(); setPlaying(p => !p); }
            else if (e.key === 'ArrowRight' || k === 'n') { e.preventDefault(); next(); }
            else if (e.key === 'ArrowLeft' || k === 'p') { e.preventDefault(); prev(); }
            else if (e.key === 'Home' || k === 'r') { e.preventDefault(); restart(); }
            else if (k === 'h') { e.preventDefault(); setShowChrome(c => !c); }
            else if (k === 's') { e.preventDefault(); setScript(s => !s); }
            else if (k === 'f') { e.preventDefault(); fullscreen(); }
            else if (k === 'escape') navigate('/');
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [next, prev, restart, fullscreen, navigate]);

    const blurAfter = (e: React.MouseEvent<HTMLElement>) => e.currentTarget.blur();
    const chromeOn = showChrome && !idle;

    /* Frame geometry, in percent of the stage height. The empty bands top and
       bottom are the overlay-safe margins described at the top of the file. */
    const centred = scene.kind === 'title' || scene.kind === 'close';
    const wide = format === '16x9';
    /* Percent of frame height. The empty bands are the overlay-safe margins:
       the Status progress bar and the Reels buttons in portrait, YouTube's own
       title and control bars in landscape. */
    const rows = wide
        ? '8% 10% 72% 10%'
        : (centred ? '10% 7% 69% 14%' : '10% 7% 50% 3% 16% 14%');

    /* Portrait reads fine at the base ratios. Landscape has to push the words
       up: beside a picture they want the weight of a column, and on a title
       card they have the whole width to fill. */
    const textScale = !wide ? 1 : centred ? 1.9 : 1.35;

    const frameH = Math.round(u * 100);
    const frameW = Math.round((u * 100 * shape.w) / shape.h);

    return (
        <TourRunning value={running}>
            <div className="fixed inset-0 bg-black grid place-items-center overflow-hidden">
                {/* ── the frame ─────────────────────────────────────────── */}
                <div
                    ref={stageRef}
                    className="v-frame relative bg-sp-navy overflow-hidden"
                    style={{
                        ['--u' as string]: `${u}px`,
                        width: `min(100dvw, calc(100dvh * ${shape.w} / ${shape.h}))`,
                        height: `min(100dvh, calc(100dvw * ${shape.h} / ${shape.w}))`,
                    }}
                >
                    {/* A wash, so the navy is not a flat fill once it is compressed. */}
                    <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                            background:
                                'radial-gradient(120% 70% at 50% 8%, rgba(255,127,39,0.16), transparent 62%),'
                                + 'radial-gradient(100% 60% at 50% 100%, rgba(0,43,107,0.9), transparent 70%)',
                        }}
                    />

                    <div
                        className={`relative h-full w-full grid transition-opacity duration-200 ease-out motion-reduce:transition-none ${dip ? 'opacity-0' : 'opacity-100'}`}
                        style={{ gridTemplateRows: rows, ['--k' as string]: String(textScale) }}
                    >
                        {/* top overlay-safe band — deliberately empty */}
                        <div />

                        {/* the station bug: brand mark + chapter, always in frame */}
                        <div className="flex items-center justify-between" style={{ paddingInline: '6%' }}>
                            <img
                                src={salepilot}
                                alt=""
                                className="w-auto object-contain brightness-0 invert opacity-80"
                                style={{ height: 'calc(var(--u) * 3.1)' }}
                            />
                            <span key={`ch-${scene.id}`} className="v-eyebrow v-in text-sp-orange">
                                {scene.chapter}
                            </span>
                        </div>

                        {centred ? (
                            <>
                                {/* title and close cards: one centred block */}
                                <div className="min-h-0 flex flex-col justify-center" style={{ paddingInline: wide ? '14%' : '6%' }}>
                                    <Captions
                                        key={`cap-${scene.id}-${String(short)}`}
                                        scene={scene} short={short}
                                        running={running} reduced={reduced}
                                        mode="build" align="center" vAlign="center"
                                    />
                                    {scene.kind === 'close' && (
                                        <div className="text-center" style={{ marginTop: 'calc(var(--u) * 3.4 * var(--k, 1))' }}>
                                            <p className="v-url text-white">{DOMAIN}</p>
                                            {WHATSAPP && (
                                                <p className="v-small text-[#D7DEEA]" style={{ marginTop: 'calc(var(--u) * 0.8)' }}>
                                                    WhatsApp {WHATSAPP}
                                                </p>
                                            )}
                                            <Link
                                                to="/register"
                                                onClick={blurAfter}
                                                className="inline-block rounded-full bg-sp-orange font-bold text-sp-navy hover:brightness-110 transition"
                                                style={{
                                                    marginTop: 'calc(var(--u) * 2.2 * var(--k, 1))',
                                                    paddingInline: 'calc(var(--u) * 2.6 * var(--k, 1))',
                                                    paddingBlock: 'calc(var(--u) * 1 * var(--k, 1))',
                                                    fontSize: 'calc(var(--u) * 1.8 * var(--k, 1))',
                                                }}
                                            >
                                                Start the {TRIAL_DAYS} days
                                            </Link>
                                        </div>
                                    )}
                                </div>
                                <div />
                            </>
                        ) : wide ? (
                            <>
                                {/* Landscape: picture and caption column side by
                                    side. A near-square screen centred in a 16:9
                                    frame fills barely a third of its width, and
                                    the rest reads as dead air. */}
                                <div
                                    className="min-h-0 flex items-stretch"
                                    style={{ paddingInline: '4%', gap: '4%' }}
                                >
                                    <div className="min-w-0" style={{ flex: '0 0 56%' }}>
                                        <Fit base={420} max={6}>
                                            <div key={`vis-${scene.id}`} className="v-in">
                                                {scene.visual?.()}
                                            </div>
                                        </Fit>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <Captions
                                            key={`cap-${scene.id}-${String(short)}`}
                                            scene={scene} short={short}
                                            running={running} reduced={reduced}
                                            mode="replace" align="left" vAlign="center"
                                        />
                                    </div>
                                </div>
                                {/* bottom overlay-safe band — deliberately empty */}
                                <div />
                            </>
                        ) : (
                            <>
                                {/* Portrait: picture above, caption beneath it and
                                    bottom-aligned, the way a burned-in subtitle sits. */}
                                <div className="min-h-0" style={{ paddingInline: '4%' }}>
                                    <Fit base={420} max={6}>
                                        <div key={`vis-${scene.id}`} className="v-in">
                                            {scene.visual?.()}
                                        </div>
                                    </Fit>
                                </div>
                                <div />
                                <div className="min-h-0" style={{ paddingInline: '6%' }}>
                                    <Captions
                                        key={`cap-${scene.id}-${String(short)}`}
                                        scene={scene} short={short}
                                        running={running} reduced={reduced}
                                        mode="replace" align="left" vAlign="end"
                                    />
                                </div>
                                {/* bottom overlay-safe band — deliberately empty */}
                                <div />
                            </>
                        )}
                    </div>

                    {/* The chapter rail rides the top band, which carries no text.
                        It is chrome: it fades with everything else. */}
                    <div
                        className={`absolute top-0 inset-x-0 z-20 flex transition-opacity duration-500 ${chromeOn ? 'opacity-100' : 'opacity-0'}`}
                        style={{
                            gap: '0.4%',
                            paddingTop: 'calc(var(--u) * 2.6)',
                            paddingInline: wide ? '4%' : '6%',
                        }}
                    >
                        {scenes.map((s, idx) => (
                            <div
                                key={s.id}
                                className="flex-1 rounded-full bg-white/20 overflow-hidden"
                                style={{ height: 'calc(var(--u) * 0.42)' }}
                            >
                                <span
                                    key={`${s.id}-${idx}-${String(short)}`}
                                    className="block h-full rounded-full bg-sp-orange"
                                    style={
                                        i < idx ? { width: '0%' }
                                            : i > idx || done ? { width: '100%' }
                                                : reduced ? { width: '100%' }
                                                    : {
                                                        animation: `abFill ${msOf(s)}ms linear forwards`,
                                                        animationPlayState: running ? 'running' : 'paused',
                                                    }
                                    }
                                />
                            </div>
                        ))}
                    </div>
                </div>

                {/* ── chrome, which is never part of the frame you crop ──── */}
                <div
                    className={`fixed bottom-0 inset-x-0 z-30 px-4 pb-4 transition-opacity duration-500 ${chromeOn ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                >
                    <div className="mx-auto max-w-2xl rounded-2xl bg-black/70 backdrop-blur border border-white/10 px-3 py-2 flex items-center gap-2 text-white">
                        <button
                            onClick={e => { blurAfter(e); setPlaying(p => !p); }}
                            className="rounded-full bg-sp-orange text-sp-navy font-bold text-xs px-3 py-1.5 hover:brightness-110"
                        >
                            {done ? 'Done' : playing ? 'Pause' : 'Play'}
                        </button>
                        <button onClick={e => { blurAfter(e); prev(); }} className="text-xs px-2 py-1.5 rounded hover:bg-white/10">Prev</button>
                        <button onClick={e => { blurAfter(e); next(); }} className="text-xs px-2 py-1.5 rounded hover:bg-white/10">Next</button>
                        <button onClick={e => { blurAfter(e); restart(); }} className="text-xs px-2 py-1.5 rounded hover:bg-white/10">Restart</button>

                        <span className="tnum text-[11px] text-white/60 ml-1">
                            {fmtClock(elapsed)} / {fmtClock(runtime)}
                        </span>

                        <div className="ml-auto flex items-center gap-1">
                            <div className="flex rounded-full bg-white/10 p-0.5 mr-1">
                                {([['Full', false], ['Short', true]] as const).map(([label, want]) => (
                                    <button
                                        key={label}
                                        onClick={e => { blurAfter(e); setCut(want); }}
                                        className={`text-[11px] px-2 py-1 rounded-full transition ${short === want ? 'bg-sp-orange text-sp-navy font-bold' : 'text-white/70 hover:text-white'}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <div className="flex rounded-full bg-white/10 p-0.5 mr-1">
                                <button
                                    onClick={e => { blurAfter(e); setFmt(null); }}
                                    className={`text-[11px] px-2 py-1 rounded-full transition ${forcedFormat === null ? 'bg-white/20 text-white font-bold' : 'text-white/70 hover:text-white'}`}
                                    title="Match the shape to whoever is watching"
                                >
                                    Auto
                                </button>
                                {(Object.keys(FORMATS) as Format[]).map(f => (
                                    <button
                                        key={f}
                                        onClick={e => { blurAfter(e); setFmt(f); }}
                                        className={`text-[11px] px-2 py-1 rounded-full transition ${forcedFormat === f ? 'bg-sp-orange text-sp-navy font-bold' : 'text-white/70 hover:text-white'}`}
                                    >
                                        {FORMATS[f].label}
                                    </button>
                                ))}
                            </div>
                            <button onClick={e => { blurAfter(e); setScript(s => !s); }} className="text-xs px-2 py-1.5 rounded hover:bg-white/10">Script</button>
                            <button onClick={e => { blurAfter(e); setShowChrome(false); }} className="text-xs px-2 py-1.5 rounded hover:bg-white/10">Hide</button>
                            <button onClick={e => { blurAfter(e); fullscreen(); }} className="text-xs px-2 py-1.5 rounded hover:bg-white/10">Full screen</button>
                        </div>
                    </div>
                    <p className="mx-auto max-w-2xl mt-1.5 text-center text-[10px] text-white/35 tnum">
                        {shape.label} · frame {frameW}×{frameH}{forcedFormat ? '' : ' · auto'} · space play · ←→ scenes · h hide · s script · f full screen
                    </p>
                </div>

                {/* the voice-over, for whoever is reading it aloud */}
                {script && (
                    <div className="fixed bottom-[92px] inset-x-0 z-30 px-4">
                        <div className="mx-auto max-w-2xl rounded-2xl bg-black/80 backdrop-blur border border-white/10 p-4 text-white">
                            <p className="text-[10px] uppercase tracking-[0.2em] text-sp-orange font-bold mb-1.5">
                                {scene.chapter} · say
                            </p>
                            <p className="text-sm leading-relaxed text-white/85">{scene.say}</p>
                        </div>
                    </div>
                )}

                {/* the way back, and the way to bring the chrome back */}
                {!showChrome && (
                    <button
                        onClick={e => { blurAfter(e); setShowChrome(true); }}
                        className="fixed top-3 right-3 z-30 text-[10px] text-white/40 hover:text-white px-2 py-1 rounded"
                    >
                        controls
                    </button>
                )}
                <Link
                    to="/"
                    onClick={blurAfter}
                    className={`fixed top-3 left-3 z-30 text-[10px] text-white/40 hover:text-white px-2 py-1 rounded transition-opacity duration-500 ${chromeOn ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                >
                    ← salepilot.space
                </Link>
            </div>
        </TourRunning>
    );
};

export default AboutPage;
