import TeamActivity from './TeamActivity';
import React, { useEffect, useMemo, useState } from 'react';
import { User, StoreSettings, AuditLog } from '../../types';
import { Icon } from '../crm/CrmBits';
import { useConfirm } from '../ui/useConfirm';
import { limitsForPlan, withinLimit } from '../../utils/entitlements';
import { TeamShell, TeamSection } from './TeamShell';
import TeamMembers from './TeamMembers';
import TeamRoles from './TeamRoles';
import TeamMemberModal from './TeamMemberModal';
import { buildTeamOverview } from './teamModel';
import '../crm/crm.css';
import './team.css';

interface TeamAppProps {
    section: TeamSection;
    user: User;
    users: User[];
    storeSettings: StoreSettings | null;
    onNavigate: (section: TeamSection) => void;
    onExit: () => void;
    onLogout: () => void;
    onSaveUser: (userData: Omit<User, 'id'>, id?: string) => Promise<void> | void;
    onDeleteUser: (userId: string) => Promise<void> | void;
    /** Audit trail, when this user may read it (Activity section). */
    auditLogs?: AuditLog[] | null;
}

/**
 * Standalone User Manager. Admin-only. Reuses the existing user save/delete
 * logic; adding a member beyond the plan's seat capacity needs a larger plan,
 * enforced both here (UX) and on the backend (402 PLAN_LIMIT).
 */
export const TeamApp: React.FC<TeamAppProps> = ({
    section, user, users, onNavigate, onExit, onLogout, onSaveUser, onDeleteUser, auditLogs,
}) => {
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<User | null>(null);
    const [toast, setToast] = useState<string | null>(null);
    const { confirm } = useConfirm();

    const notify = (msg: string) => setToast(msg);

    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 2800);
        return () => clearTimeout(t);
    }, [toast]);

    const overview = useMemo(() => buildTeamOverview(users), [users]);
    // Staff logins are the one capacity dial in the pricing, because a shop
    // with more people on the register genuinely is a bigger shop. Every tier
    // can manage a team; the entry tier holds 3 logins (owner + two cashiers).
    const seatLimit = limitsForPlan(user?.subscriptionPlan).seats;
    const canAdd = withinLimit(overview.total, seatLimit);

    const openAdd = () => {
        // Seats are a capacity limit, not a feature to buy: the server
        // answers with a PLAN_LIMIT 402 and the one subscription host explains
        // it, so there is nothing to open here.
        if (!canAdd) return;
        setEditing(null);
        setFormOpen(true);
    };
    const openEdit = (u: User) => { setEditing(u); setFormOpen(true); };

    const handleSave = async (data: Omit<User, 'id'>, id?: string) => {
        try {
            await onSaveUser(data, id);
            notify(id ? 'Member updated.' : 'Member added.');
        } catch (err: any) {
            notify(err?.message || 'Could not save member.');
        }
    };

    const handleDelete = async (u: User) => {
        if (u.id === user.id) { notify('You cannot remove your own account.'); return; }
        const ok = await confirm({
            title: `Remove ${u.name}?`,
            message: 'They will immediately lose access to this store. This cannot be undone.',
            confirmLabel: 'Remove',
            danger: true,
        });
        if (!ok) return;
        try {
            await onDeleteUser(u.id);
            notify('Member removed.');
        } catch (err: any) {
            notify(err?.message || 'Could not remove member.');
        }
    };

    const content = section === 'activity' && auditLogs
        ? <TeamActivity logs={auditLogs} />
        : section === 'roles'
        ? <TeamRoles overview={overview} onToast={notify} />
        : (
            <TeamMembers
                overview={overview}
                currentUser={user}
                seatLimit={seatLimit}
                onAdd={openAdd}
                onEdit={openEdit}
                onDelete={handleDelete}
            />
        );

    return (
        <TeamShell
            active={section}
            user={user}
            onNavigate={onNavigate}
            onExit={onExit}
            onLogout={onLogout}
            showActivity={!!auditLogs}
        >
            {content}

            {formOpen && (
                <TeamMemberModal
                    isOpen={formOpen}
                    userToEdit={editing}
                    onClose={() => { setFormOpen(false); setEditing(null); }}
                    onSave={handleSave}
                />
            )}


            {toast && (
                <div className="crm-toast" role="status">
                    <Icon name="check_circle" size={20} fill={1} />
                    {toast}
                </div>
            )}

        </TeamShell>
    );
};

export default TeamApp;
