import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SubNav } from '../standalone/SubNav';
import { Customer, StoreSettings } from '../../types';
import { Icon, Avatar } from './CrmBits';
import { useConfirm } from '../ui/useConfirm';
import CrmInbox from './CrmInbox';
import CrmWhatsAppConnect from './CrmWhatsAppConnect';
import CrmWhatsAppCampaigns from './CrmWhatsAppCampaigns';
import { whatsappService, repliesProblem, WhatsAppStatus } from '../../services/whatsappService';
import { WaTemplatePicker, TemplateChoice, useReplyWindows } from './WaTemplatePicker';
import MetaTemplates, { MetaDraft } from './MetaTemplates';
import whatsappTemplates, { WaTemplate, applyTemplate } from './whatsappTemplates';

interface CrmWhatsAppProps {
    status: WhatsAppStatus | null;
    statusLoading: boolean;
    customers: Customer[];
    storeSettings?: StoreSettings | null;
    storeName?: string;
    canManage?: boolean;
    /** Set by the CRM when another screen wants a specific tool opened with a
     *  pre-made selection (e.g. Insights → "Re-engage" → Broadcast to at-risk).
     *  `n` bumps on each request so repeating the same intent re-applies it. */
    intent?: { tool: 'broadcast'; customerIds: string[]; n: number } | null;
    onUpgrade: () => void;
    onNotify: (msg: string) => void;
    /** Re-fetch the connection status (called after saving credentials). */
    onRefreshStatus?: () => void;
}

type WaTool = 'chats' | 'compose' | 'broadcast' | 'campaigns' | 'templates' | 'connect';

const TOOLS: { id: WaTool; label: string; icon: string }[] = [
    { id: 'chats', label: 'Chats', icon: 'forum' },
    { id: 'compose', label: 'Compose', icon: 'edit_note' },
    { id: 'broadcast', label: 'Broadcast', icon: 'campaign' },
    { id: 'campaigns', label: 'Campaigns', icon: 'rocket_launch' },
    { id: 'templates', label: 'Templates', icon: 'description' },
    { id: 'connect', label: 'Connect', icon: 'settings' },
];

const firstName = (n: string) => n.trim().split(/\s+/)[0] || n;

/**
 * The store's reusable message templates, loaded once for the whole hub.
 * Backend-held (`/api/crm/templates`) so they follow the store, not the browser.
 */
const useStoreTemplates = () => {
    const [templates, setTemplates] = useState<WaTemplate[]>([]);
    useEffect(() => {
        let active = true;
        whatsappTemplates.list().then(list => { if (active) setTemplates(list); }).catch(() => { /* empty stands */ });
        return () => { active = false; };
    }, []);
    return { templates, setTemplates };
};

/**
 * The CRM WhatsApp workspace: one nav tab bundling every messaging tool —
 * live two-way Chats (the inbox), 1:1 New Message, multi-recipient Broadcast,
 * and reusable Templates. All sends go through {@link whatsappService} (premium
 * gating + the 24h-window rules are enforced by the backend).
 */
