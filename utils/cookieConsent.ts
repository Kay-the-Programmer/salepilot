/**
 * Whether this person agreed to analytics cookies.
 *
 * Only Google Analytics needs asking about. The sign-in and security cookies,
 * and what the till keeps on the device to work offline, are what the app runs
 * on. No answer yet means no: nothing is measured until somebody says yes.
 */
const KEY = 'salePilot.analyticsConsent';

export const CONSENT_EVENT = 'salepilot:cookieconsent';

export type ConsentChoice = 'yes' | 'no';

export const consentChoice = (): ConsentChoice | null => {
    try {
        const v = localStorage.getItem(KEY);
        return v === 'yes' || v === 'no' ? v : null;
    } catch {
        return null;
    }
};

export const hasAnalyticsConsent = (): boolean => consentChoice() === 'yes';

/** Google Analytics' own cookies, on this host and on the parent domain it sets them for. */
const removeAnalyticsCookies = (): void => {
    const parts = window.location.hostname.split('.');
    const domains = ['', ...parts.slice(0, -1).map((_, i) => `; domain=.${parts.slice(i).join('.')}`)];
    for (const pair of document.cookie.split(';')) {
        const name = pair.split('=')[0].trim();
        if (!/^_(ga|gid|gat)/.test(name)) continue;
        for (const domain of domains) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
};

export const setConsent = (choice: ConsentChoice): void => {
    const withdrawn = choice === 'no' && hasAnalyticsConsent();
    try { localStorage.setItem(KEY, choice); } catch { /* storage off: asked again next time */ }
    window.dispatchEvent(new Event(CONSENT_EVENT));
    if (withdrawn) {
        removeAnalyticsCookies();
        // The Google script cannot be unloaded, and would set them again.
        window.location.reload();
    }
};
