import React, { useEffect, useState } from 'react';
import { Icon } from './CrmBits';
import { Banner, Field, Sheet } from '../standalone/AppKit';
import { crmService, Complaint, CrmTask, TeamMember } from '../../services/crmService';
import { formatDate } from './crmModel';

/** Follow-ups and complaints, as they look on a profile and in the Follow-ups section. */

export const localDay = (offset = 0): string => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "Today", "3 Jan 2027", and whether it needs attention. */
export const dueLabel = (dueOn: string | null | undefined, today = localDay()): { text: string; late: boolean } => {
    if (!dueOn) return { text: 'No date', late: false };
    if (dueOn === today) return { text: 'Due today', late: true };
    return dueOn < today ? { text: `Overdue since ${formatDate(dueOn)}`, late: true } : { text: `Due ${formatDate(dueOn)}`, late: false };
};

interface TaskRowProps {
    task: CrmTask;
    /** Name the customer, and make the name open them. */
    onOpenCustomer?: (id: string) => void;
    onToggle: (t: CrmTask) => void;
    onDelete: (t: CrmTask) => void;
    busy?: boolean;
}

export const TaskRow: React.FC<TaskRowProps> = ({ task: t, onOpenCustomer, onToggle, onDelete, busy }) => {
    const done = t.status === 'done';
    const due = dueLabel(t.dueOn);
    return (
        <div className="ct-line">
            <button
                type="button" className="crm-iconbtn" disabled={busy} onClick={() => onToggle(t)}
                aria-label={done ? `Reopen: ${t.title}` : `Mark done: ${t.title}`} title={done ? 'Reopen' : 'Mark done'}
            >
                <Icon name={done ? 'check_circle' : 'radio_button_unchecked'} size={24} fill={done ? 1 : 0} />
            </button>
            <span className="ct-row__main">
                <span className="ct-row__name ct-line__wrap" style={done ? { textDecoration: 'line-through', opacity: 0.7 } : undefined}>{t.title}</span>
                <span className="ct-row__meta ct-line__wrap">
                    {onOpenCustomer && <><button type="button" className="crm-textlink" onClick={() => onOpenCustomer(t.customerId)}>{t.customerName}</button>{' · '}</>}
                    {done
                        ? `Done ${formatDate(t.doneAt!)}${t.doneByName ? ` by ${t.doneByName}` : ''}`
                        : <><span style={due.late ? { color: 'var(--c-error)', fontWeight: 700 } : undefined}>{due.text}</span>{t.assignedName ? ` · ${t.assignedName}` : ''}</>}
                </span>
            </span>
            <button type="button" className="crm-iconbtn" disabled={busy} onClick={() => onDelete(t)} aria-label={`Delete: ${t.title}`} title="Delete">
                <Icon name="delete" size={20} />
            </button>
        </div>
    );
};

export const ComplaintRow: React.FC<{
    complaint: Complaint;
    onOpenCustomer?: (id: string) => void;
    onResolve: (c: Complaint) => void;
    onReopen: (c: Complaint) => void;
    busy?: boolean;
}> = ({ complaint: c, onOpenCustomer, onResolve, onReopen, busy }) => {
    const resolved = c.status === 'resolved';
    return (
        <div className="ct-line">
            <span className="ct-row__main">
                <span className="ct-row__name ct-line__wrap">{c.details}</span>
                <span className="ct-row__meta ct-line__wrap">
                    {onOpenCustomer && <>
                        {c.customerId ? <button type="button" className="crm-textlink" onClick={() => onOpenCustomer(c.customerId!)}>{c.customerName}</button> : c.customerName}{' · '}
                    </>}
                    {formatDate(c.createdAt)}{c.createdByName ? ` · logged by ${c.createdByName}` : ''}
                    {resolved && c.resolution ? `\nPut right: ${c.resolution}${c.resolvedByName ? ` (${c.resolvedByName}, ${formatDate(c.resolvedAt!)})` : ''}` : ''}
                </span>
            </span>
            <button type="button" className="crm-btn crm-btn--outline" disabled={busy} onClick={() => (resolved ? onReopen(c) : onResolve(c))}>
                {resolved ? 'Reopen' : 'Resolve'}
            </button>
        </div>
    );
};

export interface CustomerOption { id: string; name: string; phone?: string }

/** Which customer it is about: fixed on a profile, chosen everywhere else. */
const CustomerField: React.FC<{ options: CustomerOption[]; value: string; onChange: (id: string) => void }> = ({ options, value, onChange }) => {
    const [term, setTerm] = useState('');
    const picked = options.find(o => o.id === value);
    if (picked) {
        return (
            <Field label="Customer">
                <button type="button" className="ak-btn-ghost" style={{ justifyContent: 'space-between' }} onClick={() => onChange('')}>
                    {picked.name} <Icon name="close" size={18} />
                </button>
            </Field>
        );
    }
    const q = term.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const matches = q ? options.filter(o => o.name.toLowerCase().includes(q) || (digits.length >= 3 && (o.phone || '').replace(/\D/g, '').includes(digits))).slice(0, 6) : [];
    return (
        <div>
            <Field label="Customer">
                <input className="ak-input" value={term} onChange={e => setTerm(e.target.value)} placeholder="Name or phone number" autoComplete="off" />
            </Field>
            {q && (
                <div className="ct-list" style={{ marginTop: 6 }}>
                    {matches.map(o => (
                        <button key={o.id} type="button" className="ct-row__open" style={{ width: '100%' }} onClick={() => onChange(o.id)}>
                            <span className="ct-row__main"><span className="ct-row__name">{o.name}</span><span className="ct-row__meta">{o.phone || 'No phone'}</span></span>
                        </button>
                    ))}
                    {!matches.length && <p className="ct-none">No customer matches.</p>}
                </div>
            )}
        </div>
    );
};

