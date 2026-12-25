import { useEffect, useState } from 'react';
import { consentChoice, CONSENT_EVENT, type ConsentChoice } from '../utils/cookieConsent';

/** The saved answer about analytics cookies, re-rendering when it changes. */
export const useCookieConsent = (): ConsentChoice | null => {
    const [choice, setChoice] = useState(consentChoice);
    useEffect(() => {
        const read = () => setChoice(consentChoice());
        window.addEventListener(CONSENT_EVENT, read);
        return () => {
            window.removeEventListener(CONSENT_EVENT, read);
        };
    }, []);
    return choice;
};
