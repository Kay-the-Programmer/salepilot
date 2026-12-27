import React, { useContext, useEffect, useState } from 'react';
import { useScrollEdges, scrollChildIntoView } from './SubNav';
import './global-nav.css';
import './nav-rail.css';
import { useNavigate } from 'react-router-dom';
import { User } from '../../types';
import AppTile from '../ui/AppTile';
import SidebarBrand from './SidebarBrand';
import { RailOpenContext } from './NavRail';
import { AppDef } from './standaloneApps';
import { useLauncherApps, placeOf } from './useLauncherApps';
import { useAppSwitcher } from '../../contexts/AppSwitcherContext';
import { recordAppUse } from './appUsage';
import useSyncStatus from '../../hooks/useSyncStatus';

/*
 * The navigation people already know from Shopify, Square, their bank and
 * WhatsApp: the same few places in the same spot on every screen — a sidebar
 * on a computer, a tab bar along the bottom of a phone — and the screen's own
 * sections as tabs across the top of the page.
 *
 * Before this, every app drew its own sidebar of its own sections, so the
 * sidebar changed under you each time you moved, and going from Stock to the
 * Till meant opening a full-screen menu. Now the places never move; only the
 * tabs at the top belong to the screen you are on.
 */

/** Order of the places, in the sidebar and the tab bar: the till first, then stock, then the day's figures. */
const PLACE_ORDER = ['pos', 'inv', 'dash', 'menu', 'lodge', 'crm', 'books', 'superadmin'];
const byPlaceOrder = (a: AppDef, b: AppDef) => {
    const ia = PLACE_ORDER.indexOf(a.route), ib = PLACE_ORDER.indexOf(b.route);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
};

const Sym: React.FC<{ name: string; size?: number; className?: string }> = ({ name, size = 22, className }) => (
    <span className={`material-symbols-rounded ${className ?? ''}`} style={{ fontSize: size }} aria-hidden="true">{name}</span>
);

const usePlaces = (user: User | null | undefined, route: string) => {
    const launcher = useLauncherApps(user);
    const home = [...launcher.home].sort(byPlaceOrder);
    const current = placeOf(route, launcher.all);
    return { ...launcher, home, current };
};

const useGo = () => {
    const navigate = useNavigate();
    return (r: string) => { recordAppUse(r); navigate(`/${r}`); };
};

const RAIL_ITEM = 'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-semibold transition';
const RAIL_IDLE = 'text-brand-text-muted hover:bg-surface-variant hover:text-brand-text';
const RAIL_ON = 'bg-primary/10 text-primary';

