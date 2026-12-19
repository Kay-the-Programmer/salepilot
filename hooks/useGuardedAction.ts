import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * One action per click.
 *
 * A button that is disabled from React state is usually enough — React handles
 * a click, flushes the state update, and the next click lands on a disabled
 * button. Usually. It is not enough when:
 *
 *  • the busy flag is only raised AFTER an `await` — a confirmation dialog, a
 *    permission check, a lookup — which leaves a window measured in seconds;
 *  • the action has no busy flag at all, which is most of the small modals;
 *  • the click is on something that never re-renders in between, such as a
 *    native popup handler or a print call;
 *  • Enter is held down on a form, which fires submit repeatedly.
 *
 * The ref here is set synchronously, in the same tick as the first click, so
 * the second is dropped no matter where the first one got to. The returned
 * `busy` is ordinary state for the spinner and the `disabled` attribute.
 *
 * ```tsx
 * const [save, saving] = useGuardedAction(async () => {
 *   await api.post('/expenses', draft);
 *   onClose();
 * });
 * return <button onClick={save} disabled={saving}>Save</button>;
 * ```
 *
 * The guard releases when the action settles, so a deliberate second attempt
 * after a failure still works. Errors are re-thrown unchanged: this decides
 * whether the action runs, not what it does.
 */
export function useGuardedAction<A extends any[]>(
    action: (...args: A) => void | Promise<void>,
): [(...args: A) => Promise<void>, boolean] {
    const inFlight = useRef(false);
    const [busy, setBusy] = useState(false);
    const alive = useRef(true);
    // The action is read through a ref so the returned callback is stable and
    // does not have to be in anyone's dependency list.
    const latest = useRef(action);
    latest.current = action;

    // Set on mount as well as cleared on unmount: StrictMode mounts twice, and
    // without this a dev build never saw `busy` go back to false.
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

    const run = useCallback(async (...args: A) => {
        if (inFlight.current) return;
        inFlight.current = true;
        setBusy(true);
        try {
            await latest.current(...args);
        } finally {
            inFlight.current = false;
            // A modal that closed itself inside the action is already gone;
            // setting state on it would warn and change nothing.
            if (alive.current) setBusy(false);
        }
    }, []);

    return [run, busy];
}

export default useGuardedAction;
