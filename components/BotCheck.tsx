import React, { useEffect, useRef } from 'react';

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** False until the key is set, and then the form works as it always did. */
export const botCheckOn = !!SITE_KEY;

let loading: Promise<any> | null = null;
const loadTurnstile = (): Promise<any> => {
    loading ??= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = SCRIPT;
        script.onload = () => resolve((window as any).turnstile);
        script.onerror = () => { loading = null; script.remove(); reject(new Error('blocked')); };
        document.head.appendChild(script);
    });
    return loading;
};

/**
 * Cloudflare's "are you a person" check. Most people see a tick appear by
 * itself. Each answer works once, so change `attempt` after every submit to
 * get a new one.
 */
export const BotCheck: React.FC<{ attempt: number; onToken: (token: string | null) => void; onFailed: () => void }> = ({ attempt, onToken, onFailed }) => {
    const box = useRef<HTMLDivElement>(null);
    const latest = useRef({ onToken, onFailed });
    latest.current = { onToken, onFailed };

    useEffect(() => {
        if (!SITE_KEY) return;
        let id: string | undefined;
        let gone = false;
        latest.current.onToken(null);
        loadTurnstile().then(turnstile => {
            if (gone || !box.current) return;
            id = turnstile.render(box.current, {
                sitekey: SITE_KEY,
                callback: (token: string) => latest.current.onToken(token),
                'expired-callback': () => latest.current.onToken(null),
                'error-callback': () => { latest.current.onFailed(); return true; },
            });
        }).catch(() => { if (!gone) latest.current.onFailed(); });
        return () => { gone = true; if (id) (window as any).turnstile?.remove(id); };
    }, [attempt]);

    return SITE_KEY ? <div ref={box} className="min-h-[65px]" /> : null;
};
