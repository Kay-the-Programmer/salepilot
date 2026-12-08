import React from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';

export type LodgeSection = 'rooms' | 'bookings' | 'codes' | 'revenue';

/**
 * Rooms first, because it is the screen a front desk leaves open all day: it
 * answers "what can I sell tonight" and every booking starts from tapping a
 * room on it.
 */
const NAV: AppShellNavItem<LodgeSection>[] = [
    { id: 'rooms', label: 'Rooms', icon: 'hotel' },
    { id: 'bookings', label: 'Bookings', icon: 'event_available' },
    // The guest-facing scan lives HERE, not in the Menu app: a rooms code and
    // a table code look the same on paper and open different pages, so each
    // belongs with the thing it opens.
    { id: 'codes', label: 'Booking code', icon: 'qr_code_2' },
    { id: 'revenue', label: 'What rooms earn', icon: 'payments' },
];

interface LodgeShellProps {
    active: LodgeSection;
    user: User;
    onNavigate: (section: LodgeSection) => void;
    onExit: () => void;
    onLogout: () => void;
    children: React.ReactNode;
}

/** Frame for the Rooms app (lodges and guesthouses). */
export const LodgeShell: React.FC<LodgeShellProps> = ({
    active, user, onNavigate, onExit, onLogout, children,
}) => (
    <AppShell
        user={user}
        route="lodge"
        navLabel="Rooms navigation"
        brandLabel="Rooms & Stays"
        nav={NAV}
        active={active}
        onNavigate={onNavigate}
        onExit={onExit}
        onLogout={onLogout}
    >
        {children}
    </AppShell>
);

export default LodgeShell;
