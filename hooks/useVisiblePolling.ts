import { useEffect } from 'react';

/**
 * Run `load` now and every `ms` while the tab is visible. A hidden tab stops
 * fetching (a shop leaves the inbox open all day); coming back refreshes at
 * once instead of waiting out the interval.
 */
export const useVisiblePolling = (load: () => void, ms: number, enabled = true): void => {
    useEffect(() => {
        if (!enabled) return;
        let timer: ReturnType<typeof setInterval> | null = null;
        const start = () => { if (!timer) timer = setInterval(load, ms); };
        const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
        const onVis = () => { if (document.hidden) stop(); else { load(); start(); } };
        load();
        if (!document.hidden) start();
        document.addEventListener('visibilitychange', onVis);
        return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
    }, [load, ms, enabled]);
};
