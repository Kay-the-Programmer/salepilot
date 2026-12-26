import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from './CrmBits';
import { parseApiDate } from './crmModel';
import { whatsappService, MetaTemplate } from '../../services/whatsappService';

/** A template chosen and filled in, ready for the send endpoint. */
export interface TemplateChoice { name: string; language: string; params: string[] }

const DAY = 86400000;
const tail = (phone?: string | null) => (phone || '').replace(/\D/g, '').slice(-9);

export const fillTemplate = (body: string, params: string[]): string =>
    body.replace(/\{\{\s*(\d+)\s*\}\}/g, (hole, n) => params[Number(n) - 1]?.trim() || hole);

/** The templates Meta holds for this shop, approved or not. */
export const useMetaTemplates = (enabled = true) => {
    const [templates, setTemplates] = useState<MetaTemplate[]>([]);
    const [loading, setLoading] = useState(enabled);
    const [error, setError] = useState<string | null>(null);
    const reload = useCallback(async () => {
        setLoading(true);
        try {
            const list = await whatsappService.getTemplates();
            setTemplates(Array.isArray(list) ? list : []);
            setError(null);
        } catch (e: any) {
            setError(e?.message || 'Could not load your WhatsApp templates.');
        } finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => { if (enabled) void reload(); }, [enabled, reload]);
    return { templates, loading, error, reload };
};

/**
 * Who wrote to the shop in the last 24 hours, by phone. Only they can be sent
 * the shop's own words. Null until known, so nobody is wrongly turned away.
 */
export const useReplyWindows = (enabled: boolean): ((phone?: string | null) => boolean) | null => {
    const [open, setOpen] = useState<Set<string> | null>(null);
    useEffect(() => {
        if (!enabled) return;
        let active = true;
        whatsappService.getConversations().then(list => {
            if (!active || !Array.isArray(list)) return;
            setOpen(new Set(list
                .filter(c => { const at = parseApiDate(c.last_inbound_at); return !!at && at.getTime() + DAY > Date.now(); })
                .map(c => tail(c.customer_phone))));
        }).catch(() => { /* the server still refuses what cannot be delivered */ });
        return () => { active = false; };
    }, [enabled]);
    return useMemo(() => (open ? (phone?: string | null) => open.has(tail(phone)) : null), [open]);
};

/**
 * Pick an approved template and fill in its values.
 *
 * It lists what Meta actually holds, because a name typed from memory is
 * refused. `onChange` gets null until the choice is complete.
 */
export const WaTemplatePicker: React.FC<{
    onChange: (choice: TemplateChoice | null) => void;
    /** Starting value for {{1}}, which is nearly always the customer's name. */
    firstValue?: string;
    /** Shown under the values, e.g. that [Name] is filled in per person. */
    hint?: string;
}> = ({ onChange, firstValue = '', hint }) => {
    const { templates, loading, error, reload } = useMetaTemplates();
    const sendable = useMemo(() => templates.filter(t => t.sendable), [templates]);
    const waiting = templates.filter(t => t.status === 'PENDING').length;
    const [key, setKey] = useState('');
    const [params, setParams] = useState<string[]>([]);

    const idOf = (t: MetaTemplate) => `${t.name}|${t.language}`;
    const chosen = sendable.find(t => idOf(t) === key) || null;

    // The only one there is needs no choosing.
    useEffect(() => { if (!key && sendable.length === 1) setKey(idOf(sendable[0])); }, [sendable, key]);
    useEffect(() => {
        setParams(chosen ? Array.from({ length: chosen.params }, (_, i) => (i === 0 ? firstValue : '')) : []);
    }, [chosen?.name, chosen?.language, firstValue]);
    useEffect(() => {
        const complete = chosen && params.length === chosen.params && params.every(v => v.trim());
        onChange(complete ? { name: chosen.name, language: chosen.language, params: params.map(v => v.trim()) } : null);
        // `onChange` is a fresh function each render; the choice is what matters.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chosen, params]);

    if (loading && templates.length === 0) return <span className="crm-wa-hint">Loading your approved templates…</span>;
    if (error || sendable.length === 0) {
        return (
            <div className="crm-channel-note crm-channel-note--warn" role="status">
                <Icon name="warning" size={16} fill={1} />
                <span>{error || (waiting
                    ? `${waiting} template${waiting === 1 ? ' is' : 's are'} waiting for WhatsApp's approval. You can send as soon as one is approved.`
                    : 'You have no approved template yet. Create one in WhatsApp → Templates; WhatsApp then has to approve it.')}</span>
                <button type="button" className="crm-link" onClick={() => void reload()}>Check again</button>
            </div>
        );
    }

    return (
        <div className="crm-wa-tplpick">
            <label className="crm-field">
                <span className="crm-field__label">Approved template</span>
                <select className="crm-input" value={key} onChange={e => setKey(e.target.value)}>
                    <option value="">Choose a template</option>
                    {sendable.map(t => <option key={idOf(t)} value={idOf(t)}>{t.name.replace(/_/g, ' ')} ({t.language})</option>)}
                </select>
            </label>
            {chosen && params.map((v, i) => (
                <label className="crm-field" key={i}>
                    <span className="crm-field__label">{`Value for {{${i + 1}}}`}</span>
                    <input className="crm-input" value={v} onChange={e => setParams(p => p.map((x, j) => (j === i ? e.target.value : x)))} />
                </label>
            ))}
            {chosen && params.length > 0 && hint && <span className="crm-wa-hint">{hint}</span>}
            {chosen && (
                <div className="crm-wa-preview">
                    <span className="crm-wa-preview__cap">What they will read</span>
                    <p>{fillTemplate(chosen.body, params)}</p>
                </div>
            )}
        </div>
    );
};

export default WaTemplatePicker;
