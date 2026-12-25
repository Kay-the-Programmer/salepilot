import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Customer, StoreSettings } from '../../types';
import { SubNav } from '../standalone/SubNav';
import { Banner, EmptyState, Segmented, SkeletonRows } from '../standalone/AppKit';
import { ContactsTop } from '../contacts/ContactBits';
import { useConfirm } from '../ui/useConfirm';
import { crmService, Complaint, CrmTask } from '../../services/crmService';
import { Icon } from './CrmBits';
import CrmDebtReminders from './CrmDebtReminders';
import { ComplaintRow, ComplaintSheet, localDay, ResolveSheet, TaskRow, TaskSheet } from './CrmFollowupBits';

type Tool = 'tasks' | 'complaints' | 'reminders';
type Notify = (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;

const TOOLS: { id: Tool; label: string; icon: string }[] = [
    { id: 'tasks', label: 'Tasks', icon: 'task_alt' },
    { id: 'complaints', label: 'Complaints', icon: 'report' },
    { id: 'reminders', label: 'Debt reminders', icon: 'notifications_active' },
];

/** What the shop still owes its customers in attention, and what they owe it in money. */
export const CrmFollowups: React.FC<{
    customers: Customer[];
    storeSettings?: StoreSettings | null;
    canManage: boolean;
    onNotify: Notify;
    onOpenCustomer: (id: string) => void;
}> = ({ customers, storeSettings, canManage, onNotify, onOpenCustomer }) => {
    const [tool, setTool] = useState<Tool>('tasks');
    const [closed, setClosed] = useState(false);
    const [tasks, setTasks] = useState<CrmTask[] | null>(null);
    const [complaints, setComplaints] = useState<Complaint[] | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');
    const [adding, setAdding] = useState(false);
    const [resolving, setResolving] = useState<Complaint | null>(null);
    const { confirm } = useConfirm();

    const seq = useRef(0);
    const load = useCallback(() => {
        const mine = ++seq.current;
        setError('');
        const list = tool === 'complaints'
            ? crmService.getComplaints(closed ? 'resolved' : 'open').then(r => { if (mine === seq.current) setComplaints(r); })
            : crmService.getTasks(closed ? 'done' : 'open').then(r => { if (mine === seq.current) setTasks(r); });
        list.catch(e => { if (mine === seq.current) setError(e?.message || 'Could not load the list.'); });
    }, [tool, closed]);
    useEffect(() => {
        if (tool === 'reminders') return;
        setTasks(null); setComplaints(null);
        load();
    }, [load, tool]);

    const options = useMemo(() => customers.map(c => ({ id: c.id, name: c.name, phone: c.phone })), [customers]);
    const dueNow = !closed && tasks ? tasks.filter(t => t.dueOn && t.dueOn <= localDay()).length : 0;

    const act = async (id: string, work: () => Promise<unknown>, done: string) => {
        if (busy) return;
        setBusy(id);
        try { await work(); onNotify(done, 'success'); load(); } catch (e: any) { onNotify(e?.message || 'That did not work. Try again.', 'error'); } finally { setBusy(''); }
    };
    const toggle = (t: CrmTask) => act(t.id, () => crmService.updateTask(t.id, { status: t.status === 'done' ? 'open' : 'done' }), t.status === 'done' ? 'Follow-up reopened.' : 'Follow-up done.');
    const remove = async (t: CrmTask) => {
        if (await confirm({ title: 'Delete this follow-up?', message: t.title, confirmLabel: 'Delete', danger: true })) act(t.id, () => crmService.deleteTask(t.id), 'Follow-up deleted.');
    };

    const switchTool = (next: Tool) => { setTool(next); setClosed(false); };
    const rows = tool === 'tasks' ? tasks : complaints;

    return (
        <>
        <main className="crm-main crm-section-fade">
            <ContactsTop title="Follow-ups" count="What customers are waiting for, and what they owe">
                {tool !== 'reminders' && (
                    <button className="ak-btn" type="button" onClick={() => setAdding(true)}>
                        <Icon name="add" size={20} /> {tool === 'tasks' ? 'New follow-up' : 'Log complaint'}
                    </button>
                )}
            </ContactsTop>
            <SubNav items={TOOLS.map(t => (t.id === 'tasks' ? { ...t, count: dueNow } : t))} value={tool} onChange={switchTool} ariaLabel="Follow-up tools" />

            {tool === 'reminders' ? (
                <CrmDebtReminders canManage={canManage} storeSettings={storeSettings} onNotify={onNotify} onOpenCustomer={onOpenCustomer} />
            ) : (
                <div className="ct-stack">
                    <Segmented ariaLabel="Show" value={closed ? 'closed' : 'open'} onChange={v => setClosed(v === 'closed')}
                        options={[{ id: 'open', label: 'Open' }, { id: 'closed', label: tool === 'tasks' ? 'Done' : 'Resolved' }]} />
                    {error ? <Banner tone="bad" icon="error">{error} <button type="button" className="crm-textlink" onClick={load}>Try again</button></Banner>
                        : !rows ? <SkeletonRows />
                            : !rows.length ? (
                                <EmptyState icon={tool === 'tasks' ? 'task_alt' : 'report'}
                                    title={closed ? 'Nothing here yet' : tool === 'tasks' ? 'Nothing to follow up' : 'No open complaints'}
                                    body={closed ? undefined : tool === 'tasks'
                                        ? 'Promised to call somebody back, or to get something in for them? Add it here and you get a notice on the day.'
                                        : 'Write down what went wrong for a customer, then how you put it right.'} />
                            ) : (
                                <div className="ct-list">
                                    {tool === 'tasks'
                                        ? tasks!.map(t => <TaskRow key={t.id} task={t} busy={busy === t.id} onOpenCustomer={onOpenCustomer} onToggle={toggle} onDelete={remove} />)
                                        : complaints!.map(c => (
                                            <ComplaintRow key={c.id} complaint={c} busy={busy === c.id} onOpenCustomer={onOpenCustomer} onResolve={setResolving}
                                                onReopen={x => act(x.id, () => crmService.updateComplaint(x.id, { status: 'open' }), 'Complaint reopened.')} />
                                        ))}
                                </div>
                            )}
                </div>
            )}
        </main>
        {adding && tool === 'tasks' && <TaskSheet customers={options} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); onNotify('Follow-up saved.', 'success'); load(); }} />}
        {adding && tool === 'complaints' && <ComplaintSheet customers={options} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); onNotify('Complaint logged.', 'success'); load(); }} />}
        {resolving && <ResolveSheet complaint={resolving} onClose={() => setResolving(null)} onSaved={() => { setResolving(null); onNotify('Complaint resolved.', 'success'); load(); }} />}
        </>
    );
};

export default CrmFollowups;
