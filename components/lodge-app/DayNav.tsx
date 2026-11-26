import React from 'react';
import { Icon } from '../crm/CrmBits';
import { addDays, today } from './lodgeModel';

interface DayNavProps {
    /** 'YYYY-MM-DD' — the night being looked at. */
    date: string;
    onChange: (date: string) => void;
    /** How far back it will go. A desk rarely needs last week's floor. */
    minDate?: string;
}

/** How the day reads at a desk: "Tonight", "Tomorrow", then the date. */
const describe = (date: string): string => {
    const now = today();
    if (date === now) return 'Tonight';
    if (date === addDays(now, 1)) return 'Tomorrow';
    if (date === addDays(now, -1)) return 'Last night';
    // 'Fri 27 Nov' — parsed as UTC noon so the label cannot slip a day in a
    // timezone behind UTC.
    const d = new Date(`${date}T12:00:00Z`);
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};

/**
 * Which night the floor is showing.
 *
 * The Rooms screen was pinned to today — the date was computed once and never
 * changed — even though the rooms endpoint has always taken a day. So a lodge
 * could not see tomorrow's arrivals, and taking a booking for next week meant
 * typing a date into the booking form and hoping. Stepping the day drives the
 * whole screen instead: the tiles, the counts and what a new booking's arrival
 * date is.
 */
export const DayNav: React.FC<DayNavProps> = ({ date, onChange, minDate }) => {
    const prev = addDays(date, -1);
    const atFloor = !!minDate && prev < minDate;

    return (
        <div className="lodge-daynav">
            <button
                type="button"
                className="lodge-daynav__step"
                aria-label="The night before"
                disabled={atFloor}
                onClick={() => onChange(prev)}
            >
                <Icon name="chevron_left" size={20} />
            </button>

            {/* The label is also the way back: a date input would be a second
                control for the same thing, and "Tonight" is where the desk
                lives. */}
            <button
                type="button"
                className="lodge-daynav__label"
                style={{ border: 'none', background: 'none', cursor: date === today() ? 'default' : 'pointer', fontFamily: 'inherit' }}
                title={date === today() ? undefined : 'Back to tonight'}
                onClick={() => onChange(today())}
            >
                {describe(date)}
            </button>

            <button
                type="button"
                className="lodge-daynav__step"
                aria-label="The next night"
                onClick={() => onChange(addDays(date, 1))}
            >
                <Icon name="chevron_right" size={20} />
            </button>
        </div>
    );
};

export default DayNav;
