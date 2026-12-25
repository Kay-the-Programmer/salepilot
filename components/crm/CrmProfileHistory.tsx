import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Customer, StoreSettings } from '../../types';
import { Banner } from '../standalone/AppKit';
import { ContactLine, ContactSection } from '../contacts/ContactBits';
import { useConfirm } from '../ui/useConfirm';
import { useToast } from '../../contexts/ToastContext';
import { crmService, Complaint, CrmTask, CustomerProfile } from '../../services/crmService';
import { formatDate, formatMoney } from './crmModel';
import { Icon } from './CrmBits';
import { ComplaintRow, ComplaintSheet, ResolveSheet, TaskRow, TaskSheet } from './CrmFollowupBits';

/** Bookings, quotes, orders, rewards, reminders, follow-ups and complaints for one customer. */
export const useCustomerProfile = (customerId: string, refreshKey?: unknown) => {
    const [state, setState] = useState<{ id: string; data: CustomerProfile } | null>(null);
    const [failed, setFailed] = useState(false);
    const seq = useRef(0);
    const reload = useCallback(async () => {
        const mine = ++seq.current;
        setFailed(false);
        try {
            const data = await crmService.getCustomerProfile(customerId);
            if (mine === seq.current && Array.isArray(data?.tasks)) setState({ id: customerId, data });
        } catch { if (mine === seq.current) setFailed(true); }
    }, [customerId]);
    useEffect(() => { void reload(); }, [reload, refreshKey]);
    return { profile: state?.id === customerId ? state.data : null, failed, reload };
};

const words = (s: string) => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
const DOC: Record<string, string> = { quotation: 'Quote', invoice: 'Invoice', delivery_note: 'Delivery note', receipt: 'Receipt' };
const note = (s: string) => <span className="ct-row__note">{s}</span>;

/** Only what this customer has: a shop with no rooms never sees an empty Bookings list. */
export const ProfileRecords: React.FC<{ profile: CustomerProfile; storeSettings?: StoreSettings | null }> = ({ profile: p, storeSettings }) => {
    const money = (n: number | null) => (n == null ? undefined : formatMoney(n, storeSettings));
    return (
        <>
            {p.documents.length > 0 && (
                <ContactSection title="Quotes and invoices" aside={`${p.documents.length}`}>
                    {p.documents.map(d => (
                        <ContactLine key={d.id} name={`${DOC[d.docType] ?? words(d.docType)} ${d.number}`} amount={money(d.total)} side={note(words(d.status))}
                            meta={[formatDate(d.issueDate), d.validUntil && `${d.docType === 'invoice' ? 'due' : 'valid until'} ${formatDate(d.validUntil)}`].filter(Boolean).join(' · ')} />
                    ))}
                </ContactSection>
            )}
            {p.bookings.length > 0 && (
                <ContactSection title="Bookings" aside={`${p.bookings.length}`}>
                    {p.bookings.map(b => (
                        <ContactLine key={b.id} name={b.roomName} amount={money(b.rate * b.nights)} side={note(words(b.status))}
                            meta={`${formatDate(b.checkIn)} to ${formatDate(b.checkOut)} · ${b.nights} night${b.nights === 1 ? '' : 's'}`} />
                    ))}
                </ContactSection>
            )}
            {p.orders.length > 0 && (
                <ContactSection title="Orders" aside={`${p.orders.length}`}>
                    {p.orders.map(o => (
                        <ContactLine key={`${o.kind}-${o.id}`} amount={money(o.total)} side={note(words(o.status))} meta={formatDate(o.placedAt)}
                            name={o.kind === 'online' ? 'Online order' : o.kind === 'bill' ? `Open bill${o.label ? `, ${o.label}` : ''}` : `Scanned order${o.label ? `, ${o.label}` : ''}`} />
                    ))}
                </ContactSection>
            )}
        </>
    );
};

const REWARD: Record<string, string> = { issued: 'Ready to use', redeemed: 'Used', expired: 'Expired', void: 'Cancelled' };

export const ProfileRewards: React.FC<{ rewards: CustomerProfile['rewards'] }> = ({ rewards }) => rewards.length === 0 ? null : (
    <ContactSection title="Reward codes" aside={`${rewards.length}`}>
        {rewards.map(r => (
            <ContactLine key={r.id} name={r.label} side={note(REWARD[r.status] ?? words(r.status))}
                meta={[r.code, r.status === 'redeemed' && r.redeemedAt ? `used ${formatDate(r.redeemedAt)}` : r.expiresAt && `${r.status === 'expired' ? 'ended' : 'until'} ${formatDate(r.expiresAt)}`].filter(Boolean).join(' · ')} />
        ))}
    </ContactSection>
);

