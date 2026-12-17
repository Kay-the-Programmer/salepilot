import React from 'react';
import './skeleton.css';

/**
 * Loading placeholders shaped like the screen that is coming.
 *
 * Use these for CONTENT that is loading (a route chunk, a list, a dashboard).
 * A spinner is still right inside a button whose action is in flight — that is
 * feedback on a tap, not a page waiting for data.
 */

type BoxProps = {
    w?: number | string;
    h?: number | string;
    shape?: 'rect' | 'circle' | 'pill';
    className?: string;
    style?: React.CSSProperties;
};

export const Sk: React.FC<BoxProps> = ({ w = '100%', h = 12, shape = 'rect', className = '', style }) => (
    <span
        aria-hidden="true"
        className={`sk${shape === 'circle' ? ' sk--circle' : shape === 'pill' ? ' sk--pill' : ''} ${className}`}
        style={{ width: w, height: h, flexShrink: 0, ...style }}
    />
);

/** Keeps screen readers informed while the visual skeleton is aria-hidden. */
const Busy: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({ label, children, className }) => (
    <div className={className} role="status" aria-busy="true" aria-live="polite">
        <span className="sk-sr">{label}</span>
        {children}
    </div>
);

// Deterministic widths so rows look like real, varied text (no Math.random:
// it would reshuffle on every render and make the skeleton flicker).
const W = ['62%', '48%', '71%', '55%', '66%', '43%', '58%', '69%', '51%', '60%'];

export const SkeletonRows: React.FC<{ rows?: number; avatar?: boolean; trailing?: boolean }> = ({ rows = 6, avatar = true, trailing = true }) => (
    <>
        {Array.from({ length: rows }, (_, i) => (
            <div className="sk-row" key={i}>
                {avatar && <Sk w={40} h={40} shape="circle" />}
                <div className="sk-row__main">
                    <Sk w={W[i % W.length]} h={13} />
                    <Sk w={W[(i + 4) % W.length]} h={10} style={{ maxWidth: '40%' }} />
                </div>
                {trailing && <Sk w={64} h={14} />}
            </div>
        ))}
    </>
);

/** A list inside a card — drop-in for a list/table that is fetching. */
export const ListSkeleton: React.FC<{ rows?: number; avatar?: boolean; label?: string; className?: string }> = ({ rows = 6, avatar = true, label = 'Loading', className = '' }) => (
    <Busy label={label} className={`sk-card ${className}`}>
        <SkeletonRows rows={rows} avatar={avatar} />
    </Busy>
);

export const StatsSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
    <div className="sk-stats">
        {Array.from({ length: count }, (_, i) => (
            <div className="sk-card sk-stat" key={i}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Sk w="45%" h={11} />
                    <Sk w={28} h={28} shape="circle" />
                </div>
                <Sk w="60%" h={26} />
            </div>
        ))}
    </div>
);

export const TilesSkeleton: React.FC<{ count?: number }> = ({ count = 12 }) => (
    <div className="sk-tiles">
        {Array.from({ length: count }, (_, i) => (
            <div className="sk-card sk-tile" key={i}>
                <Sk h={92} style={{ borderRadius: 10 }} />
                <Sk w={W[i % W.length]} h={12} />
                <Sk w="38%" h={14} />
            </div>
        ))}
    </div>
);

const PageHead: React.FC<{ action?: boolean }> = ({ action = true }) => (
    <div className="sk-head">
        <div className="sk-head__text">
            <Sk w={200} h={26} />
            <Sk w={280} h={12} style={{ maxWidth: '60vw' }} />
        </div>
        {action && <Sk w={128} h={42} style={{ borderRadius: 12 }} />}
    </div>
);

export type SkeletonLayout = 'dashboard' | 'list' | 'tiles' | 'form' | 'pos';

const Body: React.FC<{ layout: SkeletonLayout }> = ({ layout }) => {
    switch (layout) {
        case 'dashboard':
            return (
                <>
                    <PageHead action={false} />
                    <StatsSkeleton />
                    <div className="sk-split">
                        <div className="sk-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
                            <Sk w={160} h={18} />
                            <Sk h={220} style={{ borderRadius: 12 }} />
                        </div>
                        <div className="sk-card"><SkeletonRows rows={5} /></div>
                    </div>
                </>
            );
        case 'tiles':
            return (
                <>
                    <PageHead />
                    <div className="sk-toolbar">{[72, 96, 84, 64].map((w, i) => <Sk key={i} w={w} h={34} shape="pill" />)}</div>
                    <TilesSkeleton />
                </>
            );
        case 'form':
            return (
                <>
                    <PageHead action={false} />
                    {[0, 1].map(c => (
                        <div className="sk-card sk-form" key={c}>
                            <Sk w={180} h={18} />
                            {[0, 1, 2].map(f => (
                                <div className="sk-field" key={f}>
                                    <Sk w={110} h={11} />
                                    <Sk h={44} style={{ borderRadius: 12 }} />
                                </div>
                            ))}
                        </div>
                    ))}
                </>
            );
        case 'list':
        default:
            return (
                <>
                    <PageHead />
                    <div className="sk-toolbar">
                        <Sk h={44} style={{ borderRadius: 12, flex: 1, maxWidth: 420 }} />
                        <Sk w={44} h={44} style={{ borderRadius: 12 }} />
                    </div>
                    <div className="sk-card"><SkeletonRows rows={8} /></div>
                </>
            );
    }
};

