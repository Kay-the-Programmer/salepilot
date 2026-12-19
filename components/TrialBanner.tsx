import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getCurrentUser } from '../services/authService';

/**
 * A quiet strip warning that the trial or subscription is about to run out,
 * and a louder one once it has and the shop is inside its grace days.
 *
 * SalePilot is paid-only, so lapsing stops the till. A shop should never be
 * surprised by that: the 7-day trial is short, and in this market a
 * mobile-money payment can take a day to clear, so the warning has to start
 * before the date and keep going through the grace period.
 *
 * Full-height pages shrink by its height (--sp-app-h in index.css), so nothing at
 * the foot of a page, such as the till's Pay button, is pushed off the screen.
 *
 * Deliberately not a modal — it must not interrupt someone serving a customer.
 * The hard stop is `SubscriptionRequiredHost`, and only after grace.
 */

/** Grace days the server allows after expiry; mirrors SUBSCRIPTION_GRACE_DAYS. */
const GRACE_DAYS = 3;
/** Start warning this many days before the end date. */
const WARN_WITHIN_DAYS = 3;

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

const dayDiff = (from: number, to: number) => Math.ceil((to - from) / 86400000);

const TrialBanner: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [dismissed, setDismissed] = useState(false);
    const user = getCurrentUser();

    const state = useMemo(() => {
        const status = user?.subscriptionStatus;
        const endsAt = user?.subscriptionEndsAt ? new Date(user.subscriptionEndsAt).getTime() : NaN;
        if (!status || !Number.isFinite(endsAt)) return null;
        if (status !== 'trial' && status !== 'active' && status !== 'past_due') return null;

        const now = Date.now();
        const daysLeft = dayDiff(now, endsAt);
        const daysOver = -daysLeft;

        // Already lapsed, inside grace: the app still works, but not for long.
        if (daysLeft <= 0) {
            const graceLeft = GRACE_DAYS - daysOver;
            if (graceLeft <= 0) return null; // past grace — the takeover handles it
            return {
                tone: 'urgent' as const,
                text: status === 'trial'
                    ? `Your free trial ended. ${days(graceLeft)} left before your till stops.`
                    : `Your subscription expired. ${days(graceLeft)} left before your till stops.`,
                short: `${status === 'trial' ? 'Trial ended' : 'Expired'}. Till stops in ${days(graceLeft)}.`,
                cta: status === 'trial' ? 'Choose a plan' : 'Renew now',
            };
        }

        // Running out soon.
        if (daysLeft <= WARN_WITHIN_DAYS) {
            return {
                tone: 'warn' as const,
                text: status === 'trial'
                    ? `${days(daysLeft)} left of your free trial.`
                    : `Your subscription renews in ${days(daysLeft)}.`,
                short: status === 'trial' ? `${days(daysLeft)} left of your trial.` : `Renews in ${days(daysLeft)}.`,
                cta: status === 'trial' ? 'Choose a plan' : 'Manage billing',
            };
        }
        return null;
    }, [user?.subscriptionStatus, user?.subscriptionEndsAt]);

    // Never in the way of the billing page itself, or sign-in.
    const path = location.pathname;
    const hidden = dismissed
        || path.startsWith('/subscription')
        || path.startsWith('/login')
        || path.startsWith('/register')
        // A customer's menu, opened on a phone the owner is signed in on.
        || path.startsWith('/order/');

    const showing = !!state && !hidden;
    const strip = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = strip.current;
        if (!showing || !el) return;
        const root = document.documentElement.style;
        const measure = () => root.setProperty('--sp-notice-h', `${el.getBoundingClientRect().height}px`);
        measure();
        const seen = new ResizeObserver(measure);
        seen.observe(el);
        return () => { seen.disconnect(); root.removeProperty('--sp-notice-h'); };
    }, [showing]);

    if (!state || !showing) return null;

    const urgent = state.tone === 'urgent';
    return (
        <div
            ref={strip}
            role="status"
            // Orange stays orange in both themes, so it carries navy ink in both:
            // white on it is too faint to read.
            className={`flex-shrink-0 w-full flex items-center md:justify-center gap-2 sm:gap-3 pl-3 sm:pl-4 py-1.5 text-sm font-semibold ${urgent ? 'pr-3 sm:pr-4 bg-secondary text-sp-navy-dark' : 'pr-1 bg-warning-muted text-brand-text'}`}
        >
            <span className={`material-symbols-rounded flex-shrink-0 ${urgent ? '' : 'text-brand-text-muted'}`} style={{ fontSize: 20 }} aria-hidden="true">
                {urgent ? 'warning' : 'schedule'}
            </span>
            <span className="flex-1 md:flex-none min-w-0 leading-snug">
                <span className="sm:hidden">{state.short}</span>
                <span className="hidden sm:inline">{state.text}</span>
            </span>
            <button
                type="button"
                onClick={() => navigate('/subscription')}
                className={`flex-shrink-0 min-h-[36px] px-3 rounded-lg font-bold whitespace-nowrap active:scale-95 transition ${urgent ? 'bg-sp-navy-dark text-white' : 'bg-primary text-on-primary'}`}
            >
                {state.cta}
            </button>
            {!urgent && (
                <button
                    type="button"
                    onClick={() => setDismissed(true)}
                    aria-label="Dismiss"
                    className="flex-shrink-0 w-10 h-9 inline-flex items-center justify-center rounded-lg text-brand-text-muted hover:text-brand-text"
                >
                    <span className="material-symbols-rounded" style={{ fontSize: 20 }} aria-hidden="true">close</span>
                </button>
            )}
        </div>
    );
};

export default TrialBanner;
