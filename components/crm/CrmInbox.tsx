import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StoreSettings, WhatsAppConversation, WhatsAppMessage } from '../../types';
import { Icon, Avatar } from './CrmBits';
import { parseApiDate } from './crmModel';
import { whatsappService, WhatsAppStatus } from '../../services/whatsappService';

interface CrmInboxProps {
    status: WhatsAppStatus | null;
    statusLoading: boolean;
    storeSettings?: StoreSettings | null;
    onUpgrade: () => void;
    onNotify: (msg: string) => void;
    /** Rendered inside the WhatsApp hub — drop the page <main> wrapper + header. */
    embedded?: boolean;
    /** When provided (store admins), the "not connected" card offers a Connect shortcut. */
    onConnect?: () => void;
}

const DAY = 86400000;

const clock = (iso?: string | null) => {
    const d = parseApiDate(iso);
    return d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
};

/** WhatsApp's own chat-list stamp: time today, "Yesterday", then the date. */
const listStamp = (iso?: string | null) => {
    const d = parseApiDate(iso);
    if (!d) return '';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const at = new Date(d); at.setHours(0, 0, 0, 0);
    const days = Math.round((today.getTime() - at.getTime()) / DAY);
    if (days <= 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (days === 1) return 'Yesterday';
    if (days < 7) return d.toLocaleDateString([], { weekday: 'short' });
    return d.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
};

/** The divider WhatsApp puts above the first message of each day. */
const dayLabel = (iso?: string | null) => {
    const d = parseApiDate(iso);
    if (!d) return '';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const at = new Date(d); at.setHours(0, 0, 0, 0);
    const days = Math.round((today.getTime() - at.getTime()) / DAY);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return d.toLocaleDateString([], { weekday: 'long' });
    return d.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
};

/** Hours left in WhatsApp's 24h service window, or null when it is shut. */
const windowHoursLeft = (lastInboundAt?: string | null): number | null => {
    const d = parseApiDate(lastInboundAt);
    if (!d) return null;
    const left = (d.getTime() + DAY - Date.now()) / 3600000;
    return left > 0 ? left : null;
};

/**
 * Run `load` now and every `ms` while the tab is visible. A hidden tab stops
 * fetching (a shop leaves the inbox open all day); coming back refreshes at
 * once instead of waiting out the interval.
 */
const useVisiblePolling = (load: () => void, ms: number, enabled: boolean) => {
    useEffect(() => {
        if (!enabled) return;
        let timer: ReturnType<typeof setInterval> | null = null;
        const start = () => { if (!timer) timer = setInterval(load, ms); };
        const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
        const onVis = () => { if (document.hidden) stop(); else { load(); start(); } };
        load();
        if (!document.hidden) start();
        document.addEventListener('visibilitychange', onVis);
        return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
    }, [load, ms, enabled]);
};

type TemplateDraft = { name: string; language: string; params: string[] };
const TEMPLATE_KEY = 'sp.wa.lastTemplate';
const readLastTemplate = (): TemplateDraft => {
    try {
        const t = JSON.parse(localStorage.getItem(TEMPLATE_KEY) || 'null');
        if (t && typeof t.name === 'string') return { name: t.name, language: t.language || 'en_US', params: [] };
    } catch { /* ignore */ }
    return { name: '', language: 'en_US', params: [] };
};

/** The tick a sent message wears, exactly as WhatsApp reads it. */
const Ticks: React.FC<{ status?: WhatsAppMessage['status'] }> = ({ status }) => {
    if (status === 'failed') return <Icon name="error" size={14} fill={1} />;
    if (status === 'read') return <Icon name="done_all" size={15} />;
    if (status === 'delivered') return <Icon name="done_all" size={15} />;
    return <Icon name="check" size={15} />;
};

/**
 * Two-way WhatsApp inbox living inside the CRM — laid out the way WhatsApp
 * itself is, because every shopkeeper already knows that screen: chat list on
 * the left with the last line and an unread badge, a patterned thread on the
 * right with day dividers, green outgoing bubbles with tails, and ticks that
 * mean what they mean in WhatsApp.
 *
 * Two things the real app cannot show, and a shop needs:
 *   • a failed message stays in the thread, in red, with Meta's reason and a
 *     Retry — the old inbox dropped it and left a toast behind;
 *   • the 24-hour service window is on screen as a countdown, because a
 *     free-form reply sent after it is accepted by Meta and never delivered.
 *
 * Conversations poll every 10s; the open thread every 4s, so inbound replies
 * (delivered by the backend webhook) surface without a manual refresh.
 */
export const CrmInbox: React.FC<CrmInboxProps> = ({ status, statusLoading, onUpgrade, onNotify, embedded, onConnect }) => {
    const ready = !!status?.entitled && !!status?.configured && !!status?.enabled;

    const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
    const [loadingConvos, setLoadingConvos] = useState(true);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [search, setSearch] = useState('');

    const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
    const [loadingMsgs, setLoadingMsgs] = useState(false);
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [tplDraft, setTplDraft] = useState<TemplateDraft>(readLastTemplate);
    const threadRef = useRef<HTMLDivElement>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    // ── Conversation polling ──────────────────────────────────────────────────
    const loadConversations = useCallback(async () => {
        const data = await whatsappService.getConversations();
        return Array.isArray(data) ? data : [];
    }, []);

    const activeRef = useRef(true);
    useEffect(() => { activeRef.current = true; return () => { activeRef.current = false; }; }, []);

    const pollConversations = useCallback(async () => {
        try {
            const data = await loadConversations();
            if (activeRef.current) setConversations(data);
        } catch {
            /* transient — keep last good list */
        } finally {
            if (activeRef.current) setLoadingConvos(false);
        }
    }, [loadConversations]);
    useEffect(() => { if (!ready) setLoadingConvos(false); }, [ready]);
    useVisiblePolling(pollConversations, 10000, ready);

    // ── Message polling for the open thread ───────────────────────────────────
    // A response for a thread the user has already left must not land.
    const selectedRef = useRef<string | null>(null);
    selectedRef.current = selectedId;
    useEffect(() => {
        setMessages([]);
        if (ready && selectedId) setLoadingMsgs(true);
    }, [ready, selectedId]);
    const pollMessages = useCallback(async () => {
        const id = selectedId;
        if (!id) return;
        try {
            const data = await whatsappService.getMessages(id);
            if (activeRef.current && selectedRef.current === id) setMessages(Array.isArray(data) ? data : []);
        } catch {
            /* transient */
        } finally {
            if (activeRef.current && selectedRef.current === id) setLoadingMsgs(false);
        }
    }, [selectedId]);
    useVisiblePolling(pollMessages, 4000, ready && !!selectedId);

    // Jump to the newest message, as a chat app does.
    useEffect(() => {
        const el = threadRef.current;
        if (el) el.scrollTop = el.scrollHeight;
        else endRef.current?.scrollIntoView();
    }, [messages, selectedId]);

    const selected = useMemo(() => conversations.find(c => c.id === selectedId) || null, [conversations, selectedId]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return conversations;
        return conversations.filter(c =>
            c.customer_name?.toLowerCase().includes(q)
            || c.customer_phone?.toLowerCase().includes(q)
            || c.last_message?.toLowerCase().includes(q));
    }, [conversations, search]);

    // Day dividers, computed once per thread render.
    const dated = useMemo(() => {
        let previous = '';
        return messages.map(m => {
            const label = dayLabel(m.created_at);
            const first = label !== previous;
            previous = label;
            return { message: m, dayLabel: first ? label : null };
        });
    }, [messages]);

    const hoursLeft = windowHoursLeft(selected?.last_inbound_at);
    // The window is only a worry once the customer has written at least once;
    // a thread we opened ourselves is a first contact, not a late reply.
    const windowShut = !!selected?.last_inbound_at && hoursLeft === null;

    const send = async (text: string, template?: TemplateDraft) => {
        const content = template
            ? `[Template: ${template.name}]${template.params.length ? ' ' + template.params.join(' · ') : ''}`
            : text.trim();
        if (!content || !selectedId || sending) return;
        setSending(true);
        // Optimistic echo so the reply appears instantly.
        const optimistic: WhatsAppMessage = {
            id: `temp-${Date.now()}`,
            conversation_id: selectedId,
            store_id: selected?.store_id || '',
            direction: 'outbound',
            message_type: template ? 'template' : 'text',
            content,
            status: 'sent',
            is_ai_generated: false,
            created_at: new Date().toISOString(),
        };
        setMessages(prev => [...prev, optimistic]);
        if (!template) setDraft('');
        try {
            await whatsappService.reply(template
                ? { conversationId: selectedId, template }
                : { conversationId: selectedId, content });
            if (template) {
                try { localStorage.setItem(TEMPLATE_KEY, JSON.stringify({ name: template.name, language: template.language })); } catch { /* ignore */ }
                setTplDraft(d => ({ ...d, params: [] }));
            }
            const data = await whatsappService.getMessages(selectedId);
            setMessages(Array.isArray(data) ? data : []);
            loadConversations().then(setConversations).catch(() => { /* list refreshes on its own */ });
        } catch (err: any) {
            // The server files the rejected message as failed, so re-reading
            // the thread shows it in place with Meta's reason attached.
            try {
                const data = await whatsappService.getMessages(selectedId);
                setMessages(Array.isArray(data) ? data : []);
            } catch {
                setMessages(prev => prev.filter(m => m.id !== optimistic.id));
            }
            onNotify(err?.message || 'Could not send the WhatsApp message.');
        } finally {
            setSending(false);
            if (!template) inputRef.current?.focus();
        }
    };

    const tplValid = /^[a-z0-9_]+$/.test(tplDraft.name.trim()) && tplDraft.params.every(v => v.trim());
    const sendTemplate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!tplValid) return;
        void send('', { name: tplDraft.name.trim(), language: tplDraft.language.trim() || 'en_US', params: tplDraft.params.map(v => v.trim()) });
    };

    const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); void send(draft); };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(draft); }
    };

    // ── Gated / empty states ──────────────────────────────────────────────────
    let body: React.ReactNode;
    if (statusLoading && !status) {
        body = (
            <div className="crm-card crm-card--pad">
                <div className="crm-inbox__hint">Checking your WhatsApp connection…</div>
            </div>
        );
    } else if (!statusLoading && status && !status.entitled) {
        body = (
            <div className="crm-card crm-card--pad">
                <div className="crm-empty" style={{ padding: '48px 16px' }}>
                    <Icon name="lock" size={40} />
                    <p className="crm-empty__title">WhatsApp is a premium add-on</p>
                    <p className="crm-empty__text">Chat with customers on WhatsApp Business — receive their messages and reply right here in the CRM.</p>
                    <button type="button" className="crm-btn crm-btn--primary" onClick={onUpgrade} style={{ marginTop: 8 }}>
                        <Icon name="bolt" size={18} fill={1} /> Unlock WhatsApp
                    </button>
                </div>
            </div>
        );
    } else if (!statusLoading && status?.entitled && !status?.configured) {
        body = (
            <div className="crm-card crm-card--pad">
                <div className="crm-empty" style={{ padding: '48px 16px' }}>
                    <Icon name="link_off" size={40} />
                    <p className="crm-empty__title">WhatsApp isn't connected yet</p>
                    <p className="crm-empty__text">
                        {onConnect
                            ? 'Add your Meta Cloud API credentials to start receiving and replying to customer chats here.'
                            : 'Ask a store admin to add the Meta Cloud API credentials, then your conversations will appear here.'}
                    </p>
                    {onConnect && (
                        <button type="button" className="crm-btn crm-btn--primary" onClick={onConnect} style={{ marginTop: 8 }}>
                            <Icon name="link" size={18} /> Connect WhatsApp
                        </button>
                    )}
                </div>
            </div>
        );
    } else {
        body = (
            <div className={`crm-inbox crm-wachat${selectedId ? ' crm-inbox--chatting' : ''}`}>
                {/* ── Chat list ─────────────────────────────────────────────── */}
                <aside className="crm-inbox__list">
                    <div className="crm-wachat__listhead">
                        <span className="crm-wachat__listtitle">Chats</span>
                        {status?.displayPhoneNumber && (
                            <span className="crm-wachat__listnum" title="Your WhatsApp Business number">{status.displayPhoneNumber}</span>
                        )}
                    </div>
                    <div className="crm-inbox__search">
                        <Icon name="search" size={20} />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search or start a new chat"
                            aria-label="Search conversations"
                        />
                        {search && (
                            <button type="button" className="crm-wachat__clear" aria-label="Clear search" onClick={() => setSearch('')}>
                                <Icon name="close" size={18} />
                            </button>
                        )}
                    </div>
                    <div className="crm-inbox__convos">
                        {loadingConvos ? (
                            <div className="crm-inbox__hint">Loading conversations…</div>
                        ) : filtered.length === 0 ? (
                            <div className="crm-inbox__hint">
                                {search ? 'No chats match your search.' : 'No conversations yet. Messages from customers will show up here.'}
                            </div>
                        ) : filtered.map(c => {
                            const unread = c.unread_count ?? c.unreadCount ?? 0;
                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    className={`crm-inbox__convo${selectedId === c.id ? ' is-active' : ''}`}
                                    onClick={() => setSelectedId(c.id)}
                                >
                                    <Avatar name={c.customer_name || c.customer_phone} size={46} />
                                    <span className="crm-inbox__convo-main">
                                        <span className="crm-inbox__convo-top">
                                            <span className="crm-inbox__convo-name">{c.customer_name || c.customer_phone}</span>
                                            <span className={`crm-inbox__convo-time${unread > 0 ? ' is-unread' : ''}`}>{listStamp(c.last_message_at)}</span>
                                        </span>
                                        <span className="crm-inbox__convo-sub">
                                            <span className="crm-wachat__preview">
                                                {c.last_direction === 'outbound' && (
                                                    <span className={`crm-wachat__previewtick crm-wachat__tick--${c.last_status || 'sent'}`}>
                                                        <Ticks status={c.last_status || 'sent'} />
                                                    </span>
                                                )}
                                                {c.last_message || c.customer_phone}
                                            </span>
                                            {unread > 0
                                                ? <span className="crm-wachat__badge">{unread > 99 ? '99+' : unread}</span>
                                                : c.status === 'active' && <span className="crm-inbox__dot" aria-label="Active" />}
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </aside>

                {/* ── Thread ────────────────────────────────────────────────── */}
                <section className="crm-inbox__chat">
                    {!selected ? (
                        <div className="crm-inbox__placeholder">
                            <span className="crm-inbox__placeholder-icon"><Icon name="forum" size={32} fill={1} /></span>
                            <p>Select a chat to read it and reply</p>
                            <p className="crm-wachat__placeholder-sub">
                                Your customers' WhatsApp messages land here. Replies go out from your business number.
                            </p>
                        </div>
                    ) : (
                        <>
                            <header className="crm-inbox__chat-head">
                                <button type="button" className="crm-iconbtn crm-inbox__back" aria-label="Back to chats" onClick={() => setSelectedId(null)}>
                                    <Icon name="arrow_back" />
                                </button>
                                <Avatar name={selected.customer_name || selected.customer_phone} size={40} />
                                <div className="crm-inbox__chat-id">
                                    <span className="crm-inbox__chat-name">{selected.customer_name || selected.customer_phone}</span>
                                    <span className="crm-inbox__chat-sub">
                                        {selected.customer_phone}
                                        {selected.last_inbound_at && ` · last wrote ${listStamp(selected.last_inbound_at)}`}
                                    </span>
                                </div>
                                <span className="crm-inbox__chip"><Icon name="chat" size={14} fill={1} /> WhatsApp</span>
                            </header>

                            <div className="crm-wachat__thread crm-inbox__thread" ref={threadRef}>
                                {loadingMsgs && messages.length === 0 ? (
                                    <div className="crm-inbox__hint">Loading messages…</div>
                                ) : messages.length === 0 ? (
                                    <div className="crm-inbox__hint">No messages in this chat yet. Say hello.</div>
                                ) : dated.map(({ message: m, dayLabel: label }) => (
                                    <React.Fragment key={m.id}>
                                        {label && <div className="crm-wachat__day"><span>{label}</span></div>}
                                        <div className={`crm-bubble crm-bubble--${m.direction}${m.status === 'failed' ? ' crm-bubble--failed' : ''}`}>
                                            <p className="crm-bubble__text">{m.content}</p>
                                            {m.direction === 'outbound' && m.status === 'failed' && (
                                                <p className="crm-bubble__error">
                                                    <Icon name="error" size={14} fill={1} />
                                                    <span>{m.error_message || 'Not delivered.'}</span>
                                                </p>
                                            )}
                                            <span className="crm-bubble__meta">
                                                {m.is_ai_generated && <><Icon name="auto_awesome" size={12} fill={1} /> AI · </>}
                                                {clock(m.created_at)}
                                                {m.direction === 'outbound' && (
                                                    <span className={`crm-wachat__tick crm-wachat__tick--${m.status || 'sent'}`}>
                                                        <Ticks status={m.status} />
                                                    </span>
                                                )}
                                            </span>
                                            {m.direction === 'outbound' && m.status === 'failed' && m.message_type !== 'template' && !windowShut && (
                                                <button
                                                    type="button"
                                                    className="crm-bubble__retry"
                                                    onClick={() => void send(m.content)}
                                                    disabled={sending}
                                                >
                                                    <Icon name="refresh" size={14} /> Try again
                                                </button>
                                            )}
                                        </div>
                                    </React.Fragment>
                                ))}
                                <div ref={endRef} />
                            </div>

                            {/* WhatsApp only delivers a free-form reply within 24h of the
                                customer's last message; after that Meta accepts the send
                                and never delivers it, so say so before they type. */}
                            {windowShut ? (
                                <form className="crm-wachat__tpl" onSubmit={sendTemplate}>
                                    <div className="crm-wachat__window crm-wachat__window--shut">
                                        <Icon name="schedule" size={16} fill={1} />
                                        <span>
                                            It's been over 24 hours since {selected.customer_name?.split(' ')[0] || 'this customer'} last wrote,
                                            so WhatsApp won't deliver a plain reply. Send an approved template instead — once they answer, you can chat freely again.
                                        </span>
                                    </div>
                                    <div className="crm-wachat__tplrow">
                                        <label className="crm-field crm-wachat__tplname">
                                            <span className="crm-field__label">Template name (as approved in Meta)</span>
                                            <input value={tplDraft.name} placeholder="e.g. order_update"
                                                onChange={e => setTplDraft(d => ({ ...d, name: e.target.value.toLowerCase().replace(/\s+/g, '_') }))} />
                                        </label>
                                        <label className="crm-field crm-wachat__tpllang">
                                            <span className="crm-field__label">Language</span>
                                            <input value={tplDraft.language} placeholder="en_US"
                                                onChange={e => setTplDraft(d => ({ ...d, language: e.target.value }))} />
                                        </label>
                                    </div>
                                    {tplDraft.params.map((v, i) => (
                                        <div className="crm-wachat__tplrow" key={i}>
                                            <label className="crm-field crm-wachat__tplname">
                                                <span className="crm-field__label">{`Value for {{${i + 1}}}`}</span>
                                                <input value={v} onChange={e => setTplDraft(d => ({ ...d, params: d.params.map((p, j) => j === i ? e.target.value : p) }))} />
                                            </label>
                                            <button type="button" className="crm-iconbtn" aria-label={`Remove value ${i + 1}`}
                                                onClick={() => setTplDraft(d => ({ ...d, params: d.params.filter((_, j) => j !== i) }))}>
                                                <Icon name="close" size={18} />
                                            </button>
                                        </div>
                                    ))}
                                    <div className="crm-wachat__tplactions">
                                        <button type="button" className="crm-btn" onClick={() => setTplDraft(d => ({ ...d, params: [...d.params, ''] }))}>
                                            <Icon name="add" size={18} /> Add value
                                        </button>
                                        <button type="submit" className="crm-btn crm-btn--filled" disabled={sending || !tplValid}>
                                            <Icon name={sending ? 'hourglass_top' : 'send'} size={18} fill={1} /> Send template
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <>
                                    {hoursLeft !== null && hoursLeft < 4 && (
                                        <div className="crm-wachat__window">
                                            <Icon name="schedule" size={16} />
                                            <span>{hoursLeft < 1 ? `${Math.max(1, Math.round(hoursLeft * 60))} min` : `About ${Math.round(hoursLeft)} hours`} left to reply freely — after that only an approved template is delivered.</span>
                                        </div>
                                    )}
                                    <form className="crm-inbox__composer crm-wachat__composer" onSubmit={handleSubmit}>
                                        <textarea
                                            ref={inputRef}
                                            value={draft}
                                            rows={1}
                                            onChange={e => setDraft(e.target.value)}
                                            onKeyDown={handleKeyDown}
                                            placeholder="Type a message"
                                            aria-label="Reply"
                                            disabled={sending}
                                        />
                                        <button type="submit" className="crm-inbox__send" disabled={sending || !draft.trim()} aria-label="Send reply">
                                            <Icon name={sending ? 'hourglass_top' : 'send'} size={20} fill={1} />
                                        </button>
                                    </form>
                                </>
                            )}
                        </>
                    )}
                </section>
            </div>
        );
    }

    // Embedded inside the WhatsApp hub: the hub owns the page chrome + header.
    if (embedded) return <>{body}</>;

    return (
        <main className="crm-main crm-section-fade">
            <InboxHead connected={status?.enabled} number={status?.displayPhoneNumber} />
            {body}
        </main>
    );
};

const InboxHead: React.FC<{ connected?: boolean; number?: string | null }> = ({ connected, number }) => (
    <div className="crm-pagehead">
        <div>
            <p className="crm-pagehead__eyebrow">WhatsApp Business</p>
            <h1 className="crm-pagehead__title">Inbox</h1>
            <p className="crm-pagehead__sub">
                {connected
                    ? `Chat with customers in real time${number ? ` · ${number}` : ''}.`
                    : 'Chat with customers on WhatsApp, right from the CRM.'}
            </p>
        </div>
    </div>
);

export default CrmInbox;
