import React from 'react';
import { Icon } from '../crm/CrmBits';

/**
 * THE card for a single figure, everywhere in the app: a small icon, a label,
 * the number, a short note. Flat, and calm by default: a colour appears only
 * when the figure asks for something to be done.
 *
 * Styles are in styles/metric-strip.css, on the global tokens, so it looks the
 * same in every app shell, light and dark.
 */
export type StatTone = 'neutral' | 'good' | 'warn' | 'danger';

export interface StatCardProps {
    label: string;
    value: React.ReactNode;
    icon?: string;
    note?: React.ReactNode;
    /** Change on the period before, in percent. Left out when unknown. */
    delta?: number | null;
    deltaUnit?: '%' | ' pts';
    /** False for figures where less is better: refunds, expenses. */
    upIsGood?: boolean;
    tone?: StatTone;
    /** A headline figure: the same card, larger. */
    big?: boolean;
    /** Pressed state, for a card that points at something on the page. */
    active?: boolean;
    onClick?: () => void;
    /** What pressing it does, for screen readers. */
    hint?: string;
}

const Delta: React.FC<{ pct: number; unit: string; upIsGood?: boolean }> = ({ pct, unit, upIsGood }) => {
    const cls = Math.abs(pct) < 0.5 ? 'flat' : (upIsGood === false ? pct < 0 : pct > 0) ? 'good' : 'bad';
    const mag = Math.abs(pct);
    return (
        <span className={`mstrip__delta mstrip__delta--${cls}`} title="Compared with the same part of the previous period">
            {pct > 0 ? '↑ ' : pct < 0 ? '↓ ' : ''}{mag < 10 ? mag.toFixed(1) : Math.round(mag)}{unit}
        </span>
    );
};

export const StatCard: React.FC<StatCardProps> = ({
    label, value, icon, note, delta, deltaUnit = '%', upIsGood, tone = 'neutral', big, active, onClick, hint,
}) => {
    const cls = `mstrip__tile mstrip__tile--${tone}${big ? ' mstrip__tile--big' : ''}${active ? ' mstrip__tile--active' : ''}`;
    const body = (
        <>
            <span className="mstrip__label">
                {icon && <Icon name={icon} size={big ? 20 : 18} className="mstrip__icon" />}
                <span>{label}</span>
            </span>
            <span className="mstrip__row">
                <span className="mstrip__value">{value}</span>
                {delta != null && <Delta pct={delta} unit={deltaUnit} upIsGood={upIsGood} />}
            </span>
            {note != null && note !== '' && <span className="mstrip__note">{note}</span>}
        </>
    );
    return onClick
        ? <button type="button" className={cls} onClick={onClick} aria-pressed={active} title={hint}>{body}</button>
        : <div className={cls}>{body}</div>;
};

/** Two across on a phone; `cols` across once there is room. */
export const StatGrid: React.FC<{ cols?: 2 | 3 | 4; className?: string; label?: string; children: React.ReactNode }> = ({ cols = 4, className, label, children }) => (
    <div className={`mstrip mstrip--${cols}${className ? ` ${className}` : ''}`} role={label ? 'group' : undefined} aria-label={label}>{children}</div>
);

export default StatCard;