/** Follow-ups and complaints, with everything you can do to them. */
export const ProfileFollowUps: React.FC<{
    customer: Customer;
    profile: CustomerProfile | null;
    failed: boolean;
    reload: () => Promise<void>;
    /** The sheets go outside the page's <main>, whose animation would trap them. */
    sheetHost: (node: React.ReactNode) => React.ReactNode;
}> = ({ customer, profile, failed, reload, sheetHost }) => {
    const { confirm } = useConfirm();
    const { showToast } = useToast();
    const [sheet, setSheet] = useState<'task' | 'complaint' | Complaint | null>(null);
    const [busy, setBusy] = useState('');

    const act = async (id: string, work: () => Promise<unknown>, done: string) => {
        if (busy) return;
        setBusy(id);
        try { await work(); showToast(done, 'success'); await reload(); } catch (e: any) { showToast(e?.message || 'That did not work. Try again.', 'error'); } finally { setBusy(''); }
    };
    const saved = (msg: string) => { setSheet(null); showToast(msg, 'success'); void reload(); };
    const remove = async (t: CrmTask) => {
        if (await confirm({ title: 'Delete this follow-up?', message: t.title, confirmLabel: 'Delete', danger: true })) act(t.id, () => crmService.deleteTask(t.id), 'Follow-up deleted.');
    };
    const add = (label: string, onClick: () => void) => (
        <button type="button" className="crm-btn crm-btn--ghost" onClick={onClick}><Icon name="add" size={18} /> {label}</button>
    );
    const loading = !profile && 'Loading…';

    if (failed && !profile) {
        return <Banner tone="bad" icon="error">Could not load their follow-ups, bookings and quotes. <button type="button" className="crm-textlink" onClick={() => void reload()}>Try again</button></Banner>;
    }
    return (
        <>
            <ContactSection title="Follow-ups" aside={add('Add', () => setSheet('task'))} empty={loading || (!profile!.tasks.length && 'Nothing to follow up.')}>
                {profile?.tasks.map(t => (
                    <TaskRow key={t.id} task={t} busy={busy === t.id} onDelete={remove}
                        onToggle={x => act(x.id, () => crmService.updateTask(x.id, { status: x.status === 'done' ? 'open' : 'done' }), x.status === 'done' ? 'Follow-up reopened.' : 'Follow-up done.')} />
                ))}
            </ContactSection>
            <ContactSection title="Complaints" aside={add('Log one', () => setSheet('complaint'))} empty={loading || (!profile!.complaints.length && 'No complaints.')}>
                {profile?.complaints.map(c => (
                    <ComplaintRow key={c.id} complaint={c} busy={busy === c.id} onResolve={setSheet}
                        onReopen={x => act(x.id, () => crmService.updateComplaint(x.id, { status: 'open' }), 'Complaint reopened.')} />
                ))}
            </ContactSection>
            {sheetHost(<>
                {sheet === 'task' && <TaskSheet customerId={customer.id} onClose={() => setSheet(null)} onSaved={() => saved('Follow-up saved.')} />}
                {sheet === 'complaint' && <ComplaintSheet customerId={customer.id} onClose={() => setSheet(null)} onSaved={() => saved('Complaint logged.')} />}
                {sheet && typeof sheet === 'object' && <ResolveSheet complaint={sheet} onClose={() => setSheet(null)} onSaved={() => saved('Complaint resolved.')} />}
            </>)}
        </>
    );
};

/** The customer's tags, added and removed in place. */
export const TagEditor: React.FC<{ customer: Customer; known: string[]; onChanged: () => void }> = ({ customer, known, onChanged }) => {
    const { showToast } = useToast();
    const [tags, setTags] = useState(customer.tags ?? []);
    const [draft, setDraft] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    useEffect(() => { setTags(customer.tags ?? []); setDraft(null); }, [customer.id, customer.tags]);

    const save = async (next: string[]) => {
        if (saving) return;
        setSaving(true);
        try {
            const c = await crmService.updateCustomer(customer.id, { tags: next });
            setTags(c.tags ?? next); setDraft(null); onChanged();
        } catch (e: any) { showToast(e?.message || 'Could not save the tags.', 'error'); } finally { setSaving(false); }
    };
    const add = () => { const t = (draft ?? '').trim(); if (t) void save([...tags, t]); else setDraft(null); };

    return (
        <div role="group" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }} aria-label="Tags">
            {tags.map(t => (
                <span key={t} className="crm-badge crm-badge--new" style={{ gap: 6 }}>
                    <Icon name="sell" size={14} /> {t}
                    <button type="button" disabled={saving} onClick={() => save(tags.filter(x => x !== t))} aria-label={`Remove tag ${t}`}
                        style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', padding: 6, margin: '-14px -8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="close" size={16} />
                    </button>
                </span>
            ))}
            {draft === null ? (
                <button type="button" className="crm-btn crm-btn--ghost" onClick={() => setDraft('')}><Icon name="add" size={18} /> Tag</button>
            ) : (
                <form style={{ display: 'flex', gap: 8 }} onSubmit={e => { e.preventDefault(); add(); }}>
                    <input className="ak-input" style={{ width: 160 }} autoFocus list="crm-known-tags" maxLength={30} value={draft} aria-label="New tag" placeholder="e.g. Builder"
                        onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setDraft(null); }} />
                    <datalist id="crm-known-tags">{known.filter(k => !tags.includes(k)).map(k => <option key={k} value={k} />)}</datalist>
                    <button type="submit" className="ak-btn" disabled={saving}>Add</button>
                </form>
            )}
        </div>
    );
};
