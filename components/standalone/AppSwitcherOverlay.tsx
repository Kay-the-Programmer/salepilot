import React, { useEffect, useMemo, useState } from 'react';
import AppTile from '../ui/AppTile';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { User } from '../../types';
import { AppDef } from './standaloneApps';
import { useLauncherApps } from './useLauncherApps';
import { recordAppUse, getSuggestedRoutes } from './appUsage';
import { useTheme, THEME_PREFERENCE_ICON, THEME_PREFERENCE_LABEL } from '../../contexts/ThemeContext';
import { useAppSwitcher } from '../../contexts/AppSwitcherContext';
import salepilotlogo from '../../assets/salepilot.png';


/** A home place: one row, with the parts that live inside it as links below. */
const HomeRows: React.FC<{
    apps: AppDef[];
    inside: Map<string, AppDef[]>;
    currentRoute?: string;
    onPick: (route: string) => void;
}> = ({ apps, inside, currentRoute, onPick }) => (
    <div className="rounded-2xl border border-brand-border bg-surface overflow-hidden divide-y divide-brand-border">
        {apps.map(a => {
            const active = currentRoute === a.route;
            const kids = inside.get(a.route) || [];
            return (
                <div key={a.route} className={active ? 'bg-primary/5' : ''}>
                    <button
                        type="button"
                        onClick={() => onPick(a.route)}
                        aria-current={active ? 'page' : undefined}
                        className="w-full flex items-center gap-3 px-3.5 py-3.5 text-left transition hover:bg-surface-variant"
                    >
                        <AppTile icon={a.iconName} size={48} />
                        <span className="flex-1 min-w-0">
                            <span className="block text-base font-bold text-brand-text truncate">{a.name}</span>
                            <span className="block text-xs text-brand-text-muted truncate">{a.desc}</span>
                        </span>
                        <span className={`material-symbols-rounded flex-shrink-0 ${active ? 'text-primary' : 'text-brand-text-muted'}`} style={{ fontSize: 20 }} aria-hidden="true">chevron_right</span>
                    </button>
                    {kids.length > 0 && (
                        <div className="flex flex-wrap gap-2 px-3.5 pb-3 pl-[4.5rem] -mt-1">
                            {kids.map(k => (
                                <button
                                    key={k.route}
                                    type="button"
                                    onClick={() => onPick(k.route)}
                                    aria-current={currentRoute === k.route ? 'page' : undefined}
                                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold transition ${currentRoute === k.route ? 'border-primary text-primary bg-primary/5' : 'border-brand-border text-brand-text hover:border-primary/40 hover:bg-surface-variant'}`}
                                >
                                    <span className="material-symbols-rounded" style={{ fontSize: 16 }} aria-hidden="true">{k.iconName}</span>
                                    {k.shortName || k.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            );
        })}
    </div>
);

/** A card of app rows. One per group when browsing, one for the hits when searching. */
const AppRows: React.FC<{
    apps: AppDef[];
    currentRoute?: string;
    onPick: (route: string) => void;
}> = ({ apps, currentRoute, onPick }) => (
    <div className="rounded-2xl border border-brand-border bg-surface overflow-hidden divide-y divide-brand-border">
        {apps.map(a => {
            const active = currentRoute === a.route;
            return (
                <button
                    key={a.route}
                    type="button"
                    onClick={() => onPick(a.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 text-left transition ${active ? 'bg-primary/5' : 'hover:bg-surface-variant'}`}
                >
                    <AppTile icon={a.iconName} size={40} />
                    <span className="flex-1 min-w-0">
                        <span className="block text-sm font-bold text-brand-text truncate">{a.name}</span>
                        <span className="block text-xs text-brand-text-muted truncate">{a.desc}</span>
                    </span>
                    <span className={`material-symbols-rounded flex-shrink-0 ${active ? 'text-primary' : 'text-brand-text-muted'}`} style={{ fontSize: 20 }} aria-hidden="true">chevron_right</span>
                </button>
            );
        })}
    </div>
);

/**
 * Google-style search field: a full pill, flat at rest with a hairline border,
 * lifting into a soft shadow on hover and focus (the border fades out as the
 * shadow comes in, exactly like google.com). Search icon on the left, a round
 * clear button on the right that only appears once there is something to clear.
 * All colours come from the existing theme tokens.
 */
const SearchBar: React.FC<{
    value: string;
    onChange: (v: string) => void;
    onSubmitSingle: () => void;
}> = ({ value, onChange, onSubmitSingle }) => (
    <div
        className="group flex items-center h-12 sm:h-14 pl-4 pr-2 gap-3 rounded-full border border-brand-border bg-surface
                   transition-colors duration-200
                   hover:border-primary/40
                   focus-within:border-primary focus-within:hover:border-primary"
    >
        <span
            className="material-symbols-rounded flex-shrink-0 text-brand-text-muted group-focus-within:text-primary transition-colors"
            style={{ fontSize: 22 }}
            aria-hidden="true"
        >
            search
        </span>
        <input
            autoFocus
            type="text"
            value={value}
            onChange={e => onChange(e.target.value)}
            onKeyDown={e => {
                // Enter on a single remaining match opens it, so a
                // filter that has already narrowed to one app does
                // not still need a deliberate click.
                if (e.key === 'Enter') onSubmitSingle();
            }}
            placeholder="Search apps"
            aria-label="Filter apps"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            className="flex-1 min-w-0 h-full bg-transparent text-base text-brand-text placeholder:text-brand-text-muted border-0 outline-none ring-0 shadow-none focus:border-0 focus:outline-none focus:ring-0 focus:shadow-none focus-visible:outline-none focus-visible:ring-0" />
        {value && (
            <button
                type="button"
                onClick={() => onChange('')}
                aria-label="Clear search"
                className="flex-shrink-0 inline-flex items-center justify-center w-10 h-10 rounded-full text-brand-text-muted hover:bg-surface-variant hover:text-brand-text active:scale-90 transition"
            >
                <span className="material-symbols-rounded" style={{ fontSize: 22 }} aria-hidden="true">close</span>
            </button>
        )}
    </div>
);

interface AppSwitcherOverlayProps {
    open: boolean;
    onClose: () => void;
    user: User | null;
    /** Route of the app currently open, to highlight it in the list (e.g. 'crm'). */
    currentRoute?: string;
}

/**
 * Controlled full-screen "all SalePilot apps" overlay (portalled to <body>).
 * Apple-style: a "Suggested" row of the user's most-used apps on top, then the
 * full A–Z app list in a grouped card. Tapping one navigates to `/<route>`.
 */
export const AppSwitcherOverlay: React.FC<AppSwitcherOverlayProps> = ({ open, onClose, user, currentRoute }) => {
    const navigate = useNavigate();
    const { preference, cycleTheme } = useTheme();
    const { logOut } = useAppSwitcher();
    const [filter, setFilter] = useState('');

    useEffect(() => {
        if (!open) return;
        setFilter('');
        // Opening the switcher from an app counts as using that app.
        recordAppUse(currentRoute);
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
    }, [open, onClose, currentRoute]);

    const { all: apps, home, inside, owner, lockedCount, showAllNow } = useLauncherApps(user, open);
    const browsable = useMemo(() => [...home, ...owner, ...[...inside.values()].flat()], [home, owner, inside]);

    const suggested = useMemo(() => {
        const byRoute = new Map(browsable.map(a => [a.route, a]));
        return getSuggestedRoutes(browsable.map(a => a.route), 4)
            .map(r => byRoute.get(r))
            .filter((a): a is AppDef => !!a);
    }, [browsable]);
    const allSorted = useMemo(() => [...apps].sort((a, b) => a.name.localeCompare(b.name)), [apps]);

    // Typing searches every app, locked or tucked inside another, on its name
    // and what it is for — so "expense" finds Expenses without knowing where
    // it lives.
    const q = filter.trim().toLowerCase();
    const visible = useMemo(
        () => (q ? allSorted.filter(a => a.name.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q) || (a.shortName || '').toLowerCase().includes(q)) : allSorted),
        [allSorted, q],
    );

    if (!open) return null;

    const go = (route: string) => { recordAppUse(route); onClose(); navigate(`/${route}`); };

    return createPortal(
        <div className="fixed inset-0 z-[300] bg-background flex flex-col animate-fade-in" role="dialog" aria-modal="true" aria-label="SalePilot apps">
            <header className="relative flex-shrink-0 flex items-center justify-between px-5 h-16 bg-surface border-b border-brand-border">
                <div className="flex items-center gap-2.5 min-w-0 z-10">
                    <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                        <span className="material-symbols-rounded" style={{ fontSize: 22 }} aria-hidden="true">apps</span>
                    </span>
                </div>
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                    <img src={salepilotlogo} alt="SalePilot" className="h-7 sm:h-8 w-auto object-contain" />
                </div>
                <button type="button" onClick={onClose} aria-label="Close menu" className="inline-flex items-center justify-center w-10 h-10 rounded-full text-brand-text-muted hover:bg-surface-variant active:scale-90 transition z-10">
                    <span className="material-symbols-rounded" aria-hidden="true">close</span>
                </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                <div className="max-w-2xl mx-auto space-y-6">
                    {/* Contextual cross-sell slot (revives the discover_card surface). */}

                    <SearchBar
                        value={filter}
                        onChange={setFilter}
                        onSubmitSingle={() => { if (visible.length === 1) go(visible[0].route); }}
                    />

                    {/* Suggested — recency-weighted most-used apps. Hidden while
                        filtering, where the filtered list is the answer. */}
                    {!q && suggested.length > 0 && (
                        <section>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {suggested.map(a => (
                                    <button
                                        key={a.route}
                                        type="button"
                                        onClick={() => go(a.route)}
                                        aria-current={currentRoute === a.route ? 'page' : undefined}
                                        className={`flex flex-col items-center gap-2 p-4 rounded-2xl border text-center transition active:scale-95 ${currentRoute === a.route ? 'border-primary bg-primary/5' : 'border-brand-border bg-surface hover:border-primary/40 hover:bg-surface-variant'}`}
                                    >
                                        <AppTile icon={a.iconName} size={52} />
                                        <span className="text-xs font-bold text-brand-text truncate w-full">{a.name}</span>
                                    </button>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* All apps — one card per job, so you can find something by
                        knowing what you want to do rather than what we named it. */}
                    {visible.length === 0 ? (
                        <section>
                            <p className="rounded-2xl border border-brand-border bg-surface px-4 py-8 text-center text-sm text-brand-text-muted">
                                Nothing matches “{filter}”.
                            </p>
                        </section>
                    ) : q ? (
                        <section>
                            <h3 className="px-1 mb-2 text-xs font-bold uppercase tracking-wider text-brand-text-muted">
                                {visible.length} match{visible.length === 1 ? '' : 'es'}
                            </h3>
                            <AppRows apps={visible} currentRoute={currentRoute} onPick={go} />
                        </section>
                    ) : (
                        <>
                            {home.length > 0 && (
                                <section>
                                    <HomeRows apps={home} inside={inside} currentRoute={currentRoute} onPick={go} />
                                </section>
                            )}
                            {owner.length > 0 && (
                                <details className="group" open={owner.some(a => a.route === currentRoute)}>
                                    <summary className="list-none cursor-pointer flex items-center gap-2 px-1 py-2 text-sm font-bold text-brand-text-muted hover:text-brand-text">
                                        <span className="material-symbols-rounded transition group-open:rotate-90" style={{ fontSize: 20 }} aria-hidden="true">chevron_right</span>
                                        Owner — settings, staff, billing and help
                                    </summary>
                                    <div className="mt-2">
                                        <AppRows apps={owner} currentRoute={currentRoute} onPick={go} />
                                    </div>
                                </details>
                            )}
                            {lockedCount > 0 && (
                                <p className="px-1 text-xs text-brand-text-muted">
                                    More apps appear as your shop grows.{' '}
                                    <button
                                        type="button"
                                        className="font-semibold text-primary hover:underline"
                                        onClick={showAllNow}
                                    >
                                        Show them now
                                    </button>
                                </p>
                            )}
                            {/* Used now and then, so they live here and not in every top bar. */}
                            <section className="grid grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={cycleTheme}
                                    title="Switch theme — auto, light or dark"
                                    className="flex items-center justify-center gap-2 h-12 px-3 rounded-2xl border border-brand-border bg-surface text-sm font-semibold text-brand-text hover:bg-surface-variant transition"
                                >
                                    <span className="material-symbols-rounded" style={{ fontSize: 20 }} aria-hidden="true">{THEME_PREFERENCE_ICON[preference]}</span>
                                    {THEME_PREFERENCE_LABEL[preference]}
                                </button>
                                {logOut && (
                                    <button
                                        type="button"
                                        onClick={() => { onClose(); logOut(); }}
                                        className="flex items-center justify-center gap-2 h-12 px-3 rounded-2xl border border-brand-border bg-surface text-sm font-semibold text-danger hover:bg-danger-muted transition"
                                    >
                                        <span className="material-symbols-rounded" style={{ fontSize: 20 }} aria-hidden="true">logout</span>
                                        Log out
                                    </button>
                                )}
                            </section>
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default AppSwitcherOverlay;