import React, { useState } from 'react';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { signedMoney, TrendPoint } from './dashboardModel';

export interface QuickAction { icon: string; label: string; run: () => void; primary?: boolean }

/** The page's main moves, as one row of buttons. */
export const QuickActions: React.FC<{ actions: QuickAction[] }> = ({ actions }) => (
    <nav className="dash-actions" aria-label="Quick actions">
        {actions.map(a => (
            <button key={a.label} type="button" className={`dash-action${a.primary ? ' dash-action--primary' : ''}`} onClick={a.run}>
                <Icon name={a.icon} size={20} /> {a.label}
            </button>
        ))}
    </nav>
);

interface TrendChartProps {
    points: TrendPoint[];
    storeSettings?: StoreSettings | null;
    height?: number;
    /** What is drawn, for screen readers: "Net sales, this week". */
    name: string;
}

/**
 * Area and line chart of one figure over the period. Pure SVG, no deps. Values
 * may be negative (a day's profit can be a loss), so it is drawn around zero.
 * Pointing at it, or the arrow keys, reads out one point.
 */
export const TrendChart: React.FC<TrendChartProps> = ({ points, storeSettings, height = 220, name }) => {
    const [at, setAt] = useState<number | null>(null);
    const W = 100;
    const H = 100;
    const values = points.map(p => p.value);
    const hi = Math.max(0, ...values);
    const lo = Math.min(0, ...values);
    const hasData = hi > 0 || lo < 0;
    const n = points.length;
    const xOf = (i: number) => (n > 1 ? (i / (n - 1)) * W : W / 2);
    const yOf = (v: number) => 6 + ((hi - v) / (hi - lo || 1)) * (H - 12);
    const coords = points.map((p, i) => ({ x: xOf(i), y: yOf(p.value) }));
    const zero = yOf(0);

    const linePath = coords.map((c, i) => `${i ? 'L' : 'M'}${c.x},${c.y}`).join(' ');
    const areaPath = coords.length ? `${linePath} L${coords[n - 1].x},${zero} L${coords[0].x},${zero} Z` : '';
    // A phone has room for about seven labels, so past that it shows every nth.
    const step = Math.ceil(n / 7);

    const shown = at != null && at < n ? at : null;
    const pick = (e: React.PointerEvent<HTMLDivElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
        setAt(n > 1 ? Math.round(x * (n - 1)) : 0);
    };
    const onKey = (e: React.KeyboardEvent) => {
        const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (e.key === 'Escape') setAt(null);
        if (!by || !n) return;
        e.preventDefault();
        setAt(a => Math.min(n - 1, Math.max(0, a == null ? (by > 0 ? 0 : n - 1) : a + by)));
    };

    return (
        <div className="dash-chart" style={{ '--dash-chart-h': `${height}px` } as React.CSSProperties}>
            {hasData ? (
                <div className="dash-chart__plot" role="img" tabIndex={0}
                    aria-label={`${name}. ${points.map(p => `${p.label}: ${signedMoney(p.value, storeSettings)}`).join('; ')}`}
                    onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onKeyDown={onKey} onBlur={() => setAt(null)}>
                    <svg className="dash-chart__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
                        <path d={areaPath} className="dash-chart__area" />
                        <path d={`M0,${zero} H${W}`} className="dash-chart__zero" vectorEffect="non-scaling-stroke" />
                        {shown != null && <path d={`M${coords[shown].x},0 V${H}`} className="dash-chart__guide" vectorEffect="non-scaling-stroke" />}
                        <path d={linePath} className="dash-chart__line" vectorEffect="non-scaling-stroke" />
                        {/* Zero-length round strokes, not circles: the drawing is
                            stretched to fit, which squashes a circle into an oval. */}
                        {coords.map((c, i) => (
                            <path key={i} d={`M${c.x},${c.y}h0`} className="dash-chart__dot" strokeWidth={i === shown ? 11 : 7} vectorEffect="non-scaling-stroke" />
                        ))}
                    </svg>
                    {shown != null ? (
                        <div className="dash-chart__tip" style={{ left: `${coords[shown].x}%`, transform: `translateX(-${coords[shown].x}%)` }}>
                            {points[shown].label} <strong>{signedMoney(points[shown].value, storeSettings)}</strong>
                        </div>
                    ) : (
                        <div className="dash-chart__peak">
                            {hi > 0 && <>Highest {signedMoney(hi, storeSettings)}</>}
                            {hi > 0 && lo < 0 && ' · '}
                            {lo < 0 && <>Lowest {signedMoney(lo, storeSettings)}</>}
                        </div>
                    )}
                </div>
            ) : (
                <div className="dash-chart__empty">
                    <Icon name="show_chart" size={36} />
                    <p>Nothing in this period yet. Completed sales will show here.</p>
                </div>
            )}
            <div className="dash-chart__x" aria-hidden="true">
                {points.map((p, i) => {
                    // Each label sits under its own point; the end ones tuck inward.
                    const x = xOf(i);
                    return (
                        <span key={i} className={i % step ? 'is-extra' : undefined} style={{ left: `${x}%`, transform: `translateX(-${x}%)` }}>
                            {p.label}
                        </span>
                    );
                })}
            </div>
        </div>
    );
};
