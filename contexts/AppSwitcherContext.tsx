import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { sendAppOpen } from '../components/standalone/usageBeacon';
import { useLocation } from 'react-router-dom';
import AppSwitcherOverlay from '../components/standalone/AppSwitcherOverlay';
import { getCurrentUser } from '../services/authService';

interface AppSwitcherContextValue {
    /**
     * Open the full-screen "SalePilot Apps" switcher overlay from anywhere.
     * Because the overlay is mounted by this provider (a parent of every route,
     * including the standalone app shells that `return` before Dashboard's own
     * layout), app switching works from any app without prop-drilling a handler.
     * This replaced the old `/pos/discover` launcher page.
     */
    openAppSwitcher: () => void;
    /** Log out, as the signed-in app does it (it asks first). Null on a page outside it. */
    logOut: (() => void) | null;
    setLogOut: (fn: (() => void) | null) => void;
}

const AppSwitcherContext = createContext<AppSwitcherContextValue | null>(null);

export const AppSwitcherProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [open, setOpen] = useState(false);
    const location = useLocation();
    // Highlight the app the user is currently in (first path segment, e.g. 'crm').
    const currentRoute = location.pathname.split('/')[1] || undefined;

    // Count app openings for the Super Admin usage report — signed-in only.
    useEffect(() => { if (getCurrentUser()) sendAppOpen(currentRoute); }, [currentRoute]);

    const openAppSwitcher = useCallback(() => setOpen(true), []);
    const close = useCallback(() => setOpen(false), []);

    // The signed-in app owns logging out; the menu only offers the button.
    const [logOut, storeLogOut] = useState<(() => void) | null>(null);
    const setLogOut = useCallback((fn: (() => void) | null) => storeLogOut(() => fn), []);
    const value = useMemo(() => ({ openAppSwitcher, logOut, setLogOut }), [openAppSwitcher, logOut, setLogOut]);

    return (
        <AppSwitcherContext.Provider value={value}>
            {children}
            <AppSwitcherOverlay open={open} onClose={close} user={getCurrentUser()} currentRoute={currentRoute} />
        </AppSwitcherContext.Provider>
    );
};

export const useAppSwitcher = (): AppSwitcherContextValue => {
    const ctx = useContext(AppSwitcherContext);
    if (!ctx) throw new Error('useAppSwitcher must be used within an AppSwitcherProvider');
    return ctx;
};

/** Give the menu's "Log out" the signed-in app's own way of doing it. */
export const useMenuLogOut = (logOut: () => void) => {
    const { setLogOut } = useAppSwitcher();
    const latest = useRef(logOut);
    useEffect(() => { latest.current = logOut; });
    useEffect(() => {
        setLogOut(() => latest.current());
        return () => setLogOut(null);
    }, [setLogOut]);
};
