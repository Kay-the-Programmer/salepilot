import React from 'react';
import { api } from '../../services/api';
import type { BackendPlan } from '../../types/subscription';
import { Bar, CountUp, Figure, Row, Screen, Status, Tick, money, useSteps } from './stage';

/**
 * The tour's screens, each one a job the shop actually does.
 *
 * Every figure, account name, status and step in here is taken from the
 * running product, not invented for the video:
 *
 *  - the basket, prices and costs are the landing-page till demo's, so the
 *    tour and the front page agree about what a sale was worth;
 *  - the journal is what `accounting.service.recordSale` really posts, against
 *    the chart of accounts `ensureCoreAccounts` really seeds (1020 Mobile
 *    Money, 4010 Sales Revenue, 1200 Inventory, 5010 Cost of Goods Sold);
 *  - the cash-up arithmetic is `cash-math.ts` — opening float plus cash sales
 *    less refunds plus pay-ins less pay-outs, counted minus expected;
 *  - the roles and what each may do are `teamModel.ROLES`;
 *  - the things a manager is asked to allow are `override-rules.OverrideAction`;
 *  - loyalty earns at the real default, one point per K10 (`loyalty.service`);
 *  - stock counts carry on from the stock scene — 14 in, 9 sold, 5 left,
 *    under a reorder level of 6.
 *
 * If one of those changes in the product, it has to change here too: a demo
 * that shows a capability SalePilot does not have is the one thing on a sales
 * page that cannot be recovered from.
 */

/* ───────────────────────── Buying stock ──────────────────────────────── */

/**
 * What to buy, ordered, received short, and billed.
 *
 * Starts where the stock scene left off: mealie meal is under its reorder
 * level, so it is what SalePilot suggests buying. The delivery arrives two
 * bags short on purpose — that is the ordinary case, and receiving against the
 * order is how the difference is caught instead of being paid for.
 */
export const BuyStockVisual: React.FC = () => {
    const step = useSteps(5, [2600, 2600, 2800, 3000, 4000], { loop: true });

    const ORDERED = 20;
    const RECEIVED = 18;
    const UNIT_COST = 248;

    const stage = [
        { title: 'Suggested', status: 'To order' as const, tone: 'warn' as const },
        { title: 'Order placed', status: 'PO-1042', tone: 'idle' as const },
        { title: 'Delivery arrived', status: 'Receiving', tone: 'idle' as const },
        { title: 'Received', status: `${RECEIVED} of ${ORDERED}`, tone: 'warn' as const },
        { title: 'Bill matched', status: 'Owed', tone: 'ok' as const },
    ][step];

    return (
        <Screen
            title="Buy stock · Chilenje Wholesalers"
            right={<Status tone={stage.tone}>{stage.status}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">
                        {step < 3
                            ? 'SalePilot works out what is running out.'
                            : 'Only what arrived is paid for.'}
                    </span>
                    <span className="ml-auto font-bold text-primary">{stage.title}</span>
                </>
            }
        >
            <div className="space-y-1.5 min-h-[196px]">
                <Row tone={step === 0 ? 'warn' : 'plain'}>
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">
                        Mealie meal 25kg
                    </span>
                    <span className="text-[10px] text-brand-text-muted">5 left · reorder at 6</span>
                </Row>

                <Row on={step >= 1} tone="lead">
                    <span className="w-4 h-4 rounded bg-primary/20 text-primary text-[9px] font-bold grid place-items-center shrink-0 tnum">
                        {ORDERED}
                    </span>
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">
                        Ordered at {money(UNIT_COST)} each
                    </span>
                    <span className="text-[11px] font-bold text-brand-text tnum">
                        {money(ORDERED * UNIT_COST)}
                    </span>
                </Row>

                <Row on={step >= 2}>
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">
                        Delivery note checked at the door
                    </span>
                    <span className="text-[10px] font-bold text-brand-text-muted">
                        {step >= 3 ? `${RECEIVED} bags` : 'counting…'}
                    </span>
                </Row>

                <Row on={step >= 3} tone="warn">
                    <span className="text-[11px] font-semibold text-warning flex-1 min-w-0">
                        2 short — stock takes {RECEIVED}, not {ORDERED}
                    </span>
                </Row>

                <Row on={step >= 4} tone="ok">
                    <Tick className="w-4 h-4 text-[9px]" />
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">
                        Supplier bill matched to the delivery
                    </span>
                    <span className="text-[11px] font-bold text-brand-text tnum">
                        {money(RECEIVED * UNIT_COST)}
                    </span>
                </Row>
            </div>
        </Screen>
    );
};

