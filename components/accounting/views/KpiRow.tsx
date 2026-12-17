import React from 'react';

export interface Kpi {
    label: string;
    value: string;
    /** The line under the figure — "Past due date", "Awaiting payment". */
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    /** Text colour for the label and icon, e.g. `m3-text-error`. */
    accent: string;
}

/**
 * The four-figure summary the AP and AR screens open with.
 *
 * Both views drew the same grid, the same card, the same icon placement and
 * the same type scale from their own `KPIS` array. What each screen actually
 * decides is which four figures to show; the row itself is the same object
 * in both, so it is one here. The arrays stay with their views, where the
 * sums they are built from live.
 */
export const KpiRow: React.FC<{ kpis: Kpi[] }> = ({ kpis }) => (
    <div className="sp-statgrid sp-statgrid--4">
        {kpis.map(kpi => {
            const Icon = kpi.icon;
            return (
                <div key={kpi.label} className="m3-bg-surface-lowest sp-statcard rounded-2xl border m3-border-outline-variant">
                    <div className="flex items-center justify-between mb-2">
                        <span className={`text-[11px] font-semibold uppercase tracking-widest ${kpi.accent}`}>{kpi.label}</span>
                        <Icon className={`w-5 h-5 ${kpi.accent} opacity-70`} />
                    </div>
                    <div className="sp-statcard__value font-bold m3-text-on-surface tracking-tight">{kpi.value}</div>
                    <p className="text-xs m3-text-on-surface-variant mt-1">{kpi.sub}</p>
                </div>
            );
        })}
    </div>
);

export default KpiRow;