/** A smaller entry under a place: its icon lines up below the place's own. */
const RailSubItem: React.FC<{ app: AppDef; label: string; on: boolean; onClick: () => void }> = ({ app, label, on, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        aria-current={on ? 'page' : undefined}
        className={`w-full flex flex-shrink-0 items-center gap-3 px-3 h-8 rounded-lg text-left text-sm transition ${on ? 'text-primary font-semibold' : 'text-brand-text-muted hover:text-brand-text'}`}
    >
        <Sym name={app.iconName} size={18} className="sp-rail__icon" />
        <span className="sp-rail__label">{label}</span>
    </button>
);

/**
 * Desktop sidebar: the places, the parts of the place you are in just under
 * it, and Owner (settings, staff, billing, help) folded at the foot.
 * Render it inside a NavRail, which collapses it to icons, or a drawer.
 */
export const PlaceRail: React.FC<{
    user: User | null | undefined;
    /** Route of the screen on show, e.g. 'inv' or 'procure'. */
    route: string;
    onLogout: () => void;
    /** Extra controls for the foot, e.g. the theme button. */
    foot?: React.ReactNode;
}> = ({ user, route, onLogout, foot }) => {
    const { home, inside, owner, current, lockedCount, showAllNow } = usePlaces(user, route);
    const go = useGo();
    const { openAppSwitcher } = useAppSwitcher();
    const railOpen = useContext(RailOpenContext);
    const { failed } = useSyncStatus();
    const navigate = useNavigate();
    const [ownerOpen, setOwnerOpen] = useState(() => railOpen && owner.some(a => a.route === route));
    // Folds away with the menu: as bare icons the list would crowd out the places.
    useEffect(() => { if (!railOpen) setOwnerOpen(false); }, [railOpen]);

    return (
        <div className="flex flex-col h-full min-h-0">
            <SidebarBrand label="SalePilot" />

            <button
                type="button"
                onClick={openAppSwitcher}
                className="mt-3 mb-2 w-full flex flex-shrink-0 items-center gap-2 h-10 px-[11px] rounded-full border border-brand-border bg-surface text-sm text-brand-text-muted hover:border-primary/40 transition"
            >
                <Sym name="search" size={20} className="sp-rail__icon" /> <span className="sp-rail__label">Search</span>
            </button>

            <nav aria-label="Places" className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-0.5 py-1">
                {home.map(p => {
                    const here = current === p.route;
                    const kids = inside.get(p.route) || [];
                    return (
                        <div key={p.route}>
                            <button
                                type="button"
                                onClick={() => go(p.route)}
                                aria-current={route === p.route ? 'page' : undefined}
                                className={`${RAIL_ITEM} ${here ? RAIL_ON : RAIL_IDLE}`}
                            >
                                <AppTile icon={p.iconName} size={30} />
                                <span className="sp-rail__label">{p.name}</span>
                            </button>
                            {here && kids.length > 0 && (
                                <div className="mt-0.5 mb-1 flex flex-col">
                                    {kids.map(k => (
                                        <RailSubItem key={k.route} app={k} label={k.shortName || k.name} on={route === k.route} onClick={() => go(k.route)} />
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
                {lockedCount > 0 && (
                    <button type="button" onClick={showAllNow} className="sp-rail__openonly mt-2 px-3 text-left text-xs text-brand-text-muted hover:text-primary">
                        More appear as your shop grows · <span className="font-semibold text-primary">Show all</span>
                    </button>
                )}
            </nav>

            <div className="flex flex-col gap-0.5 pt-3 border-t border-brand-border">
                {failed > 0 && (
                    <button
                        type="button"
                        onClick={() => navigate('/account/unsent')}
                        aria-label={`${failed} change${failed === 1 ? '' : 's'} not saved`}
                        title={`${failed} change${failed === 1 ? '' : 's'} not saved`}
                        className={`${RAIL_ITEM} text-red-600 dark:text-red-400 hover:bg-red-500/10`}
                    >
                        <Sym name="warning" className="sp-rail__icon" /> <span className="sp-rail__label">{failed} not saved</span>
                    </button>
                )}
                {owner.length > 0 && (
                    <>
                        <button
                            type="button"
                            onClick={() => setOwnerOpen(o => !o)}
                            aria-expanded={ownerOpen}
                            className={`${RAIL_ITEM} ${owner.some(a => a.route === route) ? RAIL_ON : RAIL_IDLE}`}
                        >
                            <AppTile icon="settings" size={30} />
                            <span className="sp-rail__label">Owner</span>
                            <Sym name={ownerOpen ? 'expand_less' : 'expand_more'} size={20} className="sp-rail__openonly" />
                        </button>
                        {ownerOpen && (
                            <div className="sp-rail__sub mb-1 flex flex-col max-h-64 overflow-y-auto overflow-x-hidden">
                                {owner.map(o => (
                                    <RailSubItem key={o.route} app={o} label={o.name} on={route === o.route} onClick={() => go(o.route)} />
                                ))}
                            </div>
                        )}
                    </>
                )}
                {foot}
                <button type="button" onClick={onLogout} className={`${RAIL_ITEM} ${RAIL_IDLE} hover:!bg-red-500/10 hover:!text-red-600`}>
                    <Sym name="logout" className="sp-rail__icon" /> <span className="sp-rail__label">Log out</span>
                </button>
                {user && (
                    <div className="flex items-center gap-2.5 mt-1 px-2 pt-3 border-t border-brand-border min-w-0">
                        <span className="w-9 h-9 flex-shrink-0 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center">
                            {(user.name || '?').trim().charAt(0).toUpperCase()}
                        </span>
                        <span className="sp-rail__label">
                            <span className="block text-sm font-bold text-brand-text truncate">{user.name}</span>
                            <span className="block text-xs text-brand-text-muted capitalize">{user.role}</span>
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
};


/*
 * Room on small phones. The bars are only on screen when you need them, the
 * way Chrome, Instagram and most banking apps behave:
 *  - scroll down to read and the top bar and tab bar slide away;
 *  - scroll up, even a little, or reach the top, and they come back;
 *  - while you type, the tab bar hides so the keyboard does not squeeze the
 *    form between two bars;
 *  - changing screen always brings them back.
 * The state lives on <html> as data attributes, so plain CSS (global-nav.css)
 * moves every bar, the section tabs and the floating add button together.
 */
const TOGGLE_AFTER_PX = 14;   // ignore jitter: a deliberate scroll, not a wobble
const ALWAYS_SHOW_TOP_PX = 56; // near the top, the bars are always there

const setChrome = (hidden: boolean) => {
    const el = document.documentElement;
    if (hidden) el.dataset.chrome = 'hidden'; else delete el.dataset.chrome;
};

/** html[data-scrolled]: the page is away from the top, so bars go compact. */
const setScrolled = (on: boolean) => {
    const el = document.documentElement;
    if (on) el.dataset.scrolled = ''; else delete el.dataset.scrolled;
};

const isTyping = (t: EventTarget | null) => {
    const el = t as HTMLElement | null;
    if (!el) return false;
    if (el.isContentEditable) return true;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
    if (el.tagName !== 'INPUT') return false;
    const type = (el as HTMLInputElement).type;
    return !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes(type);
};

export const useRoomyChrome = (route: string) => {
    // A new screen starts with the bars showing.
    useEffect(() => { setChrome(false); setScrolled(false); }, [route]);

    useEffect(() => {
        const phone = window.matchMedia('(max-width: 767px)');
        // The page may scroll the window or a full-height wrapper inside it
        // (the app frame does the latter), so listen to every scroll and
        // follow whichever big area moved. Small inner lists, sheets and the
        // sideways section tabs are not "the page" and are ignored.
        const lastTop = new WeakMap<object, number>();
        let travelled = 0;
        let pending: EventTarget | null = null;

        const topOf = (t: EventTarget): number | null => {
            if (t === document || t === window) return window.scrollY;
            const el = t as HTMLElement;
            if (!el || typeof el.scrollTop !== 'number') return null;
            if (el.clientHeight < window.innerHeight * 0.6) return null;
            return el.scrollTop;
        };

        const onScroll = (e: Event) => {
            if (pending) return;
            pending = e.target;
            requestAnimationFrame(() => {
                const t = pending!;
                pending = null;
                const y = topOf(t);
                // Any width: once the page has moved, every bar condenses.
                if (y !== null) setScrolled(y > ALWAYS_SHOW_TOP_PX);
                if (!phone.matches) { setChrome(false); return; }
                if (y === null) return;
                const dy = y - (lastTop.get(t) ?? y);
                lastTop.set(t, y);
                if (dy === 0) return;
                if (y < ALWAYS_SHOW_TOP_PX) { travelled = 0; setChrome(false); return; }
                // Keep counting in one direction; a change of direction starts again.
                travelled = (Math.sign(dy) === Math.sign(travelled)) ? travelled + dy : dy;
                if (travelled > TOGGLE_AFTER_PX) setChrome(true);
                else if (travelled < -TOGGLE_AFTER_PX) setChrome(false);
            });
        };

        const el = document.documentElement;
        const onFocusIn = (e: FocusEvent) => { if (isTyping(e.target)) el.dataset.typing = '1'; };
        const onFocusOut = () => {
            // Focus moving from one field to the next should not flash the bar.
            setTimeout(() => { if (!isTyping(document.activeElement)) delete el.dataset.typing; }, 120);
        };

        document.addEventListener('scroll', onScroll, { passive: true, capture: true });
        document.addEventListener('focusin', onFocusIn);
        document.addEventListener('focusout', onFocusOut);
        return () => {
            document.removeEventListener('scroll', onScroll, { capture: true });
            document.removeEventListener('focusin', onFocusIn);
            document.removeEventListener('focusout', onFocusOut);
            setChrome(false);
            setScrolled(false);
            delete el.dataset.typing;
        };
    }, []);
};

/**
 * Phone tab bar: up to four places and More, which opens the full list
 * (everything else, Owner and search). Hidden from 768px up, where the
 * sidebar takes over. Frames that show it must leave room at the bottom:
 * see BOTTOM_TABS_SPACE.
 */
export const BottomTabs: React.FC<{ user: User | null | undefined; route: string }> = ({ user, route }) => {
    const { home, current } = usePlaces(user, route);
    const go = useGo();
    const { openAppSwitcher } = useAppSwitcher();
    useRoomyChrome(route);
    const tabs = home.slice(0, 4);
    const onMore = !tabs.some(t => t.route === current);

    const Tab: React.FC<{ icon: string; label: string; on: boolean; onClick: () => void }> = ({ icon, label, on, onClick }) => (
        <button
            type="button"
            onClick={onClick}
            aria-current={on ? 'page' : undefined}
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition active:scale-95 ${on ? 'text-primary' : 'text-brand-text-muted'}`}
        >
            <span className={`sp-bottomtabs__pill flex items-center justify-center w-14 h-7 rounded-full transition ${on ? 'bg-primary/10' : ''}`}>
                <Sym name={icon} size={22} />
            </span>
            <span className="sp-bottomtabs__label truncate max-w-full px-1">{label}</span>
        </button>
    );

    return (
        <nav
            aria-label="Places"
            className="sp-bottomtabs md:hidden fixed bottom-0 inset-x-0 z-40 flex bg-surface border-t border-brand-border"
        >
            {tabs.map(t => (
                <Tab key={t.route} icon={t.iconName} label={t.name} on={current === t.route} onClick={() => go(t.route)} />
            ))}
            <Tab icon="menu" label="More" on={onMore} onClick={openAppSwitcher} />
        </nav>
    );
};

export type SectionTab = { key: string; icon?: string; label: string; active?: boolean; onClick: () => void; phoneOnly?: boolean };

/**
 * The screen's own sections as a row of tabs across the top (Overview, Sales,
 * Products…). Scrolls sideways on a phone rather than wrapping. Renders
 * nothing when there is only one section and nothing else to offer.
 */
export const SectionTabs: React.FC<{ tabs: SectionTab[]; label: string }> = ({ tabs, label }) => {
    const nav = React.useRef<HTMLElement>(null);
    const edges = useScrollEdges(nav);
    const activeKey = tabs.find(t => t.active)?.key;
    const first = React.useRef(true);
    // Keep the current section visible on a phone, where the row scrolls.
    React.useEffect(() => {
        const el = nav.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? null;
        scrollChildIntoView(nav.current, el, !first.current);
        first.current = false;
    }, [activeKey]);
    if (tabs.length < 2) return null;
    return (
        <div className={`sp-sectiontabs sticky md:top-0 z-30 bg-surface/95 backdrop-blur border-b border-brand-border${edges.start ? ' has-start' : ''}${edges.end ? ' has-end' : ''}`}>
            <nav ref={nav} aria-label={label} className="flex gap-1 overflow-x-auto px-3 md:px-6" style={{ scrollbarWidth: 'none', scrollSnapType: 'x proximity', overscrollBehaviorX: 'contain' }}>
                {tabs.map(t => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={t.onClick}
                        aria-current={t.active ? 'page' : undefined}
                        className={`${t.phoneOnly ? 'md:hidden ' : ''}flex-shrink-0 sp-sectiontabs__tab inline-flex items-center gap-1.5 h-12 px-3 border-b-2 text-sm font-semibold whitespace-nowrap transition ${t.active ? 'border-primary text-primary' : 'border-transparent text-brand-text-muted hover:text-brand-text'}`}
                    >
                        {t.icon && <Sym name={t.icon} size={18} />}
                        {t.label}
                    </button>
                ))}
            </nav>
        </div>
    );
};