export const CrmWhatsApp: React.FC<CrmWhatsAppProps> = ({
    status, statusLoading, customers, storeName, canManage = false, intent, onUpgrade, onNotify, onRefreshStatus,
}) => {
    const [tool, setTool] = useState<WaTool>('chats');
    // Carries a template body from the Templates tool into the Compose tool.
    const [prefill, setPrefill] = useState<{ body: string; n: number } | null>(null);
    const { confirm } = useConfirm();
    const { templates, setTemplates } = useStoreTemplates();

    // Honour an incoming intent (e.g. "Re-engage" asking for a broadcast).
    useEffect(() => { if (intent) setTool(intent.tool); }, [intent?.n]);

    const ready = !!status?.entitled && !!status?.configured && !!status?.enabled;
    const phoneCustomers = useMemo(
        () => customers.filter(c => c.phone && c.phone.trim()).sort((a, b) => a.name.localeCompare(b.name)),
        [customers],
    );

    const goConnect = () => setTool('connect');
    // "Connected" used to be all a shop saw while every reply was dropped.
    const deaf = ready ? repliesProblem(status) : null;

    // ── Why a tool can't send right now (null = good to go) ───────────────────
    const blockReason: { tone: 'info' | 'warn'; text: string; cta?: () => void; ctaLabel?: string } | null = (() => {
        if (statusLoading && !status) return { tone: 'info', text: 'Checking your WhatsApp connection…' };
        if (status && !status.entitled) return { tone: 'warn', text: 'WhatsApp messaging is a premium add-on. Unlock it to message customers.', cta: onUpgrade, ctaLabel: 'Unlock' };
        if (status?.entitled && !status?.configured) return canManage
            ? { tone: 'warn', text: 'WhatsApp isn\'t connected yet. Add your Meta Cloud API credentials to start messaging.', cta: goConnect, ctaLabel: 'Connect' }
            : { tone: 'warn', text: 'WhatsApp isn\'t connected yet. Ask a store admin to connect it.' };
        if (status?.configured && !status?.enabled) return canManage
            ? { tone: 'warn', text: 'WhatsApp is connected but switched off. Turn it on to start messaging.', cta: goConnect, ctaLabel: 'Settings' }
            : { tone: 'warn', text: 'WhatsApp is connected but switched off. Ask a store admin to turn it on.' };
        return null;
    })();

    return (
        <main className="crm-main crm-section-fade crm-wa">
            <div className="crm-pagehead crm-wa-head">
                <div className="crm-wa-head__text">
                    <h1 className="crm-pagehead__title">Messaging</h1>
                    <p className="crm-pagehead__sub">Chat, send and broadcast to your customers on WhatsApp{status?.displayPhoneNumber ? ` · ${status.displayPhoneNumber}` : ''}.</p>
                </div>
                <span className={`crm-wa-status crm-wa-status--${deaf ? 'off' : ready ? 'on' : status?.entitled === false ? 'lock' : 'off'}`}>
                    <Icon name={deaf ? 'error' : ready ? 'check_circle' : status?.entitled === false ? 'lock' : 'error'} size={16} fill={1} />
                    <span className="crm-wa-status__label">{deaf ? 'Replies not working' : ready ? 'Connected' : status?.entitled === false ? 'Premium' : 'Not connected'}</span>
                </span>
            </div>

            <SubNav items={TOOLS} value={tool} onChange={setTool} ariaLabel="WhatsApp tools" />

            {/* Block banner (hidden on Chats — it shows its own state — and on Connect, which is where you fix it) */}
            {blockReason && tool !== 'chats' && tool !== 'connect' && (
                <div className={`crm-channel-note crm-channel-note--${blockReason.tone} crm-wa-banner`}>
                    <Icon name={blockReason.tone === 'warn' ? 'warning' : 'info'} size={16} fill={1} />
                    <span>{blockReason.text}</span>
                    {blockReason.cta && <button type="button" className="crm-link" onClick={blockReason.cta}>{blockReason.ctaLabel}</button>}
                </div>
            )}

            {deaf && tool !== 'connect' && (
                <div className="crm-channel-note crm-channel-note--warn crm-wa-banner" role="alert">
                    <Icon name="warning" size={16} fill={1} />
                    <span>{deaf}{canManage ? '' : ' Ask a store admin to fix it.'}</span>
                    {canManage && <button type="button" className="crm-link" onClick={goConnect}>Fix it</button>}
                </div>
            )}

            {tool === 'chats' && (
                <CrmInbox
                    status={status}
                    statusLoading={statusLoading}
                    onUpgrade={onUpgrade}
                    onNotify={onNotify}
                    onConnect={canManage ? goConnect : undefined}
                    embedded
                />
            )}

            {tool === 'compose' && (
                <ComposeTool
                    customers={phoneCustomers}
                    templates={templates}
                    storeName={storeName}
                    canSend={ready}
                    repliesWork={!deaf}
                    prefill={prefill}
                    onNotify={onNotify}
                />
            )}

            {tool === 'broadcast' && (
                <BroadcastTool
                    customers={phoneCustomers}
                    templates={templates}
                    storeName={storeName}
                    canSend={ready}
                    preselect={intent?.tool === 'broadcast' ? intent : null}
                    confirm={confirm}
                    onNotify={onNotify}
                />
            )}

            {tool === 'campaigns' && (
                <CrmWhatsAppCampaigns
                    status={status}
                    canManage={canManage}
                    confirm={confirm}
                    onNotify={onNotify}
                />
            )}

            {tool === 'templates' && (
                <TemplatesTool
                    templates={templates}
                    setTemplates={setTemplates}
                    storeName={storeName}
                    canManage={canManage}
                    confirm={confirm}
                    onUse={(t) => { setPrefill(p => ({ body: t.body, n: (p?.n || 0) + 1 })); setTool('compose'); }}
                    onNotify={onNotify}
                />
            )}

            {tool === 'connect' && (
                <CrmWhatsAppConnect
                    status={status}
                    canManage={canManage}
                    onNotify={onNotify}
                    onSaved={onRefreshStatus}
                />
            )}

        </main>
    );
};

