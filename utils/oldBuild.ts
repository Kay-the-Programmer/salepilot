const KEY = 'sp.oldBuildReload';
const ONCE_PER_MS = 60_000;

/**
 * A page left open across a release can ask for a screen whose file that release
 * replaced. One reload picks up the new version. Once a minute at most, and never
 * offline, where reloading cannot help and would only lose the screen.
 */
export const recoverFromOldBuild = (): void => {
    window.addEventListener('vite:preloadError', (event) => {
        if (!navigator.onLine) return;
        try {
            const last = Number(sessionStorage.getItem(KEY)) || 0;
            if (Date.now() - last < ONCE_PER_MS) return;
            sessionStorage.setItem(KEY, String(Date.now()));
        } catch { return; }
        event.preventDefault();
        window.location.reload();
    });
};
