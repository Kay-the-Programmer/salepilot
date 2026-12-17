import React, { useMemo, useState } from 'react';
import type { AuditLog } from '../../types';
import { formatTimeAgo } from '../../utils/date';
import { Avatar, Icon } from '../crm/CrmBits';

/**
 * Staff → Activity: who did what, and when. It was the standalone Activity
 * Log app; it now lives beside the people it describes, built from the same
 * pieces as the Team tab (page head, stat cards, chips, team rows) so the
 * three tabs read as one app on every screen size.
 */

type Category = 'inventory' | 'sales' | 'users' | 'settings' | 'other';

const CATEGORY: Record<Category, { label: string; icon: string }> = {
    inventory: { label: 'Stock', icon: 'inventory_2' },
    sales: { label: 'Sales', icon: 'payments' },
    users: { label: 'Staff', icon: 'manage_accounts' },
    settings: { label: 'Settings', icon: 'settings' },
    other: { label: 'Other', icon: 'history' },
};

const categorize = (action: string): Category => {
    const a = (action || '').toLowerCase();
    if (/stock|product|inventory|adjust|reorder|category|supplier|purchase|variant|transfer/.test(a)) return 'inventory';
    if (/sale|refund|payment|order|return|invoice|checkout/.test(a)) return 'sales';
    if (/user|role|login|permission|staff|account|password/.test(a)) return 'users';
    if (/setting|config|store|tax|currency|preference/.test(a)) return 'settings';
    return 'other';
};

const isCritical = (action: string) =>
    /fail|failed|delete|deleted|remove|unauthor|error|breach|denied|suspicious|lock/i.test(action || '');

const FILTERS: ('all' | Category)[] = ['all', 'sales', 'inventory', 'users', 'settings'];

export const TeamActivity: React.FC<{ logs: AuditLog[] }> = ({ logs }) => {
    const [filter, setFilter] = useState<'all' | Category>('all');
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState<string | null>(null);

    const counts = useMemo(() => {
        const c: Record<string, number> = { all: logs.length };
        for (const l of logs) { const k = categorize(l.action); c[k] = (c[k] || 0) + 1; }
        return c;
    }, [logs]);
    const critical = useMemo(() => logs.filter(l => isCritical(l.action)).length, [logs]);
    const people = useMemo(() => new Set(logs.map(l => l.userName).filter(Boolean)).size, [logs]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return [...logs]
            .filter(l => filter === 'all' || categorize(l.action) === filter)
            .filter(l => !q || `${l.userName} ${l.action} ${l.details}`.toLowerCase().includes(q))
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [logs, filter, search]);

    return (
        <main className="crm-main crm-section-fade">
            <div className="crm-pagehead">
                <div>
                    <h2 className="crm-pagehead__title">Activity</h2>
                    <p className="crm-pagehead__sub">Who did what in the shop, and when.</p>
                </div>
            </div>

            {/* Three figures in one compact strip: on a phone the list is what
                you came for, so it starts on the first screen. */}
            <div className="team-mini-stats">
                <div className="team-mini-stat"><p className="team-mini-stat__label">Recent actions</p><p className="team-mini-stat__value">{logs.length}</p></div>
                <div className="team-mini-stat"><p className="team-mini-stat__label">People</p><p className="team-mini-stat__value">{people}</p></div>
                <div className="team-mini-stat"><p className="team-mini-stat__label">Worth a look</p><p className="team-mini-stat__value" style={critical ? { color: 'var(--c-error)' } : undefined}>{critical}</p></div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 20 }}>
                <div className="crm-search" style={{ maxWidth: 420 }}>
                    <Icon name="search" size={22} />
                    <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by person, action or detail…" aria-label="Search activity" />
                </div>
                <div className="crm-chips">
                    {FILTERS.map(f => (
                        <button key={f} type="button" className={`crm-chip${filter === f ? ' is-active' : ''}`} onClick={() => setFilter(f)}>
                            {f === 'all' ? 'All' : CATEGORY[f].label}
                            <span className="crm-chip__count">{counts[f] || 0}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="crm-panel">
                {visible.length === 0 ? (
                    <div className="crm-empty" style={{ padding: '48px 16px' }}>
                        <Icon name="history_toggle_off" size={40} />
                        <p className="crm-empty__title">{search || filter !== 'all' ? 'Nothing matches' : 'No activity yet'}</p>
                        <p className="crm-empty__text">
                            {search || filter !== 'all' ? 'Try another search or filter.' : 'Sales, refunds, price and stock changes, logins and settings changes show up here.'}
                        </p>
                    </div>
                ) : (
                    <div className="team-list">
                        {visible.map(l => {
                            const cat = CATEGORY[categorize(l.action)];
                            const crit = isCritical(l.action);
                            const expanded = open === l.id;
                            return (
                                <button
                                    key={l.id}
                                    type="button"
                                    className="team-row"
                                    style={{ width: '100%', textAlign: 'left', background: 'none', borderLeft: 0, borderRight: 0, borderBottom: 0, color: 'inherit', font: 'inherit', cursor: l.details ? 'pointer' : 'default', flexWrap: 'wrap' }}
                                    onClick={() => l.details && setOpen(expanded ? null : l.id)}
                                    aria-expanded={l.details ? expanded : undefined}
                                >
                                    <div className="team-row__id">
                                        <Avatar name={l.userName || '?'} size={40} />
                                        <div style={{ minWidth: 0 }}>
                                            <p className="team-row__name" style={crit ? { color: 'var(--c-error)' } : undefined}>{l.action}</p>
                                            <p className="team-row__email">{l.userName || 'Unknown'} · {formatTimeAgo(l.timestamp)}</p>
                                        </div>
                                    </div>
                                    <span className="team-rolebadge team-rolebadge--p">
                                        <Icon name={crit ? 'warning' : cat.icon} size={14} fill={1} /> {crit ? 'Check' : cat.label}
                                    </span>
                                    {expanded && l.details && (
                                        <p className="team-row__email" style={{ flexBasis: '100%', whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: '4px 0 0 52px' }}>{l.details}</p>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </main>
    );
};

export default TeamActivity;
