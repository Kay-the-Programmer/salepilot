/**
 * Browser error tracking.
 *
 * The same rule as the server: report enough to find the bug, nothing that
 * identifies anybody. The browser is the riskier half, because a till screen
 * has a real customer's name and phone on it at the moment things break:
 *
 *  - session replay is NOT installed — it would film the POS screen,
 *  - console breadcrumbs are dropped (we log order and customer objects),
 *  - DOM breadcrumbs keep the CSS selector only, never typed input,
 *  - fetch/xhr breadcrumb URLs have their query values stripped,
 *  - request bodies, cookies, headers and query params are off at source,
 *  - and anything email- or phone-shaped is redacted from error text.
 *
 * Off unless `VITE_SENTRY_DSN` is set, so a developer build reports nothing.
 * The DSN may point at Sentry or any Sentry-compatible collector.
 */
import * as Sentry from '@sentry/react';

const DSN = (import.meta as any).env?.VITE_SENTRY_DSN?.trim();

export const errorReportingEnabled = !!DSN;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(?:\+?\d[\d\s-]{8,}\d)/g;

/** Strip anything that identifies a person from free text. */
export const redactPII = (text: string): string =>
    text.replace(EMAIL, '[email]').replace(PHONE, '[phone]');

const scrubUrl = (url: string): string => {
    const cut = url.indexOf('?');
    if (cut === -1) return url;
    const keys = new URLSearchParams(url.slice(cut + 1));
    const masked = [...keys.keys()].map(k => `${k}=[redacted]`).join('&');
    return masked ? `${url.slice(0, cut)}?${masked}` : url.slice(0, cut);
};

/**
 * Identify WHICH shop hit the bug, without identifying who runs it.
 * Call this when auth state settles, and again with `null` on sign-out.
 */
export const setErrorUser = (user: { id?: string; storeId?: string } | null): void => {
    if (!errorReportingEnabled) return;
    if (!user?.id) {
        Sentry.setUser(null);
        Sentry.setTag('store', undefined);
        return;
    }
    Sentry.setUser({ id: String(user.id) });
    if (user.storeId) Sentry.setTag('store', String(user.storeId));
};

/** Report something we caught ourselves. A no-op when reporting is off. */
export const captureError = (error: unknown, context: Record<string, unknown> = {}): void => {
    if (!errorReportingEnabled) return;
    Sentry.withScope(scope => {
        Object.entries(context).forEach(([k, v]) => {
            if (v !== undefined && v !== null) scope.setTag(k, String(v));
        });
        Sentry.captureException(error);
    });
};

export const initErrorReporting = (): void => {
    if (!errorReportingEnabled) return;

    Sentry.init({
        dsn: DSN,
        environment: (import.meta as any).env?.MODE || 'production',
        release: (import.meta as any).env?.VITE_APP_VERSION || undefined,

        // Errors only. No tracing, and deliberately NO replay integration:
        // a recording of the till is a recording of the customer standing at it.
        tracesSampleRate: 0,

        // Off at source — as of v11 these all default to ON.
        dataCollection: {
            userInfo: false,
            cookies: false,
            httpHeaders: false,
            httpBodies: [],
            urlQueryParams: false,
        },

        maxBreadcrumbs: 20,

        beforeBreadcrumb: (crumb) => {
            // We log whole order and customer objects in development paths;
            // a console breadcrumb would carry them into the report.
            if (crumb.category === 'console') return null;

            // Keep the selector a click landed on, drop anything else about it.
            if (crumb.category === 'ui.click' || crumb.category === 'ui.input') {
                return { ...crumb, data: undefined };
            }

            if (crumb.data?.url && typeof crumb.data.url === 'string') {
                crumb.data.url = scrubUrl(crumb.data.url);
            }
            if (crumb.message) crumb.message = redactPII(crumb.message);
            return crumb;
        },

        beforeSend: (event) => {
            try {
                const req = event.request;
                if (req) {
                    delete req.data;
                    delete req.cookies;
                    delete req.headers;
                    if (req.url) req.url = scrubUrl(req.url);
                    if (req.query_string) req.query_string = '[redacted]';
                }
                if (event.user) {
                    event.user = event.user.id ? { id: String(event.user.id) } : {};
                }
                if (event.message) event.message = redactPII(event.message);
                event.exception?.values?.forEach(v => {
                    if (v.value) v.value = redactPII(v.value);
                });
                return event;
            } catch {
                // Never send an unscrubbed event.
                return null;
            }
        },
    });
};

export { Sentry };