/* ───────────────────────── The books ─────────────────────────────────── */

/**
 * The entry the sale wrote by itself.
 *
 * These four lines are exactly what the server posts for a K411 mobile-money
 * sale whose goods cost K356 — the money in, the revenue, the stock going off
 * the shelf and the cost of it — against the real account numbers. The point
 * of the scene is the last frame: it balances, and nobody typed it.
 */
export const BooksVisual: React.FC = () => {
    const step = useSteps(6, [1500, 1000, 1000, 1000, 1000, 9500], { loop: true });

    const LINES: { n: string; name: string; dr?: number; cr?: number }[] = [
        { n: '1020', name: 'Mobile Money', dr: 411 },
        { n: '4010', name: 'Sales Revenue', cr: 411 },
        { n: '1200', name: 'Inventory', cr: 356 },
        { n: '5010', name: 'Cost of Goods Sold', dr: 356 },
    ];

    const shown = Math.max(0, step - 1);
    const done = step >= 5;

    return (
        <Screen
            title="Books · Journal"
            right={<Status tone={done ? 'ok' : 'idle'}>{done ? 'Balanced' : 'Posting'}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">Nobody typed this entry.</span>
                    <span className="ml-auto font-bold text-primary">Written by the sale</span>
                </>
            }
        >
            <div className="min-h-[196px]">
                <p className="text-[10px] text-brand-text-muted px-1 pb-2">
                    Sale to Walk-in Customer — ID 1042
                </p>

                <div className="grid grid-cols-[1fr_auto_auto] gap-x-2 gap-y-1.5 items-center">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-brand-text-muted px-1">Account</span>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-brand-text-muted text-right w-14">Debit</span>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-brand-text-muted text-right w-14">Credit</span>

                    {LINES.map((l, i) => (
                        <React.Fragment key={l.n}>
                            <span
                                className={`text-[11px] font-semibold text-brand-text truncate px-1 transition-all duration-300 ${
                                    i < shown ? 'opacity-100' : 'opacity-0 translate-y-1'
                                }`}
                            >
                                <span className="text-brand-text-muted tnum mr-1.5">{l.n}</span>
                                {l.name}
                            </span>
                            <span className={`text-[11px] font-bold tnum text-right w-14 transition-opacity duration-300 ${i < shown ? 'opacity-100' : 'opacity-0'}`}>
                                {l.dr ? money(l.dr) : ''}
                            </span>
                            <span className={`text-[11px] font-bold tnum text-right w-14 transition-opacity duration-300 ${i < shown ? 'opacity-100' : 'opacity-0'}`}>
                                {l.cr ? money(l.cr) : ''}
                            </span>
                        </React.Fragment>
                    ))}
                </div>

                <div
                    className={`mt-3 pt-2.5 border-t border-brand-border grid grid-cols-[1fr_auto_auto] gap-x-2 items-center transition-opacity duration-500 ${
                        done ? 'opacity-100' : 'opacity-0'
                    }`}
                >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-success px-1">
                        Debits = credits
                    </span>
                    <span className="text-[11px] font-extrabold tnum text-right w-14 text-success">{money(767)}</span>
                    <span className="text-[11px] font-extrabold tnum text-right w-14 text-success">{money(767)}</span>
                </div>
            </div>
        </Screen>
    );
};

