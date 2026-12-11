import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../components/landing/LandingPageHeader';
import LandingPricing from '../components/landing/LandingPricing';
import LandingFooter from '../components/landing/LandingFooter';
import {
    BackToTop, CursorSpotlight, MagneticButton, Reveal, TiltCard, useScrollToId,
} from '../components/landing/motion';

import miniMart from '../assets/mini-mart.png';
import hardware from '../assets/hardware.png';
import pharmacy from '../assets/pharmacy.png';
import restaurant from '../assets/resturant.png';
import boutique from '../assets/boutique.png';
import retailShop from '../assets/retail-shop.png';
import offlineArt from '../assets/offline.png';

/**
 * The public front door.
 *
 * Until this existed, every public URL — `/`, `/pricing`, `www` — rendered a
 * login box, so nobody could find out what SalePilot was or what it cost
 * without already having an account. This is the page that answers both.
 *
 * Two rules it is written to:
 *  - every claim is one the product can actually keep today (no ZRA Smart
 *    Invoice here: it is built but not shipped), and
 *  - no invented social proof — no testimonials, no customer logos, no
 *    "trusted by N shops". When there are real numbers they can go in.
 */

const TRIAL_DAYS = 14;

// ── Small building blocks ───────────────────────────────────────────────────

const Section: React.FC<{
    id?: string;
    className?: string;
    children: React.ReactNode;
}> = ({ id, className = '', children }) => (
    <section id={id} className={`scroll-mt-20 py-20 sm:py-28 ${className}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6">{children}</div>
    </section>
);

const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p className="text-xs font-bold uppercase tracking-[0.18em] text-sp-orange mb-3">{children}</p>
);

const FEATURES = [
    {
        title: 'Sell in two taps — online or not',
        body:
            'Ring up a sale, take cash or mobile money, print or send the receipt. If the '
            + 'network drops mid-queue the till keeps working and syncs everything the moment '
            + 'it comes back.',
    },
    {
        title: 'Your real profit, not just your takings',
        body:
            'Cost price, margin per item, and what has been sitting on the shelf for months. '
            + 'A busy day and a profitable day are not the same day, and the difference is the '
            + 'thing most shops cannot see.',
    },
    {
        title: 'Stock that keeps its own count',
        body:
            'Unlimited products, bulk import from a spreadsheet, barcode scanning, stock takes '
            + 'and a warning before you run out of the thing that sells.',
    },
    {
        title: 'Money you can account for at close',
        body:
            'Open a till session, count the drawer at the end and see the shortfall if there is '
            + 'one. A manager PIN is required before a discount, a refund or a pay-out — and '
            + 'every one of them is recorded against the person who approved it.',
    },
    {
        title: 'Suppliers, orders and what you owe',
        body:
            'Purchase orders, goods received against the bill, and what each supplier actually '
            + 'charges you over time.',
    },
    {
        title: 'Customers, loyalty and WhatsApp',
        body:
            'Keep the customer list that currently lives in somebody\'s phone, run a simple '
            + 'loyalty scheme, and answer your shop WhatsApp from the same screen.',
    },
];

const TRADES = [
    { img: miniMart, name: 'Mini-marts & tuck shops', line: 'Fast queues, tight margins' },
    { img: hardware, name: 'Hardware', line: 'Deep catalogues, trade customers' },
    { img: pharmacy, name: 'Pharmacies', line: 'Stock control that has to be right' },
    { img: restaurant, name: 'Restaurants & bars', line: 'Menus, tables and open tabs' },
    { img: boutique, name: 'Boutiques & salons', line: 'One counter, one owner' },
    { img: retailShop, name: 'General retail', line: 'Several shops, one owner' },
];

const FAQS = [
    {
        q: 'Do I need internet to use it?',
        a:
            'Not to sell. The till keeps taking sales with no connection and syncs when the '
            + 'network returns, so a dropped line does not stop trade. You need a connection to '
            + 'sync between devices and to see your reports up to the minute.',
    },
    {
        q: `What happens after the ${TRIAL_DAYS} days?`,
        a:
            'You pick a plan and pay by mobile money. Nothing is deleted if you are late — '
            + 'there is a short grace period, and your data stays yours either way.',
    },
    {
        q: 'Can I use it on more than one device?',
        a:
            'Yes, and it costs no extra. One subscription covers the shop: the counter PC, '
            + 'phones and tablets all sign in to the same shop. SalePilot runs in the browser, '
            + 'as a Windows app and as an Android app.',
    },
    {
        q: 'What about my second shop?',
        a:
            'Each shop is its own subscription. On the top plan you also get one dashboard '
            + 'across every shop you own, so you can compare them without driving to any of them.',
    },
    {
        q: 'Can I bring in the products I already have?',
        a:
            'Yes — import them from a spreadsheet. If you only have prices on paper you can add '
            + 'them as you sell, and the catalogue builds itself over the first week.',
    },
    {
        q: 'Who can see my shop\'s numbers?',
        a:
            'You decide. Staff get only the screens their role needs — a cashier sells and sees '
            + 'their own day, a manager sees the shop. Takings and margins are not on by default '
            + 'for everyone.',
    },
];

// ── The page ────────────────────────────────────────────────────────────────

const LandingPage: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();

    const goRegister = () => navigate('/register');
    const goLogin = () => navigate('/login');

    // `/pricing` is the same page, opened at the pricing block — a shareable
    // link for the question people ask first.
    const scrollToId = useScrollToId();
    useEffect(() => {
        const target = location.pathname === '/pricing' ? 'pricing' : location.hash.slice(1);
        if (!target) return;
        // After the first paint, so the section exists to scroll to.
        const id = window.setTimeout(() => scrollToId(target), 80);
        return () => window.clearTimeout(id);
    }, [location.pathname, location.hash, scrollToId]);

    return (
        <div className="min-h-screen bg-background text-brand-text">
            <Header onLogin={goLogin} onStartFree={goRegister} />

            {/* ── Hero ─────────────────────────────────────────────────── */}
            <header className="relative overflow-hidden bg-sp-navy text-white">
                <div
                    aria-hidden="true"
                    className="absolute -top-24 -right-24 w-[32rem] h-[32rem] rounded-full bg-sp-orange/20 blur-3xl"
                />
                {/* Follows the cursor across the navy. Scoped to the hero: on
                    the light sections below it would read as a smudge. */}
                <CursorSpotlight />
                <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-32 pb-20 sm:pt-40 sm:pb-28">
                    <div className="max-w-3xl">
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-sp-orange mb-5">
                            Point of sale · Stock · Books
                        </p>
                        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05]">
                            Know what you sold, what is left,
                            <span className="text-sp-orange"> and what you actually made.</span>
                        </h1>
                        <p className="mt-6 text-lg sm:text-xl text-white/80 leading-relaxed max-w-2xl">
                            SalePilot is a till, a stock book and an accounts book in one. It keeps
                            selling when the network drops, and it runs on the computer, the phone
                            and the tablet you already have — one price for all of them.
                        </p>

                        <div className="mt-9 flex flex-col sm:flex-row gap-3 sm:items-center">
                            {/* The one button this page exists to get pressed. */}
                            <MagneticButton
                                onClick={goRegister}
                                className="w-full sm:w-auto min-h-[52px] px-8 rounded-lg bg-sp-orange text-white font-semibold text-base hover:brightness-95"
                            >
                                Start your {TRIAL_DAYS}-day free trial
                            </MagneticButton>

                        </div>

                        <p className="mt-5 text-sm text-white/60">
                            No card and no deposit to start. Pay by mobile money when the trial ends.
                        </p>
                    </div>
                </div>

                {/* Three facts, not three boasts. */}
                <div className="relative border-t border-white/10">
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
                        {[
                            ['Sells offline', 'The queue does not stop when the line does'],
                            ['Web, Windows & Android', 'One subscription covers the shop'],
                            ['Kwacha, mobile money, WhatsApp', 'Built for how Zambian shops trade'],
                        ].map(([head, sub]) => (
                            <div key={head} className="py-6 sm:px-6 first:sm:pl-0 last:sm:pr-0">
                                <p className="font-bold text-white">{head}</p>
                                <p className="text-sm text-white/60 mt-1">{sub}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </header>

            {/* ── What you get ─────────────────────────────────────────── */}
            <Section id="features">
                <Reveal className="max-w-2xl">
                    <Eyebrow>What you get</Eyebrow>
                    <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                        Everything the shop runs on, in one place.
                    </h2>
                    <p className="mt-4 text-brand-text-muted leading-relaxed">
                        Not a till that needs three other programs around it. The sale, the stock
                        it came out of and the entry in your books are the same event.
                    </p>
                </Reveal>

                <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {FEATURES.map((f, i) => (
                        <Reveal key={f.title} delay={i * 70} className="h-full">
                            <TiltCard className="h-full rounded-2xl border border-brand-border bg-surface p-7">
                                <h3 className="font-bold text-lg leading-snug">{f.title}</h3>
                                <p className="mt-3 text-sm text-brand-text-muted leading-relaxed">
                                    {f.body}
                                </p>
                            </TiltCard>
                        </Reveal>
                    ))}
                </div>
            </Section>

            {/* ── Offline ──────────────────────────────────────────────── */}
            <section className="bg-sp-navy text-white overflow-hidden">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24 grid lg:grid-cols-2 gap-12 items-center">
                    <Reveal>
                        <Eyebrow>When the network goes</Eyebrow>
                        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                            A till that stops trading is worse than a notebook.
                        </h2>
                        <p className="mt-5 text-white/80 leading-relaxed">
                            Most shop software assumes a connection that Zambian shops do not
                            always have. SalePilot holds the sale on the device, keeps printing
                            receipts, and pushes everything up the moment the line returns — with
                            no double-charging and no lost tickets when it does.
                        </p>
                        <ul className="mt-7 space-y-3 text-white/80">
                            {[
                                'Sales, refunds and receipts keep working with no signal',
                                'Nothing is entered twice when the connection comes back',
                                'The phone and the counter PC catch each other up',
                            ].map(line => (
                                <li key={line} className="flex gap-3">
                                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-sp-orange shrink-0" />
                                    <span>{line}</span>
                                </li>
                            ))}
                        </ul>
                    </Reveal>
                    <Reveal delay={120} className="relative">
                        <img
                            src={offlineArt}
                            alt=""
                            aria-hidden="true"
                            loading="lazy"
                            className="w-full h-auto rounded-2xl"
                        />
                    </Reveal>
                </div>
            </section>

            {/* ── Who it is for ────────────────────────────────────────── */}
            <Section id="who">
                <Reveal className="max-w-2xl">
                    <Eyebrow>Who it is for</Eyebrow>
                    <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                        Built for the shop you actually run.
                    </h2>
                    <p className="mt-4 text-brand-text-muted leading-relaxed">
                        One counter or six branches, a bar with open tabs or a guesthouse with
                        rooms — the till changes to suit the trade.
                    </p>
                </Reveal>

                <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {TRADES.map((t, i) => (
                        <Reveal key={t.name} delay={i * 70} className="h-full">
                            <TiltCard className="h-full rounded-2xl border border-brand-border bg-surface overflow-hidden group">
                                <div className="aspect-[4/3] bg-warm-50 overflow-hidden">
                                    <img
                                        src={t.img}
                                        alt=""
                                        aria-hidden="true"
                                        loading="lazy"
                                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                    />
                                </div>
                                <div className="p-5">
                                    <h3 className="font-bold">{t.name}</h3>
                                    <p className="text-sm text-brand-text-muted mt-1">{t.line}</p>
                                </div>
                            </TiltCard>
                        </Reveal>
                    ))}
                </div>
            </Section>

            {/* ── Pricing ──────────────────────────────────────────────── */}
            <LandingPricing onStart={goRegister} />

            {/* ── FAQ ──────────────────────────────────────────────────── */}
            <Section id="faq" className="bg-surface">
                <div className="max-w-3xl mx-auto">
                    <Reveal className="text-center">
                        <Eyebrow>Questions</Eyebrow>
                        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                            The things people ask first.
                        </h2>
                    </Reveal>

                    <Reveal className="mt-12 block divide-y divide-brand-border border-y border-brand-border">
                        {FAQS.map(item => (
                            <details key={item.q} className="group py-5">
                                <summary className="flex items-center justify-between gap-4 cursor-pointer list-none font-semibold min-h-[32px]">
                                    <span>{item.q}</span>
                                    <span
                                        aria-hidden="true"
                                        className="shrink-0 w-6 h-6 rounded-full border border-brand-border grid place-items-center text-brand-text-muted transition-transform group-open:rotate-45"
                                    >
                                        +
                                    </span>
                                </summary>
                                <p className="mt-3 text-brand-text-muted leading-relaxed pr-10">
                                    {item.a}
                                </p>
                            </details>
                        ))}
                    </Reveal>
                </div>
            </Section>

            {/* ── Close ────────────────────────────────────────────────── */}
            <section className="bg-background pb-24">
                <div className="max-w-5xl mx-auto px-4 sm:px-6">
                    <Reveal className="relative overflow-hidden rounded-3xl bg-sp-navy px-8 py-14 sm:px-14 sm:py-16 text-center text-white">
                        <CursorSpotlight size={420} />
                        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                            Try it on tomorrow's trading.
                        </h2>
                        <p className="mt-4 text-white/80 max-w-xl mx-auto leading-relaxed">
                            {TRIAL_DAYS} days, the whole product, nothing to pay up front. If it has
                            not earned its keep by then, walk away.
                        </p>
                        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
                            <button
                                onClick={goRegister}
                                className="min-h-[52px] px-8 rounded-lg bg-sp-orange text-white font-semibold hover:brightness-95 transition-all"
                            >
                                Start your free trial
                            </button>
                            <button
                                onClick={goLogin}
                                className="min-h-[52px] px-8 rounded-lg border border-white/30 text-white font-semibold hover:bg-white/10 transition-colors"
                            >
                                I already have an account
                            </button>
                        </div>
                    </Reveal>
                </div>
            </section>

            <LandingFooter />
            <BackToTop />
        </div>
    );
};

export default LandingPage;
