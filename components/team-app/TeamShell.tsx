import React from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';

export type TeamSection = 'members' | 'roles' | 'activity';

interface TeamShellProps {
    active: TeamSection;
    user: User;
    onNavigate: (section: TeamSection) => void;
    onExit: () => void;
    onLogout: () => void;
    /** Owners see who did what next to who can do what. */
    showActivity?: boolean;
    children: React.ReactNode;
}

const NAV: AppShellNavItem<TeamSection>[] = [
    { id: 'members', label: 'Staff', icon: 'groups' },
    { id: 'roles', label: 'Roles', icon: 'shield_person' },
    { id: 'activity', label: 'Activity', icon: 'manage_search' },
];

/** Standalone User Manager frame. */
export const TeamShell: React.FC<TeamShellProps> = ({ active, user, onNavigate, onExit, onLogout, showActivity = false, children }) => (
    <AppShell
        user={user}
        route="team"
        navLabel="Staff navigation"
        brandLabel="Staff"
        nav={showActivity ? NAV : NAV.filter(n => n.id !== 'activity')}
        active={active}
        onNavigate={onNavigate}
        onExit={onExit}
        onLogout={onLogout}
    >
        {children}
    </AppShell>
);

export default TeamShell;