// ── Shared composer (template chips + textarea + [Name] insert) ───────────────

const Composer: React.FC<{
    value: string;
    onChange: (v: string) => void;
    templates: WaTemplate[];
    placeholder?: string;
}> = ({ value, onChange, templates, placeholder }) => {
    const ref = useRef<HTMLTextAreaElement>(null);

    const insertToken = (token: string) => {
        const el = ref.current;
        if (!el) { onChange(value + token); return; }
        const start = el.selectionStart ?? value.length;
        const end = el.selectionEnd ?? value.length;
        onChange(value.slice(0, start) + token + value.slice(end));
        requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = start + token.length; });
    };

    return (
        <div>
            {templates.length > 0 && (
                <div className="crm-templates" style={{ marginBottom: 12 }}>
                    {templates.map(t => (
                        <button key={t.id} type="button" onClick={() => onChange(t.body)} title="Insert this template">{t.label}</button>
                    ))}
                </div>
            )}
            <div className="crm-composer">
                <div className="crm-composer__head">
                    <span className="crm-composer__cap">Message</span>
                    <button type="button" className="crm-link" onClick={() => insertToken('[Name]')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Icon name="add_circle" size={18} /> Personalize with [Name]
                    </button>
                </div>
                <textarea ref={ref} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder || 'Type your message…'} />
                <div className="crm-composer__foot">
                    <span className="crm-composer__cap">[Name] and [Store] are filled in for each recipient.</span>
                </div>
            </div>
        </div>
    );
};

// ── New Message (1:1) ─────────────────────────────────────────────────────────

