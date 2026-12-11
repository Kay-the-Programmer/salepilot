import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { BackendPlan } from '../../types/subscription';
import { Reveal, TiltCard } from './motion';

/**
 * Public pricing, hydrated from `GET /subscriptions/plans`.
 *
 * Deliberately NOT a hardcoded table. The Super Admin catalogue is the live
 * tier table — it already drives the paywall, the capacity limits and the
 * invoices — so the price a stranger reads here is the price the server will
 * actually charge them. A static copy would drift the moment a tier changed,
 * and the version a prospective customer sees is the worst one to get wrong.
 */

const CheckIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
        <path
            fillRule="evenodd"
            d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 1 1 1.4-1.4l3.8 3.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
            clipRule="evenodd"
        />
    </svg>
);

type Cycle = 'monthly' | 'annual';

const LandingPricing: React.FC<{ onStart: () => void }> = ({ onStart }) => {
    const [plans, setPlans] = useState<BackendPlan[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [cycle, setCycle] = useState<Cycle>('monthly');

    useEffect(() => {
        let alive = true;
        api.get<BackendPlan[]>('/subscriptions/plans')
            .then(data => { if (alive) setPlans(Array.isArray(data) ? data : []); })
            .catch(() => { if (alive) setFailed(true); });
        return () => { alive = false; };
    }, []);

    const ordered = (plans || []).slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    // Every tier carries the discount the server will actually apply.
    const discount = ordered.find(p => p.annualDiscountPercent)?.annualDiscountPercent ?? 20;

    const priceFor = (plan: BackendPlan): { amount: string; unit: string } => {
        if (cycle === 'annual') {
            const yearly = Math.round(plan.price * 12 * (1 - discount / 100));
            return { amount: yearly.toLocaleString(), unit: '/ shop / year' };
        }
        return { amount: plan.price.toLocaleString(), unit: '/ shop / month' };
    };

    return (
        <section id="pricing" className="scroll-mt-20 py-20 sm:py-28 bg-background">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
                <Reveal className="text-center max-w-2xl mx-auto">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-sp-orange mb-3">
                        Pricing
                    </p>
                    <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-brand-text">
                        One price per shop. Every device included.
                    </h2>
                    <p className="mt-4 text-brand-text-muted leading-relaxed">
                        Not per till, not per computer. Put SalePilot on the counter PC, the
                        supervisor's phone and the tablet by the door for the same money.
                    </p>
                </Reveal>

                {/* Billing cycle */}
                <div className="mt-10 flex justify-center">
                    <div
                        role="tablist"
                        aria-label="Billing period"
                        className="inline-flex items-center p-1 rounded-full bg-surface-variant border border-brand-border"
                    >
                        {(['monthly', 'annual'] as Cycle[]).map(c => (
                            <button
                                key={c}
                                role="tab"
                                aria-selected={cycle === c}
                                onClick={() => setCycle(c)}
                                className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors ${
                                    cycle === c
                                        ? 'bg-sp-navy text-white shadow-sm'
                                        : 'text-brand-text-muted hover:text-brand-text'
                                }`}
                            >
                                {c === 'monthly' ? 'Monthly' : `Yearly — save ${discount}%`}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Cards */}
                <div className="mt-12 grid gap-6 lg:grid-cols-3 items-start">
                    {!plans && !failed && [0, 1, 2].map(i => (
                        <div
                            key={i}
                            className="rounded-2xl border border-brand-border bg-surface p-8 animate-pulse"
                            aria-hidden="true"
                        >
                            <div className="h-5 w-24 bg-surface-variant rounded" />
                            <div className="h-10 w-32 bg-surface-variant rounded mt-6" />
                            <div className="space-y-3 mt-8">
                                {[...Array(6)].map((_, n) => (
                                    <div key={n} className="h-3 w-full bg-surface-variant rounded" />
                                ))}
                            </div>
                        </div>
                    ))}

                    {ordered.map((plan, idx) => {
                        const { amount, unit } = priceFor(plan);
                        const featured = !!plan.isPopular;
                        return (
                            <Reveal key={plan.id} delay={idx * 90} className="h-full">
                            <TiltCard
                                className={`relative rounded-2xl bg-surface p-8 flex flex-col h-full ${
                                    featured
                                        ? 'border-2 border-sp-orange shadow-lg lg:-mt-4 lg:pb-12'
                                        : 'border border-brand-border'
                                }`}
                            >
                                {featured && (
                                    <span className="absolute -top-3 left-8 px-3 py-1 rounded-full bg-sp-orange text-white text-[11px] font-bold uppercase tracking-wider">
                                        Most shops
                                    </span>
                                )}

                                <h3 className="text-xl font-bold text-brand-text">{plan.name}</h3>
                                <p className="mt-2 text-sm text-brand-text-muted leading-relaxed min-h-[2.5rem]">
                                    {plan.description}
                                </p>

                                <div className="mt-6 flex items-baseline gap-1.5">
                                    <span className="text-sm font-semibold text-brand-text-muted">
                                        {plan.currency || 'ZMW'}
                                    </span>
                                    <span className="text-4xl font-extrabold tracking-tight text-brand-text tabular-nums">
                                        {amount}
                                    </span>
                                </div>
                                <p className="text-sm text-brand-text-muted mt-1">{unit}</p>

                                <button
                                    onClick={onStart}
                                    className={`mt-7 w-full min-h-[48px] rounded-lg font-semibold transition-all ${
                                        featured
                                            ? 'bg-sp-orange text-white hover:brightness-95'
                                            : 'bg-sp-navy text-white hover:bg-sp-navy-light'
                                    }`}
                                >
                                    Start free trial
                                </button>

                                <ul className="mt-8 space-y-3 text-sm">
                                    {plan.features?.map((f, i) => (
                                        <li key={i} className="flex gap-3 text-brand-text-muted">
                                            <CheckIcon className="w-4 h-4 mt-0.5 shrink-0 text-sp-orange" />
                                            <span>{f}</span>
                                        </li>
                                    ))}
                                </ul>
                            </TiltCard>
                            </Reveal>
                        );
                    })}
                </div>

                {failed && (
                    <div className="mt-10 text-center">
                        <p className="text-brand-text-muted">
                            We could not load today's prices just now.
                        </p>
                        <button
                            onClick={onStart}
                            className="mt-4 inline-flex min-h-[48px] items-center px-7 rounded-lg bg-sp-orange text-white font-semibold hover:brightness-95 transition-all"
                        >
                            Start your free trial
                        </button>
                    </div>
                )}

                <p className="mt-10 text-center text-sm text-brand-text-muted max-w-2xl mx-auto">
                    Every plan starts with a 14-day free trial — no card, no deposit. Pay by mobile
                    money when it ends. Each shop you run is its own subscription.
                </p>
            </div>
        </section>
    );
};

export default LandingPricing;
