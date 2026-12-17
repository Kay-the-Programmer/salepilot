import { useEffect, useMemo, useState } from 'react';
import { User, StoreSettings } from '../../types';
import { api } from '../../services/api';
import { getLaunchableApps, AppDef, LauncherProgress, isUnlocked } from './standaloneApps';

/** Per-device "show every app now" override for the progressive unlock. */
const SHOW_ALL_KEY = 'sp.launcher.showAll';
const readShowAll = () => { try { return localStorage.getItem(SHOW_ALL_KEY) === '1'; } catch { return false; } };

/*
 * One fetch shared by the sidebar, the bottom tabs and the launcher overlay.
 * Every app frame mounts the navigation, so without this each screen change
 * would ask the server again. A minute is fresh enough for "has the shop
 * saved its first customer yet".
 */
type Facts = { settings: Partial<StoreSettings> | null; progress: LauncherProgress | null };
let cache: { at: number; facts: Facts } | null = null;
let inflight: Promise<Facts> | null = null;
const listeners = new Set<(f: Facts) => void>();
const FRESH_MS = 60_000;

const loadFacts = (): Promise<Facts> => {
    if (cache && Date.now() - cache.at < FRESH_MS) return Promise.resolve(cache.facts);
    if (inflight) return inflight;
    inflight = Promise.all([
        api.get<StoreSettings>('/settings', { useCache: true }).catch(() => null),
        api.get<LauncherProgress>('/onboarding/launcher').catch(() => null),
    ]).then(([settings, progress]) => {
        const facts = { settings, progress };
        cache = { at: Date.now(), facts };
        listeners.forEach(l => l(facts));
        return facts;
    }).finally(() => { inflight = null; });
    return inflight;
};

export type LauncherApps = {
    /** Every app this user may open, locked or not — what search looks through. */
    all: AppDef[];
    /** The everyday places, in registry order. */
    home: AppDef[];
    /** Parts that live inside a home place, keyed by the parent's route. */
    inside: Map<string, AppDef[]>;
    /** Setup and account. */
    owner: AppDef[];
    /** How many apps are still waiting for their unlock moment. */
    lockedCount: number;
    showAllNow: () => void;
};

/**
 * The launcher's apps, sorted into places. `refreshKey` re-checks the facts
 * (pass the overlay's `open` so opening it picks up a just-saved customer).
 */
export const useLauncherApps = (user: User | null | undefined, refreshKey?: unknown): LauncherApps => {
    const [facts, setFacts] = useState<Facts>(cache?.facts ?? { settings: null, progress: null });
    const [showAll, setShowAll] = useState(readShowAll);

    useEffect(() => {
        if (!user) return;
        let live = true;
        const on = (f: Facts) => { if (live) setFacts(f); };
        listeners.add(on);
        loadFacts().then(on);
        return () => { live = false; listeners.delete(on); };
    }, [user, refreshKey]);

    return useMemo(() => {
        const all = getLaunchableApps(user, facts.settings);
        const browsable = all.filter(a => showAll || isUnlocked(a, facts.progress));
        // An inside app whose parent this user cannot open is shown as a place
        // of its own, so no role loses an app it could open before.
        const homeRoutes = new Set(browsable.filter(a => a.place === 'home').map(a => a.route));
        const inside = new Map<string, AppDef[]>();
        const home: AppDef[] = [];
        const owner: AppDef[] = [];
        for (const a of browsable) {
            if (a.place === 'inside' && a.parent && homeRoutes.has(a.parent)) {
                inside.set(a.parent, [...(inside.get(a.parent) || []), a]);
            } else if (a.place === 'owner') owner.push(a);
            else home.push(a);
        }
        return {
            all, home, inside, owner,
            lockedCount: all.length - browsable.length,
            showAllNow: () => { try { localStorage.setItem(SHOW_ALL_KEY, '1'); } catch { /* private mode */ } setShowAll(true); },
        };
    }, [user, facts, showAll]);
};

/** The home place a route belongs to: itself, or the parent of an inside app. */
export const placeOf = (route: string | undefined, apps: AppDef[]): string | undefined => {
    if (!route) return undefined;
    const app = apps.find(a => a.route === route);
    return app?.place === 'inside' && app.parent ? app.parent : route;
};