const Rail: React.FC = () => (
    <aside className="sk-rail" aria-hidden="true">
        <Sk className="sk-rail__brand" w={132} h={32} />
        {[58, 72, 50, 66, 54, 62].map((w, i) => (
            <div className="sk-rail__item" key={i}>
                <Sk w={22} h={22} style={{ borderRadius: 6 }} />
                <Sk w={`${w}%`} h={12} />
            </div>
        ))}
        <div className="sk-rail__foot">
            {[0, 1].map(i => (
                <div className="sk-rail__item" key={i}>
                    <Sk w={22} h={22} style={{ borderRadius: 6 }} />
                    <Sk w="50%" h={12} />
                </div>
            ))}
        </div>
    </aside>
);

const MobileBar: React.FC = () => (
    <div className="sk-bar" aria-hidden="true">
        <Sk w={36} h={36} style={{ borderRadius: 10 }} />
        <Sk w={120} h={16} />
        <Sk w={36} h={36} shape="circle" />
    </div>
);

/** The whole app frame (rail + bar) with a body shaped by `layout`. */
export const AppSkeleton: React.FC<{ layout?: SkeletonLayout; label?: string }> = ({ layout = 'list', label = 'Loading' }) => {
    if (layout === 'pos') {
        return (
            <Busy label={label} className="sk-shell sk-shell--pos">
                <Rail />
                <div className="sk-body">
                    <MobileBar />
                    <div className="sk-pos">
                        <div className="sk-pos__grid">
                            <Sk h={48} style={{ borderRadius: 14 }} />
                            <div className="sk-toolbar">{[64, 88, 76, 92, 70].map((w, i) => <Sk key={i} w={w} h={34} shape="pill" />)}</div>
                            <TilesSkeleton count={15} />
                        </div>
                        <aside className="sk-pos__cart">
                            <Sk w="50%" h={20} />
                            <SkeletonRows rows={4} avatar={false} />
                            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <Sk h={14} />
                                <Sk w="70%" h={14} />
                                <Sk h={56} style={{ borderRadius: 14 }} />
                            </div>
                        </aside>
                    </div>
                </div>
            </Busy>
        );
    }
    return (
        <Busy label={label} className="sk-shell sk-shell--app">
            <Rail />
            <div className="sk-body">
                <MobileBar />
                <div className="sk-main"><Body layout={layout} /></div>
            </div>
        </Busy>
    );
};

/**
 * Body only, for a Suspense boundary that sits INSIDE a shell which is already
 * on screen (the till's rail, the inventory rail) — drawing the frame again
 * would show a second rail.
 */
export const ContentSkeleton: React.FC<{ layout?: SkeletonLayout; label?: string }> = ({ layout = 'list', label = 'Loading' }) => {
    if (layout === 'pos') {
        return (
            <Busy label={label} className="sk-pos">
                <div className="sk-pos__grid">
                    <Sk h={48} style={{ borderRadius: 14 }} />
                    <TilesSkeleton count={15} />
                </div>
                <aside className="sk-pos__cart">
                    <Sk w="50%" h={20} />
                    <SkeletonRows rows={4} avatar={false} />
                    <div style={{ marginTop: 'auto' }}><Sk h={56} style={{ borderRadius: 14 }} /></div>
                </aside>
            </Busy>
        );
    }
    return <Busy label={label} className="sk-main"><Body layout={layout} /></Busy>;
};

/** The centered card of login / reset / verify pages. */
export const AuthSkeleton: React.FC = () => (
    <Busy label="Loading" className="sk-auth">
        <div className="sk-auth__bar"><Sk w={120} h={32} /><Sk w={90} h={14} /></div>
        <div className="sk-auth__main">
            <div className="sk-card sk-auth__card">
                <Sk w="55%" h={24} />
                <Sk w="80%" h={12} />
                <Sk h={46} style={{ borderRadius: 12, marginTop: 8 }} />
                {[0, 1].map(i => (
                    <div className="sk-field" key={i}><Sk w={90} h={11} /><Sk h={46} style={{ borderRadius: 12 }} /></div>
                ))}
                <Sk h={48} style={{ borderRadius: 12, marginTop: 4 }} />
            </div>
        </div>
    </Busy>
);

export const LandingSkeleton: React.FC = () => (
    <Busy label="Loading" className="sk-landing">
        <div className="sk-auth__bar"><Sk w={120} h={32} /><div className="sk-toolbar"><Sk w={70} h={14} /><Sk w={110} h={40} style={{ borderRadius: 12 }} /></div></div>
        <div className="sk-landing__hero">
            <Sk w="70%" h={44} style={{ maxWidth: 640 }} />
            <Sk w="50%" h={44} style={{ maxWidth: 460 }} />
            <Sk w="60%" h={14} style={{ maxWidth: 520, marginTop: 8 }} />
            <div className="sk-toolbar" style={{ marginTop: 12 }}><Sk w={150} h={48} style={{ borderRadius: 12 }} /><Sk w={130} h={48} style={{ borderRadius: 12 }} /></div>
            <Sk h={360} style={{ borderRadius: 20, marginTop: 32, maxWidth: 1000 }} />
        </div>
    </Busy>
);

/** Picks the body shape from the URL, so the skeleton matches the app being opened. */
export const layoutForPath = (pathname: string): SkeletonLayout => {
    const [, a = '', b = ''] = pathname.split('/');
    if (a === 'pos') return b === '' ? 'pos' : b === 'dashboard' ? 'dashboard' : 'list';
    if (['', 'dash', 'dashboard', 'assistant', 'books', 'accounting', 'reports', 'superadmin', 'businesses', 'expenses'].includes(a)) return 'dashboard';
    if (['config', 'settings', 'account', 'profile', 'register', 'setup-store'].includes(a)) return 'form';
    if (['menu', 'lodge'].includes(a)) return 'tiles';
    return 'list';
};

export const RouteSkeleton: React.FC<{ pathname?: string; label?: string }> = ({ pathname, label }) => {
    const path = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
    return <AppSkeleton layout={layoutForPath(path)} label={label} />;
};

export default RouteSkeleton;