const ComposeTool: React.FC<{
    customers: Customer[];
    templates: WaTemplate[];
    storeName?: string;
    canSend: boolean;
    /** False while customers' replies are turned away, so who wrote is unknown. */
    repliesWork: boolean;
    prefill?: { body: string; n: number } | null;
    onNotify: (m: string) => void;
}> = ({ customers, templates, storeName, canSend, repliesWork, prefill, onNotify }) => {
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);

    // Seed the body when a template is sent over from the Templates tool.
    useEffect(() => { if (prefill?.body) setBody(prefill.body); }, [prefill?.n]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return q ? customers.filter(c => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q)) : customers;
    }, [customers, search]);

    const selected = customers.find(c => c.id === selectedId) || null;
    const windowOpen = useReplyWindows(canSend && repliesWork);
    const [choice, setChoice] = useState<TemplateChoice | null>(null);
    const needsTemplate = !!selected && !!windowOpen && !windowOpen(selected.phone);
    const complete = needsTemplate ? !!choice : !!body.trim();
    const preview = selected ? applyTemplate(body, { name: firstName(selected.name), store: storeName }) : body;

    const send = async () => {
        if (!selected || !selected.phone || !complete || sending) return;
        setSending(true);
        try {
            const message = applyTemplate(body, { name: firstName(selected.name), store: storeName });
            const res = await whatsappService.send({ to: selected.phone, customerId: selected.id, ...(needsTemplate && choice ? { template: choice } : { message }) });
            if (res.success) { onNotify(`WhatsApp sent to ${selected.name}.`); setBody(''); }
            else onNotify(`Not delivered: ${res.status || res.message || 'failed'}.`);
        } catch (e: any) {
            onNotify(e?.message || 'Failed to send WhatsApp message.');
        } finally {
            setSending(false);
        }
    };

    if (customers.length === 0) {
        return <div className="crm-card crm-card--pad"><div className="crm-inbox__hint">No customers have a phone number on file yet. Add a phone to a customer to message them on WhatsApp.</div></div>;
    }

    return (
        <div className="crm-wa-compose">
            <div className="crm-wa-pickwrap">
                <div className="crm-inbox__search">
                    <Icon name="search" size={20} />
                    <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customers" aria-label="Search customers" />
                </div>
                <div className="crm-wa-picker">
                    {filtered.length === 0 ? (
                        <div className="crm-inbox__hint">No customers match your search.</div>
                    ) : filtered.map(c => (
                        <button key={c.id} type="button" className={`crm-wa-pick${selectedId === c.id ? ' is-active' : ''}`} onClick={() => setSelectedId(c.id)}>
                            <Avatar name={c.name} size={40} />
                            <span className="crm-wa-pick__main">
                                <span className="crm-wa-pick__name">{c.name}</span>
                                <span className="crm-wa-pick__sub">{c.phone}</span>
                            </span>
                            {selectedId === c.id && <Icon name="check_circle" size={20} fill={1} />}
                        </button>
                    ))}
                </div>
            </div>

            <div className="crm-wa-pane">
                {needsTemplate ? (
                    <>
                        <div className="crm-channel-note crm-channel-note--info" style={{ marginBottom: 12 }}>
                            <Icon name="info" size={16} fill={1} />
                            <span>{firstName(selected.name)} hasn't written to you in the last 24 hours, so WhatsApp only delivers an approved template. Once they answer, you can write freely.</span>
                        </div>
                        <WaTemplatePicker key={selected.id} onChange={setChoice} firstValue={firstName(selected.name)} />
                    </>
                ) : <Composer value={body} onChange={setBody} templates={templates} />}
                {!needsTemplate && selected && body.trim() && (
                    <div className="crm-wa-preview">
                        <span className="crm-wa-preview__cap">Preview to {selected.name}</span>
                        <p>{preview}</p>
                    </div>
                )}
                <button
                    type="button"
                    className="crm-btn crm-btn--filled crm-btn--block"
                    disabled={!selected || !complete || !canSend || sending}
                    style={{ padding: 14, marginTop: 14, opacity: (!selected || !complete || !canSend || sending) ? 0.5 : 1 }}
                    onClick={send}
                >
                    {sending ? 'Sending…' : selected ? `Send to ${selected.name}` : 'Select a customer'} <Icon name="send" size={20} />
                </button>
            </div>
        </div>
    );
};

// ── Broadcast (1:many) ────────────────────────────────────────────────────────

