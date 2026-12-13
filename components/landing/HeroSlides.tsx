import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MagneticButton, Reveal, useReducedMotion } from './motion';
import TillDemo from './TillDemo';
import SyncDemo from './SyncDemo';
import StockDemo from './StockDemo';

/**
 * The hero, as three problems.
 *
 * A shop owner arrives carrying one of a small number of complaints, and a
 * single headline can only speak to one of them. So each slide opens with the
 * complaint in the owner's own words, answers it in one line, and proves the
 * answer with the part of the product that does the work. The visitor stays
 * for the one that is theirs.
 *
 * Rules this is built to:
 *  - The trial button never moves and never rotates. It is the one thing the
 *    page exists to get pressed, and a target that slides away is a target
 *    people miss.
 *  - Only the slide on screen is mounted, so two demos are never animating
 *    behind an invisible one on somebody's phone.
 *  - It stops rotating while the pointer or the keyboard is inside it, while
 *    it is scrolled away, and while the tab is in the background. Text that
 *    moves on while it is being read is worse than no rotation at all.
 *  - `prefers-reduced-motion` gets no rotation: the first slide, and the dots
 *    to move between them.
 */

const HOLD_MS = 8000;

type Slide = {
    /** The complaint, in the words an owner would use. */
    problem: string;
    head: string;
    /** The part of the headline that carries the promise. */
    headAccent: string;
    body: string;
    caption: string;
    visual: React.ReactNode;
};

const SLIDES: Slide[] = [
    {
        problem: 'Busy all day. But did you make money?',
        head: 'Know your profit',
        headAccent: 'before you lock up.',
        body: 'A busy day is not always a good day. Every sale, every item and every kwacha, counted as you sell.',
        caption: 'Your profit, worked out as you sell.',
        visual: <TillDemo className="mx-auto w-full max-w-sm lg:max-w-none" />,
    },
    {
        problem: 'Network down. Customers waiting.',
        head: 'Keep selling when',
        headAccent: 'the line goes down.',
        body: 'The queue does not stop because the internet did. Sales go up the moment the signal is back — nothing lost, nothing charged twice.',
        caption: 'Held on the device, sent when the line returns.',
        visual: <SyncDemo tone="card" className="mx-auto w-full max-w-sm lg:max-w-none" />,
    },
    {
        problem: 'Sold out of the thing everybody wanted.',
        head: 'Never run out of',
        headAccent: 'what sells.',
        body: 'The shelf counts itself as you sell, and tells you what to buy before the fast movers run dry.',
        caption: 'Counted as it leaves the shelf.',
        visual: <StockDemo className="mx-auto w-full max-w-sm lg:max-w-none" />,
    },
];

const HeroSlides: React.FC<{ onStart: () => void; trialDays: number }> = ({ onStart, trialDays }) => {
    const reduced = useReducedMotion();
    const [i, setI] = useState(0);
    const [held, setHeld] = useState(false);
    const [seen, setSeen] = useState(false);
    const hostRef = useRef<HTMLDivElement | null>(null);

    const go = useCallback((n: number) => setI(((n % SLIDES.length) + SLIDES.length) % SLIDES.length), []);

    useEffect(() => {
        const host = hostRef.current;
        if (!host || typeof IntersectionObserver !== 'function') { setSeen(true); return; }
        let visible = false;
        const sync = () => setSeen(visible && !document.hidden);
        const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0.25 });
        io.observe(host);
        document.addEventListener('visibilitychange', sync);
        return () => { io.disconnect(); document.removeEventListener('visibilitychange', sync); };
    }, []);

    useEffect(() => {
        if (reduced || held || !seen) return;
        const t = window.setTimeout(() => go(i + 1), HOLD_MS);
        return () => window.clearTimeout(t);
    }, [reduced, held, seen, i, go]);

    const slide = SLIDES[i];
    const fade = reduced ? '' : 'animate-[tdIn_420ms_ease-out]';

    return (
        <div
            ref={hostRef}
            className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-32 pb-20 sm:pt-36 sm:pb-24 grid lg:grid-cols-[1.05fr_0.95fr] gap-12 lg:gap-10 items-center"
            onMouseEnter={() => setHeld(true)}
            onMouseLeave={() => setHeld(false)}
            onFocusCapture={() => setHeld(true)}
            onBlurCapture={() => setHeld(false)}
        >
            <div className="max-w-3xl">
                {/* Rotating. Min-heights keep the button below from walking up
                    and down the page as the copy changes length. */}
                <div key={i} className={fade}>
                    <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-sp-orange mb-4 min-h-[1.25rem]">
                        {slide.problem}
                    </p>
                    <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight leading-[1.04] lg:min-h-[9.5rem]">
                        {slide.head}{' '}
                        <br className="hidden sm:block" />
                        <span className="text-sp-orange">{slide.headAccent}</span>
                    </h1>
                    <p className="mt-6 text-lg sm:text-xl text-white/80 leading-snug max-w-xl lg:min-h-[5rem]">
                        {slide.body}
                    </p>
                </div>

                {/* Fixed. The same button on every slide, in the same place. */}
                <Reveal delay={200} className="mt-9 flex flex-col sm:flex-row gap-3 sm:items-center">
                    <MagneticButton
                        onClick={onStart}
                        className="w-full sm:w-auto min-h-[52px] px-8 rounded-lg bg-sp-orange text-white font-semibold text-base hover:brightness-95"
                    >
                        Start your {trialDays}-day free trial
                    </MagneticButton>
                </Reveal>

                <Reveal delay={260}>
                    <p className="mt-5 text-sm text-white/60">
                        No card and no deposit to start. Pay by mobile money when the trial ends.
                    </p>
                </Reveal>

                {/* The dot is drawn inside the button, not as the button:
                    index.css gives every control a 44px tap target on phones,
                    which turned these into three large circles. The target
                    stays; the mark on it is small. */}
                <div className="mt-6 flex items-center" role="tablist" aria-label="What SalePilot solves">
                    {SLIDES.map((s, n) => (
                        <button
                            key={s.head}
                            type="button"
                            role="tab"
                            aria-selected={n === i}
                            aria-label={s.problem}
                            onClick={() => go(n)}
                            className="grid place-items-center px-2 py-3 bg-transparent group"
                        >
                            <span
                                className={`block h-2 rounded-full transition-all duration-300 ${n === i
                                    ? 'w-8 bg-sp-orange'
                                    : 'w-2 bg-white/30 group-hover:bg-white/60'
                                    }`}
                            />
                        </button>
                    ))}
                </div>
            </div>

            <div className="relative lg:pl-4">
                <div key={i} className={fade}>
                    {slide.visual}
                    <p className="mt-3 text-center text-xs text-white/50">{slide.caption}</p>
                </div>
            </div>
        </div>
    );
};

export default HeroSlides;