const FormSheet: React.FC<{
    title: string; saveLabel: string; ready: boolean; onClose: () => void; onSubmit: () => Promise<void>; children: React.ReactNode;
}> = ({ title, saveLabel, ready, onClose, onSubmit, children }) => {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const save = async () => {
        if (saving || !ready) return;
        setSaving(true); setError('');
        // Stays open, with what was typed, if the server refuses it.
        try { await onSubmit(); } catch (e: any) { setError(e?.message || 'Could not save. Try again.'); setSaving(false); }
    };
    return (
        <Sheet title={title} onClose={onClose} footerRow footer={<>
            <button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button>
            <button type="button" className="ak-btn" disabled={!ready || saving} onClick={save}>{saving ? 'Saving…' : saveLabel}</button>
        </>}>
            <div className="ct-form">
                {error && <Banner tone="bad" icon="error">{error}</Banner>}
                {children}
            </div>
        </Sheet>
    );
};

interface NewSheetProps<T> { customerId?: string; customers?: CustomerOption[]; onClose: () => void; onSaved: (row: T) => void }

export const TaskSheet: React.FC<NewSheetProps<CrmTask>> = ({ customerId, customers = [], onClose, onSaved }) => {
    const [who, setWho] = useState(customerId ?? '');
    const [title, setTitle] = useState('');
    const [dueOn, setDueOn] = useState(localDay(1));
    const [assignedTo, setAssignedTo] = useState('');
    const [team, setTeam] = useState<TeamMember[]>([]);
    useEffect(() => {
        let active = true;
        crmService.getTeam().then(t => { if (active && Array.isArray(t)) setTeam(t); }).catch(() => { /* "Anyone" still works */ });
        return () => { active = false; };
    }, []);
    return (
        <FormSheet title="New follow-up" saveLabel="Save follow-up" ready={!!who && !!title.trim()} onClose={onClose}
            onSubmit={async () => onSaved(await crmService.createTask({ customerId: who, title: title.trim(), dueOn: dueOn || null, assignedTo: assignedTo || null }))}>
            {!customerId && <CustomerField options={customers} value={who} onChange={setWho} />}
            <Field label="What needs doing?">
                <input className="ak-input" value={title} maxLength={200} onChange={e => setTitle(e.target.value)} placeholder="e.g. Call about the roof sheets" />
            </Field>
            <Field label="When" hint="You get a notice on the morning it is due.">
                <input className="ak-input" type="date" value={dueOn} onChange={e => setDueOn(e.target.value)} />
            </Field>
            {team.length > 1 && (
                <Field label="Who">
                    <select className="ak-input" value={assignedTo} onChange={e => setAssignedTo(e.target.value)}>
                        <option value="">Anyone</option>
                        {team.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                </Field>
            )}
        </FormSheet>
    );
};

export const ComplaintSheet: React.FC<NewSheetProps<Complaint>> = ({ customerId, customers = [], onClose, onSaved }) => {
    const [who, setWho] = useState(customerId ?? '');
    const [details, setDetails] = useState('');
    return (
        <FormSheet title="Log a complaint" saveLabel="Save complaint" ready={!!who && !!details.trim()} onClose={onClose}
            onSubmit={async () => onSaved(await crmService.createComplaint({ customerId: who, details: details.trim() }))}>
            {!customerId && <CustomerField options={customers} value={who} onChange={setWho} />}
            <Field label="What went wrong?">
                <textarea className="ak-input" rows={4} value={details} maxLength={2000} onChange={e => setDetails(e.target.value)} placeholder="In the customer's own words if you can" />
            </Field>
        </FormSheet>
    );
};

export const ResolveSheet: React.FC<{ complaint: Complaint; onClose: () => void; onSaved: (c: Complaint) => void }> = ({ complaint, onClose, onSaved }) => {
    const [resolution, setResolution] = useState('');
    return (
        <FormSheet title="Resolve complaint" saveLabel="Mark resolved" ready={!!resolution.trim()} onClose={onClose}
            onSubmit={async () => onSaved(await crmService.updateComplaint(complaint.id, { status: 'resolved', resolution: resolution.trim() }))}>
            <p className="ak-note" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{complaint.customerName}: {complaint.details}</p>
            <Field label="How was it put right?">
                <textarea className="ak-input" rows={3} value={resolution} maxLength={1000} onChange={e => setResolution(e.target.value)} placeholder="e.g. Exchanged the item" />
            </Field>
        </FormSheet>
    );
};
