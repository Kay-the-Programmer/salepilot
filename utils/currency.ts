import { moneySubTypeFor } from './paymentMethods';
/**
 * Currency formatter for contexts without per-store `StoreSettings` (platform/admin,
 * customer portal, etc.). Replaces the ad-hoc `new Intl.NumberFormat(...)` blocks that
 * were copied into several pages. Null/NaN-safe.
 */
export const formatMoney = (
    amount: number | string | undefined | null,
    options: { currency?: string; locale?: string; minimumFractionDigits?: number; maximumFractionDigits?: number } = {}
): string => {
    const { currency = 'ZMW', locale = 'en-ZM', minimumFractionDigits, maximumFractionDigits } = options;
    const n = typeof amount === 'string' ? parseFloat(amount) : (amount ?? 0);
    const safe = Number.isFinite(n as number) ? (n as number) : 0;
    return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits,
        maximumFractionDigits,
    }).format(safe);
};

/** Symbols the pricing surfaces have always shown. Anything else falls back to
 *  the bare code, so an unknown currency reads "XAF 120" rather than "120". */
const CURRENCY_SYMBOLS: Record<string, string> = { USD: '$', ZMW: 'K', GBP: '£', EUR: '€' };

/** The symbol for a currency code, or '' when there is no known symbol. */
export const currencySymbol = (code = 'ZMW'): string => CURRENCY_SYMBOLS[code] ?? '';

/**
 * Money for the platform/admin surfaces that know a currency CODE but have no
 * `StoreSettings` — plan prices, the add-on catalogue, paywalls.
 *
 * Deliberately NOT `formatMoney` above: Intl with `style: 'currency'` renders
 * ZMW as "ZMW 99.00", while every pricing screen in this app shows "K99". This
 * was copied into four files (PaywallHost, upsell/offer, SubscriptionApp,
 * SuperAdminCatalog), three of which let `toLocaleString` default to three
 * fraction digits; two is the right cap for money, so that is what they all get.
 */
export const formatMoneyByCode = (amount: number, code = 'ZMW'): string => {
    const sym = currencySymbol(code);
    const v = (Number.isFinite(amount) ? amount : 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
    return sym ? `${sym}${v}` : `${code} ${v}`;
};

/**
 * Fallback tender list, used only before settings load or for a store with none
 * configured. Identical to what the server seeds a new store with
 * (s-back settings.controller), so the till can never offer a method the
 * store's own Settings page doesn't know about.
 */
export const DEFAULT_PAYMENT_METHODS: { id: string; name: string }[] = [
    { id: 'cash', name: 'CASH' },
    { id: 'airtel', name: 'AIRTEL' },
    { id: 'mtn', name: 'MTN' },
];

/** The store's tenders, falling back to the seeded defaults. */
export const paymentMethodsOf = (
    settings?: { paymentMethods?: { id: string; name: string }[] } | null,
): { id: string; name: string }[] =>
    settings?.paymentMethods?.length ? settings.paymentMethods : DEFAULT_PAYMENT_METHODS;

/**
 * Does this tender take physical cash (and so need an amount and change)?
 * Decided by the configured method's id first, so a store that renames its cash
 * method still gets the cash box; the name is the fallback for older rows.
 */
export const isCashMethod = (
    name: string | undefined | null,
    settings?: { paymentMethods?: { id: string; name: string }[] } | null,
): boolean => {
    if (!name) return false;
    const method = paymentMethodsOf(settings).find(m => m.name.toLowerCase() === name.toLowerCase());
    const id = (method?.id || '').toLowerCase();
    if (id === 'cash' || id === 'pm_cash') return true;
    return moneySubTypeFor(method?.name || name) === 'cash';
};

/**
 * Is this a mobile-money tender (MTN, Airtel, Lenco…)? These carry a payer
 * number and an operator transaction ID rather than cash given.
 */
export const isMobileMoneyMethod = (name: string | undefined | null): boolean =>
    !!name && moneySubTypeFor(name) === 'mobile_money';

/** Anything carrying a store's currency — `StoreSettings`, a partial of one
 *  loaded mid-flight, or nothing at all. */
export interface CurrencyLike {
    currency?: { symbol?: string; position?: 'before' | 'after' } | null;
}

export interface MoneyStyle {
    /**
     * Prose rounding: no trailing `.00`, and whole units from 1,000 up.
     * "You sold K12,400 today" rather than "K12,400.00". For figures a
     * customer or an accountant reads, leave it off.
     */
    round?: boolean;
}

/**
 * The app's money formatter. Every amount a person reads goes through here.
 *
 * There were four of these. This one, `pdfMoney`, `crmModel.formatMoney` and
 * the assistant's own, and they disagreed in ways that showed: the two newer
 * copies grouped with `toLocaleString(undefined)`, so the same K1,234.56
 * printed as "K1.234,56" in CRM for anyone whose browser is set to German
 * while the till beside it still said "K1,234.56", and they wrote a negative
 * as "K-20" against this one's "-K20". The copies existed for one honest
 * reason, recorded in `pdfMoney`: this function used to demand a non-null
 * `StoreSettings`, and exporters, PDF builders and the CRM all render before
 * settings have loaded. So that is fixed here rather than worked around
 * again — settings are optional, and without them the number is shown
 * unadorned, which is the one safe answer. Inventing a "$" for a Zambian
 * shop is not.
 */
export const formatCurrency = (
    amount: number | string | null | undefined,
    settings?: CurrencyLike | null,
    style: MoneyStyle = {},
): string => {
    const parsed = typeof amount === 'string' ? parseFloat(amount) : Number(amount ?? 0);
    const safe = Number.isFinite(parsed) ? parsed : 0;

    const symbol = settings?.currency?.symbol ?? '';
    const position = settings?.currency?.position ?? 'before';

    const whole = style.round && Math.abs(safe) >= 1000;
    const numberPart = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: style.round ? 0 : 2,
        maximumFractionDigits: whole ? 0 : 2,
        useGrouping: true,
    }).format(Math.abs(safe));

    const combined = position === 'after' ? `${numberPart}${symbol}` : `${symbol}${numberPart}`;
    // Minus in front of the whole thing, never between symbol and digits.
    return safe < 0 ? `-${combined}` : combined;
};