const BroadcastTool: React.FC<{
    customers: Customer[];
    templates: WaTemplate[];
    storeName?: string;
    canSend: boolean;
    /** A selection handed over from another screen (e.g. the at-risk cohort). */
    preselect?: { customerIds: string[]; n: number } | null;
    confirm: (o: { title: string; message: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
    onNotify: (m: string) => void;
}> = ({ customers: everyone, templates, storeName, canSend, preselect, confirm, onNotify }) => {
    // A broadcast is an offer, so it goes only to people who agreed to them.
    const customers = useMemo(() => everyone.filter(c => c.marketingOptIn), [everyone]);
    const leftOut = everyone.length - customers.length;
    const [mode, setMode] = useState<'text' | 'template'>('text');
    const [choice, setChoice] = useState<TemplateChoice | null>(null);
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [body, setBody] = useState('');
    const [progress, setProgress] = useState<{ done: number; sent: number; total: number } | null>(null);

    // Apply a handed-over selection, keeping only customers we can reach.
    useEffect(() => {
        if (!preselect) return;
        const reachable = new Set(customers.map(c => c.id));
        setSelected(new Set(preselect.customerIds.filter(id => reachable.has(id))));
        // Handed over because they have been away for weeks, and WhatsApp
        // delivers only an approved template to someone who has not written.
        setMode('template');
    }, [preselect?.n]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return q ? customers.filter(c => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q)) : customers;
    }, [customers, search]);

    const toggle = (id: string) => setSelected(prev => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
    });
    const allSelected = filtered.length > 0 && filtered.every(c => selected.has(c.id));
    const toggleAll = () => setSelected(prev => {
        const next = new Set(prev);
        if (allSelected) filtered.forEach(c => next.delete(c.id));
        else filtered.forEach(c => next.add(c.id));
        return next;
    });

    const recipients = useMemo(() => customers.filter(c => selected.has(c.id)), [customers, selected]);

    const ready = mode === 'template' ? !!choice : !!body.trim();

    const send = async () => {
        if (recipients.length === 0 || !ready) return;
        const ok = await confirm({
            title: `Send to ${recipients.length} customer${recipients.length === 1 ? '' : 's'}?`,
            message: mode === 'template'
                ? `Each recipient gets your approved template "${choice?.name}" on WhatsApp.`
                : 'Each recipient gets a personalized copy on WhatsApp. Customers who have not written to you in the last 24 hours will be left out; use a template to reach them.',
            confirmLabel: `Send ${recipients.length}`,
        });
        if (!ok) return;

        setProgress({ done: 0, sent: 0, total: recipients.length });
        let done = 0, sent = 0;
        const reasons = new Map<string, number>();
        for (const c of recipients) {
            try {
                const fill = (text: string) => applyTemplate(text, { name: firstName(c.name), store: storeName });
                const res = await whatsappService.send({
                    to: c.phone!, customerId: c.id, marketing: true,
                    ...(mode === 'template' && choice
                        ? { template: { ...choice, params: choice.params.map(fill) } }
                        : { message: fill(body) }),
                });
                if (res.success) sent++;
            } catch (e: any) {
                const why = e?.message || 'WhatsApp refused the message.';
                reasons.set(why, (reasons.get(why) || 0) + 1);
            }
            done++;
            setProgress({ done, sent, total: recipients.length });
        }
        const failed = done - sent;
        const why = [...reasons].sort((a, b) => b[1] - a[1])[0]?.[0];
        onNotify(`Broadcast finished: ${sent} sent${failed ? `, ${failed} not sent. ${why || ''}` : '.'}`.trim());
        setProgress(null);
        setSelected(new Set());
        setBody('');
    };

    if (customers.length === 0) {
        return <div className="crm-card crm-card--pad"><div className="crm-inbox__hint">{leftOut > 0
            ? 'No customer has agreed to hear about offers yet. Ask them, then open the customer, choose Edit and tick "Agreed to hear about offers".'
            : 'No customers have a phone number on file yet.'}</div></div>;
    }

    return (
        <div className="crm-wa-compose">
            <div className="crm-wa-pickwrap">
                <div className="crm-inbox__search">
                    <Icon name="search" size={20} />
                    <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customers" aria-label="Search customers" />
                </div>
                <div className="crm-wa-pickbar">
                    <button type="button" className="crm-link" onClick={toggleAll}>
                        {allSelected ? 'Clear' : 'Select all'}{filtered.length ? ` (${filtered.length})` : ''}
                    </button>
                    <span className="crm-wa-pickbar__count">{selected.size} selected</span>
                </div>
                {leftOut > 0 && <span className="crm-wa-hint" style={{ display: 'block', padding: '8px 14px' }}>{leftOut} not shown because they have not agreed to hear about offers.</span>}
                <div className="crm-wa-picker">
                    {filtered.length === 0 ? (
                        <div className="crm-inbox__hint">No customers match your search.</div>
                    ) : filtered.map(c => {
                        const on = selected.has(c.id);
                        return (
                            <button key={c.id} type="button" className={`crm-wa-pick${on ? ' is-active' : ''}`} onClick={() => toggle(c.id)}>
                                <span className={`crm-wa-check${on ? ' is-on' : ''}`}>{on && <Icon name="check" size={14} fill={1} />}</span>
                                <Avatar name={c.name} size={36} />
                                <span className="crm-wa-pick__main">
                                    <span className="crm-wa-pick__name">{c.name}</span>
                                    <span className="crm-wa-pick__sub">{c.phone}</span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="crm-wa-pane">
                <div className="crm-field">
                    <div className="crm-channel">
                        <button type="button" aria-pressed={mode === 'text'} className={mode === 'text' ? 'is-active' : ''} onClick={() => setMode('text')}>Text</button>
                        <button type="button" aria-pressed={mode === 'template'} className={mode === 'template' ? 'is-active' : ''} onClick={() => setMode('template')}>Approved template</button>
                    </div>
                    <span className="crm-wa-hint">
                        {mode === 'text'
                            ? 'Reaches only customers who wrote to you in the last 24 hours.'
                            : 'Reaches customers at any time.'}
                    </span>
                </div>
                {mode === 'text' ? (
                    <Composer value={body} onChange={setBody} templates={templates} placeholder="Write your broadcast…" />
                ) : (
                    <>
                        <WaTemplatePicker onChange={setChoice} firstValue="[Name]" hint="[Name] and [Store] are filled in for each recipient." />
                    </>
                )}
                {progress && (
                    <div className="crm-wa-progress">
                        <div className="crm-wa-progress__bar"><div className="crm-wa-progress__fill" style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} /></div>
                        <span>Sending {progress.done} / {progress.total} · {progress.sent} sent</span>
                    </div>
                )}
                <button
                    type="button"
                    className="crm-btn crm-btn--filled crm-btn--block"
                    disabled={recipients.length === 0 || !ready || !canSend || !!progress}
                    style={{ padding: 14, marginTop: 14, opacity: (recipients.length === 0 || !ready || !canSend || !!progress) ? 0.5 : 1 }}
                    onClick={send}
                >
                    {progress ? 'Sending…' : `Send to ${recipients.length} recipient${recipients.length === 1 ? '' : 's'}`} <Icon name="campaign" size={20} fill={1} />
                </button>
            </div>
        </div>
    );
};

// ── Templates manager ─────────────────────────────────────────────────────────

const TemplatesTool: React.FC<{
    templates: WaTemplate[];
    setTemplates: React.Dispatch<React.SetStateAction<WaTemplate[]>>;
    storeName?: string;
    canManage: boolean;
    confirm: (o: { title: string; message: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
    onUse: (t: WaTemplate) => void;
    onNotify: (m: string) => void;
}> = ({ templates, setTemplates, storeName, canManage, confirm, onUse, onNotify }) => {
    // `id: ''` marks a template that doesn't exist on the server yet.
    const [editing, setEditing] = useState<WaTemplate | null>(null);
    const [busy, setBusy] = useState(false);
    const [metaDraft, setMetaDraft] = useState<MetaDraft | null>(null);

    const startAdd = () => setEditing({ id: '', label: '', body: '' });
    const startEdit = (t: WaTemplate) => setEditing({ ...t });

    const byLabel = (a: WaTemplate, b: WaTemplate) => a.label.localeCompare(b.label);

    const saveEditing = async () => {
        if (!editing || busy) return;
        const label = editing.label.trim();
        const body = editing.body.trim();
        if (!label || !body) { onNotify('Give the template a name and a message.'); return; }
        setBusy(true);
        try {
            if (editing.id) {
                const saved = await whatsappTemplates.update(editing.id, label, body);
                setTemplates(prev => prev.map(t => (t.id === saved.id ? saved : t)).sort(byLabel));
            } else {
                const created = await whatsappTemplates.create(label, body);
                setTemplates(prev => [...prev, created].sort(byLabel));
            }
            setEditing(null);
            onNotify('Template saved.');
        } catch (e: any) {
            onNotify(e?.message || 'Could not save the template.');
        } finally {
            setBusy(false);
        }
    };

    const remove = async (t: WaTemplate) => {
        const ok = await confirm({ title: `Delete "${t.label}"?`, message: 'This removes the template for this store.', confirmLabel: 'Delete', danger: true });
        if (!ok) return;
        try {
            await whatsappTemplates.remove(t.id);
            setTemplates(prev => prev.filter(x => x.id !== t.id));
            onNotify('Template deleted.');
        } catch (e: any) {
            onNotify(e?.message || 'Could not delete the template.');
        }
    };

    return (
        <div>
            <MetaTemplates canManage={canManage} storeName={storeName} draft={metaDraft} setDraft={setMetaDraft} onNotify={onNotify} />
            <div className="crm-wa-tplbar">
                <div>
                    <h2 className="crm-wa-tpl__name" style={{ margin: 0 }}>Saved messages</h2>
                    <p className="crm-panel__sub" style={{ margin: 0 }}>Quick wording for customers who wrote in the last 24 hours. Use <code>[Name]</code> and <code>[Store]</code> to personalize.</p>
                </div>
                <button type="button" className="crm-btn" onClick={startAdd}><Icon name="add" size={18} /> New saved message</button>
            </div>

            {editing && (
                <div className="crm-card crm-card--pad crm-wa-tpledit">
                    <div className="crm-field">
                        <span className="crm-field__label">Name</span>
                        <input className="crm-input" type="text" value={editing.label} onChange={e => setEditing({ ...editing, label: e.target.value })} placeholder="e.g. Order ready" />
                    </div>
                    <div className="crm-field">
                        <span className="crm-field__label">Message</span>
                        <textarea className="crm-input" rows={3} value={editing.body} onChange={e => setEditing({ ...editing, body: e.target.value })} placeholder="Hi [Name], …" />
                    </div>
                    <div className="crm-wa-tpledit__foot">
                        <button type="button" className="crm-btn crm-btn--ghost" onClick={() => setEditing(null)}>Cancel</button>
                        <button type="button" className="crm-btn crm-btn--filled" disabled={busy} onClick={saveEditing}><Icon name="check" size={18} /> {busy ? 'Saving…' : 'Save'}</button>
                    </div>
                </div>
            )}

            <div className="crm-wa-tpls">
                {templates.map(t => (
                    <div key={t.id} className="crm-wa-tpl">
                        <div className="crm-wa-tpl__head">
                            <span className="crm-wa-tpl__name">{t.label}</span>
                            <div className="crm-wa-tpl__actions">
                                {canManage && <button type="button" className="crm-iconbtn" aria-label="Send for approval" title="Send to WhatsApp for approval"
                                    onClick={() => { setMetaDraft({ name: t.label, body: t.body }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon name="verified" size={18} /></button>}
                                <button type="button" className="crm-iconbtn" aria-label="Use" title="Use in New Message" onClick={() => onUse(t)}><Icon name="send" size={18} /></button>
                                <button type="button" className="crm-iconbtn" aria-label="Edit" title="Edit" onClick={() => startEdit(t)}><Icon name="edit" size={18} /></button>
                                <button type="button" className="crm-iconbtn" aria-label="Delete" title="Delete" onClick={() => remove(t)}><Icon name="delete" size={18} /></button>
                            </div>
                        </div>
                        <p className="crm-wa-tpl__body">{t.body}</p>
                    </div>
                ))}
                {templates.length === 0 && <div className="crm-inbox__hint">No templates yet. Add one to reuse it when messaging.</div>}
            </div>
        </div>
    );
};

export default CrmWhatsApp;
