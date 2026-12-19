import type { Announcement } from '../types';

export type BroadcastPriority = 'info' | 'warning' | 'urgent' | 'maintenance';

export const BROADCAST_PRIORITIES: Record<BroadcastPriority, { icon: string; label: string; tone: string }> = {
    info: { icon: 'campaign', label: 'From SalePilot', tone: 'bg-sp-green-soft text-sp-green-dark' },
    warning: { icon: 'warning', label: 'Warning', tone: 'bg-sp-amber-soft text-sp-amber' },
    urgent: { icon: 'error', label: 'Urgent', tone: 'bg-danger-muted text-danger' },
    maintenance: { icon: 'build', label: 'Maintenance', tone: 'bg-surface-variant text-brand-text-muted' },
};

/** A message the Super Admin sent to every store. */
export const isBroadcast = (n: Pick<Announcement, 'type'>): boolean => n.type === 'system_priority';

/** Anything from an older server, with no priority on it, is plain information. */
export const broadcastPriority = (n: Pick<Announcement, 'priority'>): BroadcastPriority =>
    n.priority && n.priority in BROADCAST_PRIORITIES ? n.priority as BroadcastPriority : 'info';

/** The one to show now: urgent first, then the newest. */
export const nextBroadcast = (list: Announcement[]): Announcement | null => {
    const unread = list.filter(n => isBroadcast(n) && !n.isRead);
    return unread.find(n => broadcastPriority(n) === 'urgent') ?? unread[0] ?? null;
};
