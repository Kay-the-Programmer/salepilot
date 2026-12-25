import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCookieConsent } from '../hooks/useCookieConsent';
import { setConsent } from '../utils/cookieConsent';

/**
 * Asks once whether analytics cookies are allowed. Refusing is as easy as
 * agreeing, and the answer can be changed on the privacy page.
 *
 * Never on the till, where it would sit over the Pay button in front of a
 * customer, nor on a customer's own menu. Unanswered means no, so nothing is
 * measured there in the meantime.
 */
const NOT_HERE = ['pos', 'order'];

const CookieConsent: React.FC = () => {
    const choice = useCookieConsent();
    const page = useLocation().pathname.split('/')[1];
    if (choice || NOT_HERE.includes(page)) return null;

    const button = 'flex-1 min-h-[44px] px-4 rounded-xl text-sm font-semibold border border-primary text-primary bg-surface hover:bg-surface-variant active:scale-[0.98] transition';
    return (
        <section
            aria-label="Cookies"
            className="fixed z-40 left-3 right-3 sm:left-auto sm:right-4 sm:w-[24rem] bottom-[calc(var(--sp-tabbar-h,0px)+0.75rem+env(safe-area-inset-bottom))] sm:bottom-4 rounded-2xl bg-surface border border-brand-border shadow-xl p-4"
        >
            <h2 className="text-sm font-bold text-brand-text">Cookies</h2>
            <p className="mt-1 text-sm text-brand-text-muted">
                We use cookies to keep you signed in. If you agree, we also use Google Analytics cookies to see how SalePilot is used.{' '}
                <Link to="/privacy#cookies" className="underline text-brand-text">Read more</Link>
            </p>
            <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setConsent('no')} className={button}>Only necessary</button>
                <button type="button" onClick={() => setConsent('yes')} className={button}>Allow analytics</button>
            </div>
        </section>
    );
};

export default CookieConsent;
