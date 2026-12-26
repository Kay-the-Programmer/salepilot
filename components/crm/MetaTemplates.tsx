import React, { useState } from 'react';
import { Icon } from './CrmBits';
import { whatsappService } from '../../services/whatsappService';
import { useMetaTemplates } from './WaTemplatePicker';

export interface MetaDraft { name: string; body: string }

const STATUS: Record<string, string> = { APPROVED: 'Approved', PENDING: 'Waiting', REJECTED: 'Rejected', PAUSED: 'Paused' };

/** Saved wording as a template: the customer's name becomes {{1}}, the shop's is written in. */
export const toMetaBody = (body: string, storeName?: string): string =>
    body.replace(/\[Name\]/gi, '{{1}}').replace(/\[Store\]/gi, storeName || 'our shop');

/**
 * The shop's templates at Meta, and a form to send a new one for approval.
 * Kept apart from the saved messages, which WhatsApp knows nothing about.
 */
export const MetaTemplates: React.FC<{
    canManage: boolean;
    storeName?: string;
    draft: MetaDraft | null;
    setDraft: (d: MetaDraft | null) => void;
    onNotify: (m: string) => void;
}> = ({ canManage, storeName, draft, setDraft, onNotify }) => {
    const { templates, loading, error, reload } = useMetaTemplates();
    const [category, setCategory] = useState<'UTILITY' | 'MARKETING'>('MARKETING');
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        if (!draft || busy) return;
        setBusy(true);
        try {
            await whatsappService.submitTemplate({ name: draft.name, body: toMetaBody(draft.body, storeName), category, language: 'en' });
            setDraft(null);
            onNotify('Sent to WhatsApp for approval.');
            await reload();
        } catch (e: any) {
            onNotify(e?.message || 'Could not submit the template.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <section style={{ marginBottom: 28 }}>
            <div className="crm-wa-tplbar">
                <div>
                    <h2 className="crm-wa-tpl__name" style={{ margin: 0 }}>Approved by WhatsApp</h2>
                    <p className="crm-panel__sub" style={{ margin: 0 }}>Needed to message someone new, or someone who last wrote over 24 hours ago.</p>
                </div>
                {canManage && !draft && (
                    <button type="button" className="crm-btn crm-btn--filled" onClick={() => setDraft({ name: '', body: '' })}><Icon name="add" size={18} /> New for approval</button>
                )}
            </div>

            {draft && (
                <div className="crm-card crm-card--pad crm-wa-tpledit">
                    <label className="crm-field">
                        <span className="crm-field__label">Name</span>
                        <input className="crm-input" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Order ready" />
                    </label>
                    <label className="crm-field">
                        <span className="crm-field__label">Message</span>
                        <textarea className="crm-input" rows={4} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} placeholder="Hi [Name], your order is ready to collect." />
                        <span className="crm-wa-hint">[Name] is filled in for each customer. It can't be the first or last thing in the message.</span>
                    </label>
                    <div className="crm-field">
                        <span className="crm-field__label">What is it for?</span>
                        <div className="crm-channel">
                            <button type="button" aria-pressed={category === 'MARKETING'} className={category === 'MARKETING' ? 'is-active' : ''} onClick={() => setCategory('MARKETING')}>Offer or greeting</button>
                            <button type="button" aria-pressed={category === 'UTILITY'} className={category === 'UTILITY' ? 'is-active' : ''} onClick={() => setCategory('UTILITY')}>Order or account update</button>
                        </div>
                    </div>
                    <div className="crm-wa-tpledit__foot">
                        <button type="button" className="crm-btn crm-btn--ghost" onClick={() => setDraft(null)}>Cancel</button>
                        <button type="button" className="crm-btn crm-btn--filled" disabled={busy || !draft.name.trim() || !draft.body.trim()} onClick={submit}>
                            <Icon name="send" size={18} /> {busy ? 'Sending…' : 'Send for approval'}
                        </button>
                    </div>
                </div>
            )}

            {error ? (
                <div className="crm-channel-note crm-channel-note--warn" role="status">
                    <Icon name="warning" size={16} fill={1} /><span>{error}</span>
                    <button type="button" className="crm-link" onClick={() => void reload()}>Try again</button>
                </div>
            ) : loading && templates.length === 0 ? (
                <div className="crm-inbox__hint">Loading from WhatsApp…</div>
            ) : templates.length === 0 ? (
                <div className="crm-inbox__hint">WhatsApp holds no templates for your shop yet.</div>
            ) : (
                <div className="crm-wa-tpls">
                    {templates.map(t => (
                        <div key={`${t.name}|${t.language}`} className="crm-wa-tpl">
                            <div className="crm-wa-tpl__head">
                                <span className="crm-wa-tpl__name">{t.name.replace(/_/g, ' ')}</span>
                                <span className={`crm-statuspill crm-statuspill--${t.sendable ? 'on' : 'off'}`}>{STATUS[t.status] || t.status.toLowerCase()}</span>
                            </div>
                            <p className="crm-wa-tpl__body">{t.body}</p>
                            {t.reason && <span className="crm-wa-hint">{t.reason}</span>}
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
};

export default MetaTemplates;