/* ───────────────────────── Cashing up ────────────────────────────────── */

/**
 * The drawer, counted blind.
 *
 * The cashier types what is in the drawer BEFORE the till says what should be
 * there — that is the whole value of the control, and it is what the real
 * close-of-day does. The arithmetic underneath is `cash-math.ts` line for line.
 */
export const CashUpVisual: React.FC = () => {
    const step = useSteps(5, [2500, 2500, 2800, 3000, 4200], { loop: true });

    const FLOAT = 500;
    const CASH_SALES = 1240;
    const REFUNDS = 42;
    const PAY_OUTS = 150;
    const EXPECTED = FLOAT + CASH_SALES - REFUNDS - PAY_OUTS; // 1,548
    const COUNTED = 1530;
    const VARIANCE = COUNTED - EXPECTED; // −18

    const MOVES = [
        { label: 'Opening float', value: money(FLOAT) },
        { label: 'Cash sales', value: `+${money(CASH_SALES)}` },
        { label: 'Cash refunds', value: `−${money(REFUNDS)}` },
        { label: 'Paid out of the drawer', value: `−${money(PAY_OUTS)}` },
    ];

    return (
        <Screen
            title="Till · Cash up"
            right={<Status tone={step >= 4 ? 'warn' : 'idle'}>{step >= 4 ? 'Short' : 'Counting'}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">Counted first, told after.</span>
                    <span className="ml-auto font-bold text-primary">Z report filed</span>
                </>
            }
        >
            <div className="min-h-[196px] space-y-1.5">
                <Row tone={step === 0 ? 'lead' : 'plain'}>
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0">
                        Cash in the drawer
                    </span>
                    <span className="text-sm font-extrabold text-brand-text tnum">
                        {step >= 1 ? money(COUNTED) : '—'}
                    </span>
                </Row>

                <div className={`transition-opacity duration-500 ${step >= 2 ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="rounded-lg bg-surface-variant/50 px-2.5 py-2 space-y-1">
                        {MOVES.map(m => (
                            <div key={m.label} className="flex items-baseline gap-2">
                                <span className="text-[10px] text-brand-text-muted flex-1 min-w-0 truncate">{m.label}</span>
                                <span className="text-[10px] font-bold text-brand-text tnum">{m.value}</span>
                            </div>
                        ))}
                        <div className="flex items-baseline gap-2 pt-1 mt-1 border-t border-brand-border">
                            <span className="text-[10px] font-bold text-brand-text flex-1">Should be there</span>
                            <span className="text-[11px] font-extrabold text-brand-text tnum">{money(EXPECTED)}</span>
                        </div>
                    </div>
                </div>

                <Row on={step >= 3} tone="warn">
                    <span className="text-[11px] font-bold text-warning flex-1 min-w-0">
                        Short by {money(Math.abs(VARIANCE))}
                    </span>
                    <span className="text-[10px] font-semibold text-brand-text-muted">
                        {step >= 4 ? 'Recorded against this shift' : ''}
                    </span>
                </Row>

                <p
                    className={`text-[10px] text-brand-text-muted px-1 transition-opacity duration-500 ${
                        step >= 4 ? 'opacity-100' : 'opacity-0'
                    }`}
                >
                    Every shift closes with a name, a time and a figure — so a shortfall is a
                    question you can ask, not one you find out about in a month.
                </p>
            </div>
        </Screen>
    );
};

/* ───────────────────────── Who may do what ───────────────────────────── */

/**
 * Roles, PINs, approvals and the log.
 *
 * The three roles and what each one may do are the real ones a store owner
 * assigns; the four things a manager is asked to allow are the real override
 * actions. The last frame is the point: the approval is recorded against the
 * person who gave it.
 */
export const ControlVisual: React.FC = () => {
    const step = useSteps(5, [2600, 2800, 2800, 3000, 3800], { loop: true });

    const ROLES = [
        { label: 'Admin', line: 'Everything, including settings and billing' },
        { label: 'Inventory Manager', line: 'Stock, orders and stock takes — no billing' },
        { label: 'Staff', line: 'Sells at the till, sees their own day' },
    ];

    return (
        <Screen
            title="Staff · Permissions"
            right={<Status tone={step >= 4 ? 'ok' : 'idle'}>{step >= 4 ? 'Approved' : 'Live'}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">Takings are not on by default for everyone.</span>
                    <span className="ml-auto font-bold text-primary">Activity log</span>
                </>
            }
        >
            <div className="min-h-[196px] space-y-1.5">
                {ROLES.map((r, i) => (
                    <Row key={r.label} on={step >= i} tone={step === i ? 'lead' : 'plain'}>
                        <span className="text-[11px] font-bold text-brand-text w-28 shrink-0 truncate">{r.label}</span>
                        <span className="text-[10px] text-brand-text-muted flex-1 min-w-0 truncate">{r.line}</span>
                    </Row>
                ))}

                <div className={`pt-1 transition-opacity duration-500 ${step >= 3 ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="rounded-lg border border-brand-border bg-background px-2.5 py-2">
                        <p className="text-[10px] font-bold text-brand-text">
                            Manager PIN needed: 15% off a {money(411)} basket
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                            {['Discount', 'Refund', 'Pay-out', 'No sale'].map(a => (
                                <span
                                    key={a}
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                        a === 'Discount'
                                            ? 'bg-sp-orange text-white'
                                            : 'bg-surface-variant text-brand-text-muted'
                                    }`}
                                >
                                    {a}
                                </span>
                            ))}
                        </div>
                        <p
                            className={`mt-1.5 text-[10px] font-semibold text-success transition-opacity duration-500 ${
                                step >= 4 ? 'opacity-100' : 'opacity-0'
                            }`}
                        >
                            Allowed by Grace M. · 17:42 · recorded against the sale
                        </p>
                    </div>
                </div>
            </div>
        </Screen>
    );
};

/* ───────────────────────── Customers ─────────────────────────────────── */

/**
 * The list that currently lives in somebody's phone.
 *
 * Points are earned at the real default rate — one for every K10 — so the K411
 * sale earns 41, which is the figure shown. The WhatsApp line is the shop's
 * own number answered from inside SalePilot, which is a thing it does today.
 */
export const CustomersVisual: React.FC = () => {
    const step = useSteps(5, [2600, 2800, 2900, 3000, 3700], { loop: true });

    return (
        <Screen
            title="Customers"
            right={<Status tone={step >= 2 ? 'ok' : 'idle'}>{step >= 2 ? '+41 points' : 'Walk-in'}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">Your shop's own WhatsApp, answered here.</span>
                    <span className="ml-auto font-bold text-primary">Loyalty · SMS · WhatsApp</span>
                </>
            }
        >
            <div className="min-h-[196px] space-y-1.5">
                <Row tone={step === 0 ? 'lead' : 'plain'}>
                    <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-[10px] font-bold grid place-items-center shrink-0">
                        BM
                    </span>
                    <span className="flex-1 min-w-0">
                        <span className="block text-[11px] font-bold text-brand-text truncate">Bwalya Mwale</span>
                        <span className="block text-[9px] text-brand-text-muted truncate">097 •• ••  · 11 visits</span>
                    </span>
                    <span className="text-[10px] font-bold text-brand-text tnum">
                        {step >= 2 ? '248 pts' : '207 pts'}
                    </span>
                </Row>

                <Row on={step >= 1}>
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">
                        Put on sale #1042
                    </span>
                    <span className="text-[10px] font-bold text-brand-text tnum">{money(411)}</span>
                </Row>

                <Row on={step >= 2} tone="ok">
                    <Tick className="w-4 h-4 text-[9px]" />
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0">
                        41 points earned — 1 for every {money(10)}
                    </span>
                </Row>

                <Row on={step >= 3} tone="lead">
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">
                        Receipt sent on WhatsApp
                    </span>
                    <span className="text-[9px] font-bold text-primary">Delivered</span>
                </Row>

                <p
                    className={`text-[10px] text-brand-text-muted px-1 transition-opacity duration-500 ${
                        step >= 4 ? 'opacity-100' : 'opacity-0'
                    }`}
                >
                    What each customer has bought, what they owe you, and who your best ones
                    actually are — not who you think they are.
                </p>
            </div>
        </Screen>
    );
};

/* ───────────────────────── Quotes and invoices ───────────────────────── */

/** A price offer that becomes a bill that becomes money in. */
export const DocsVisual: React.FC = () => {
    const step = useSteps(5, [2400, 2500, 2600, 2700, 2800], { loop: true });

    const STAGES = [
        { k: 'Quote QT-0087', v: 'Sent to Kafue Primary School', tone: 'plain' as const },
        { k: 'Accepted', v: 'Turned into an invoice, nothing retyped', tone: 'lead' as const },
        { k: 'Invoice IN-0112', v: `${money(8640)} · due in 14 days`, tone: 'plain' as const },
        { k: 'Part payment', v: `${money(5000)} received`, tone: 'ok' as const },
        { k: 'Still owed', v: `${money(3640)} · on their statement`, tone: 'warn' as const },
    ];

    return (
        <Screen
            title="Quotes & invoices"
            right={<Status tone={step >= 3 ? 'ok' : 'idle'}>{step >= 3 ? 'Part paid' : 'Open'}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">Stock only moves when it leaves the shop.</span>
                    <span className="ml-auto font-bold text-primary">Customer accounts</span>
                </>
            }
        >
            <div className="min-h-[196px] space-y-1.5">
                {STAGES.map((s, i) => (
                    <Row key={s.k} on={step >= i} tone={step === i ? s.tone : 'plain'}>
                        <span className="text-[11px] font-bold text-brand-text w-28 shrink-0 truncate">{s.k}</span>
                        <span className="text-[10px] text-brand-text-muted flex-1 min-w-0 truncate">{s.v}</span>
                    </Row>
                ))}
            </div>
        </Screen>
    );
};

/* ───────────────────────── Restaurant and bar ────────────────────────── */

/**
 * The same till, switched to hospitality.
 *
 * All four things here are real: the menu is its own list (a category is put
 * on the menu, so a grocery's shelf does not become a menu), a dish can be
 * marked sold out, a table keeps an open bill that rounds are added to, and a
 * customer scanning the table's QR code sends an order that rings at the till.
 */
export const HospitalityVisual: React.FC = () => {
    const step = useSteps(6, [2300, 2300, 2400, 2600, 2600, 2800], { loop: true });

    const ringing = step >= 3 && step < 5;

    return (
        <Screen
            title="Table 4 · Open bill"
            right={<Status tone={ringing ? 'warn' : step >= 5 ? 'ok' : 'idle'}>
                {ringing ? 'New order' : step >= 5 ? 'Settled' : 'Open'}
            </Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">A bar tab is an ordinary sale — nothing extra to buy.</span>
                    <span className="ml-auto font-bold text-primary">Menu · Tabs · QR</span>
                </>
            }
        >
            <div className="min-h-[196px] space-y-1.5">
                <Row tone={step === 0 ? 'lead' : 'plain'}>
                    <span className="w-4 h-4 rounded bg-primary/15 text-primary text-[9px] font-bold grid place-items-center shrink-0 tnum">2</span>
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">Mosi 375ml</span>
                    <span className="text-[11px] font-bold text-brand-text tnum">{money(40)}</span>
                </Row>

                <Row on={step >= 1}>
                    <span className="w-4 h-4 rounded bg-primary/15 text-primary text-[9px] font-bold grid place-items-center shrink-0 tnum">1</span>
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0 truncate">Chicken &amp; nshima</span>
                    <span className="text-[11px] font-bold text-brand-text tnum">{money(85)}</span>
                </Row>

                <Row on={step >= 2} tone="plain">
                    <span className="text-[10px] font-bold text-brand-text-muted flex-1 min-w-0 truncate">
                        T-bone — marked sold out, off the menu
                    </span>
                </Row>

                <div className={`transition-all duration-300 ${step >= 3 ? 'opacity-100' : 'opacity-0 translate-y-1'}`}>
                    <div className={`rounded-lg border px-2.5 py-2 ${ringing ? 'border-sp-orange bg-sp-orange/10' : 'border-success/30 bg-success/10'}`}>
                        <p className="text-[10px] font-bold text-brand-text">
                            {ringing ? 'Table 4 scanned the code and ordered' : 'Added to the table'}
                        </p>
                        <p className="text-[10px] text-brand-text-muted mt-0.5">
                            1 × Chips · 2 × Coke — {money(62)}
                        </p>
                    </div>
                </div>

                <Row on={step >= 5} tone="ok">
                    <Tick className="w-4 h-4 text-[9px]" />
                    <span className="text-[11px] font-bold text-brand-text flex-1 min-w-0">Bill settled</span>
                    <span className="text-[11px] font-extrabold text-brand-text tnum">{money(187)}</span>
                </Row>
            </div>
        </Screen>
    );
};

/* ───────────────────────── Rooms ─────────────────────────────────────── */

/**
 * A guesthouse's rooms.
 *
 * The real behaviour, which is worth being exact about: a room night is a
 * product that holds no stock, the stay is charged at CHECK-IN rather than on
 * the way out, and a room can never be let twice for the same night.
 */
export const RoomsVisual: React.FC = () => {
    const step = useSteps(5, [2300, 2400, 2600, 2700, 3000], { loop: true });

    const ROOMS = [
        { n: 'Room 1', rate: 450, state: 'Occupied' },
        { n: 'Room 2', rate: 450, state: 'Free' },
        { n: 'Room 3', rate: 650, state: 'Free' },
    ];

    return (
        <Screen
            title="Rooms · Tonight"
            right={<Status tone={step >= 3 ? 'ok' : 'idle'}>{step >= 3 ? 'Checked in' : '2 free'}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">What the rooms earned, in the same books as the bar.</span>
                    <span className="ml-auto font-bold text-primary">Bookings</span>
                </>
            }
        >
            <div className="min-h-[196px] space-y-1.5">
                {ROOMS.map((r, i) => {
                    const taken = r.state === 'Occupied' || (i === 1 && step >= 2);
                    return (
                        <Row key={r.n} on tone={i === 1 && step >= 1 ? 'lead' : 'plain'}>
                            <span className="text-[11px] font-bold text-brand-text w-20 shrink-0">{r.n}</span>
                            <span className="text-[10px] text-brand-text-muted flex-1 min-w-0">
                                {money(r.rate)} a night
                            </span>
                            <span className={`text-[9px] font-bold ${taken ? 'text-warning' : 'text-success'}`}>
                                {taken ? 'Taken' : 'Free'}
                            </span>
                        </Row>
                    );
                })}

                <Row on={step >= 2} tone="plain">
                    <span className="text-[10px] text-brand-text-muted flex-1 min-w-0 truncate">
                        Mr Phiri · 2 nights · Room 2
                    </span>
                    <span className="text-[10px] font-bold text-brand-text tnum">{money(900)}</span>
                </Row>

                <Row on={step >= 3} tone="ok">
                    <Tick className="w-4 h-4 text-[9px]" />
                    <span className="text-[11px] font-semibold text-brand-text flex-1 min-w-0">
                        Paid at check-in, not on the way out
                    </span>
                </Row>

                <p
                    className={`text-[10px] text-brand-text-muted px-1 transition-opacity duration-500 ${
                        step >= 4 ? 'opacity-100' : 'opacity-0'
                    }`}
                >
                    The same room can never be let twice for the same night.
                </p>
            </div>
        </Screen>
    );
};

/* ───────────────────────── Reports and insights ──────────────────────── */

/**
 * The figures, and a question asked in words.
 *
 * The tiles are the day the rest of the tour has been building: the K411 sale
 * is in them. "Insights" is on every tier, metered rather than gated, which is
 * why it is shown as part of the product and not as an upsell.
 */
export const ReportsVisual: React.FC = () => {
    const step = useSteps(4, [3200, 3500, 3800, 4500], { loop: true });

    return (
        <Screen
            title="Sales reports · Today"
            right={<Status tone="ok">Live</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">Every figure traces back to a sale you can open.</span>
                    <span className="ml-auto font-bold text-primary">Insights</span>
                </>
            }
        >
            <div className="min-h-[196px]">
                <div className="grid grid-cols-3 rounded-lg bg-surface-variant/50 divide-x divide-brand-border">
                    <Figure label="Took" value={<CountUp to={4820} />} />
                    <Figure label="Goods cost" value={<CountUp to={3994} />} />
                    <Figure label="Profit" value={<CountUp to={826} />} tone="ok" lead />
                </div>

                <div className="mt-2 space-y-1.5">
                    <Row on={step >= 1}>
                        <span className="text-[10px] text-brand-text-muted w-24 shrink-0">Best seller</span>
                        <span className="text-[10px] font-semibold text-brand-text flex-1 min-w-0 truncate">Mealie meal 25kg · 9</span>
                    </Row>
                    <Row on={step >= 1}>
                        <span className="text-[10px] text-brand-text-muted w-24 shrink-0">Best margin</span>
                        <span className="text-[10px] font-semibold text-brand-text flex-1 min-w-0 truncate">Bread · 28%</span>
                    </Row>
                    <Row on={step >= 2}>
                        <span className="text-[10px] text-brand-text-muted w-24 shrink-0">Dead stock</span>
                        <span className="text-[10px] font-semibold text-warning flex-1 min-w-0 truncate">4 lines unsold in 90 days</span>
                    </Row>
                </div>

                <div className={`mt-2 transition-opacity duration-500 ${step >= 3 ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-2">
                        <p className="text-[10px] font-bold text-brand-text">
                            “Which day last month did I make the most?”
                        </p>
                        <p className="text-[10px] text-brand-text-muted mt-0.5">
                            Asked in your own words. Answered from your own figures.
                        </p>
                    </div>
                </div>
            </div>
        </Screen>
    );
};

/* ───────────────────────── Everywhere ────────────────────────────────── */

/** The three places SalePilot runs, on one subscription. */
export const DevicesVisual: React.FC = () => {
    const step = useSteps(4, [2200, 2200, 2400, 6200], { loop: true });

    const DEVICES = [
        { name: 'The counter', line: 'Windows app or any browser', w: 'w-full' },
        { name: 'The supervisor', line: 'Android phone', w: 'w-1/2' },
        { name: 'The tablet by the door', line: 'Browser, no install', w: 'w-3/4' },
    ];

    return (
        <Screen
            title="One shop · every device"
            right={<Status tone={step >= 3 ? 'ok' : 'idle'}>{step >= 3 ? 'In step' : 'Syncing'}</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">Not per till. Not per computer.</span>
                    <span className="ml-auto font-bold text-primary">One price per shop</span>
                </>
            }
        >
            <div className="min-h-[196px] space-y-2.5 pt-2">
                {DEVICES.map((d, i) => (
                    <div key={d.name} className={`transition-all duration-500 ${step >= i ? 'opacity-100' : 'opacity-0 translate-y-2'}`}>
                        <div className="flex items-baseline gap-2">
                            <span className="text-[11px] font-bold text-brand-text flex-1 min-w-0 truncate">{d.name}</span>
                            <span className="text-[9px] text-brand-text-muted">{d.line}</span>
                        </div>
                        <div className="mt-1.5">
                            <Bar pct={step >= i ? 100 : 0} tone={step >= 3 ? 'ok' : 'lead'} />
                        </div>
                    </div>
                ))}

                <p
                    className={`text-[10px] text-brand-text-muted px-1 pt-1 transition-opacity duration-500 ${
                        step >= 3 ? 'opacity-100' : 'opacity-0'
                    }`}
                >
                    Sign in anywhere and it is the same shop, the same stock and the same
                    figures — a sale rung up at the counter is on the owner's phone.
                </p>
            </div>
        </Screen>
    );
};

/* ───────────────────────── What it costs ─────────────────────────────── */

/**
 * The tiers, as the server will actually charge them.
 *
 * Fetched from `GET /subscriptions/plans`, exactly as the landing page's
 * pricing block is, and for the same reason: the Super Admin catalogue is the
 * live tier table, so a price shown in a recorded demo cannot drift away from
 * the price a prospect is quoted. There is no hardcoded fallback table here on
 * purpose — a wrong price in a video is worse than no price.
 */
export const PlansVisual: React.FC = () => {
    const [plans, setPlans] = React.useState<BackendPlan[] | null>(null);
    const [failed, setFailed] = React.useState(false);
    const step = useSteps(4, [1600, 1600, 1600, 9200], { loop: true });

    React.useEffect(() => {
        let alive = true;
        api.get<BackendPlan[]>('/subscriptions/plans')
            .then(d => { if (alive) setPlans(Array.isArray(d) ? d : []); })
            .catch(() => { if (alive) setFailed(true); });
        return () => { alive = false; };
    }, []);

    const ordered = (plans || []).slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    return (
        <Screen
            title="Plans"
            right={<Status tone="idle">Per shop, per month</Status>}
            foot={
                <>
                    <span className="text-brand-text-muted">14 days free. No card, no deposit.</span>
                    <span className="ml-auto font-bold text-primary">Pay by mobile money</span>
                </>
            }
        >
            <div className="min-h-[196px]">
                {!plans && !failed && (
                    <div className="space-y-1.5 pt-2" aria-hidden="true">
                        {[0, 1, 2].map(i => (
                            <div key={i} className="h-12 rounded-lg bg-surface-variant animate-pulse" />
                        ))}
                    </div>
                )}

                {failed && (
                    <p className="text-[11px] text-brand-text-muted py-8 text-center">
                        Today's prices are on the pricing page.
                    </p>
                )}

                <div className="space-y-1.5">
                    {ordered.map((p, i) => (
                        <Row key={p.id} on={step >= i} tone={p.isPopular ? 'lead' : 'plain'}>
                            <span className="flex-1 min-w-0">
                                <span className="block text-[11px] font-extrabold text-brand-text truncate">
                                    {p.name}
                                    {p.isPopular && (
                                        <span className="ml-1.5 px-1.5 py-px rounded bg-sp-orange text-white text-[8px] font-bold uppercase tracking-wider align-middle">
                                            Most shops
                                        </span>
                                    )}
                                </span>
                                {/* Blown up to fill a frame, a clipped sentence reads as a
                                    bug rather than as a space-saving. Two lines, then stop. */}
                                <span className="block text-[9px] text-brand-text-muted leading-snug line-clamp-2">{p.description}</span>
                            </span>
                            <span className="text-right shrink-0">
                                <span className="block text-sm font-extrabold text-brand-text tnum">
                                    {p.currency || 'ZMW'} {p.price.toLocaleString()}
                                </span>
                                <span className="block text-[8px] text-brand-text-muted">/ shop / month</span>
                            </span>
                        </Row>
                    ))}
                </div>

                {ordered.length > 0 && (
                    <p
                        className={`mt-2 text-[10px] text-brand-text-muted px-1 transition-opacity duration-500 ${
                            step >= 3 ? 'opacity-100' : 'opacity-0'
                        }`}
                    >
                        Every plan sells, counts stock and keeps the books. The plans differ in
                        how much of the business they run, not in how much of the till you get.
                    </p>
                )}
            </div>
        </Screen>
    );
};
