import React, { useEffect, useRef, useState } from 'react';
import { StoreSettings } from '../../types';
import { Banner, Field, Picker, SkeletonRows } from '../standalone/AppKit';
import { ContactLine, ContactSection } from '../contacts/ContactBits';
import { crmService, DebtReminder, ReminderPreview, ReminderSettings } from '../../services/crmService';
import { formatDate, formatMoney } from './crmModel';
import { Icon } from './CrmBits';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

const REMINDER_STATUS: Record<DebtReminder['status'], string> = { sent: 'Sent', failed: 'Not delivered', sending: 'Sending' };

/** One reminder, on a profile or in the log. */
export const ReminderLine: React.FC<{ reminder: DebtReminder; showName?: boolean; storeSettings?: StoreSettings | null }> = ({ reminder: r, showName, storeSettings }) => (
    <ContactLine
        name={showName ? r.customerName ?? '' : `${r.stage === 'due' ? 'Overdue' : 'Coming due'} · ${r.channel === 'sms' ? 'SMS' : 'WhatsApp'}`}
        meta={[formatDate(r.createdAt), r.error].filter(Boolean).join(' · ')}
        amount={formatMoney(r.amount, storeSettings)}
        side={<span className="ct-row__note" style={r.status === 'failed' ? { color: 'var(--c-error)' } : undefined}>{REMINDER_STATUS[r.status]}</span>}
    />
);

/** The words a shop can paste into WhatsApp Manager. The values are sent in this order. */
const WHATSAPP_SAMPLE = 'Hi {{1}}, a friendly reminder that {{2}} {{3}}. If you have already paid, thank you. {{4}}';

const HOURS = Array.from({ length: 11 }, (_, i) => i + 7);

const NumberField: React.FC<{ label: string; hint?: string; value: number; min: number; max: number; disabled?: boolean; onChange: (n: number) => void }> = ({ label, hint, value, min, max, disabled, onChange }) => {
    // Its own text while being typed, so clearing the box does not snap to a number.
    const [raw, setRaw] = useState(String(value));
    useEffect(() => { setRaw(String(value)); }, [value]);
    return (
        <Field label={label} hint={hint}>
            <input className="ak-input" type="number" inputMode="numeric" min={min} max={max} value={raw} disabled={disabled}
                onChange={e => { setRaw(e.target.value); const n = parseInt(e.target.value, 10); if (n >= min && n <= max) onChange(n); }}
                onBlur={() => setRaw(String(value))} />
        </Field>
    );
};

/** Automatic debt reminders: on or off, when, what they say, and who is next. */
export const CrmDebtReminders: React.FC<{
    canManage: boolean;
    storeSettings?: StoreSettings | null;
    onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
    onOpenCustomer: (id: string) => void;
}> = ({ canManage, storeSettings, onNotify, onOpenCustomer }) => {
    const [saved, setSaved] = useState<ReminderSettings | null>(null);
    const [form, setForm] = useState<ReminderSettings | null>(null);
    const [preview, setPreview] = useState<ReminderPreview | null>(null);
    const [log, setLog] = useState<DebtReminder[]>([]);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let active = true;
        setError('');
        Promise.all([crmService.getReminderSettings(), crmService.getReminders()])
            .then(([s, l]) => { if (active) { setSaved(s); setForm(s); setLog(Array.isArray(l) ? l : []); } })
            .catch(e => { if (active) setError(e?.message || 'Could not load the reminders.'); });
        return () => { active = false; };
    }, [attempt]);

    // Who would be asked, as the settings are changed and before they are saved.
    const seq = useRef(0);
    useEffect(() => {
        if (!form || !canManage) return;
        const mine = ++seq.current;
        const t = setTimeout(() => {
            crmService.previewReminders(form).then(p => { if (mine === seq.current) setPreview(p); }).catch(() => { if (mine === seq.current) setPreview(null); });
        }, 400);
        return () => clearTimeout(t);
    }, [form, canManage]);

    if (error) return <Banner tone="bad" icon="error">{error} <button type="button" className="crm-textlink" onClick={() => setAttempt(n => n + 1)}>Try again</button></Banner>;
    if (!form || !saved) return <SkeletonRows />;

    const set = <K extends keyof ReminderSettings>(k: K, v: ReminderSettings[K]) => setForm(f => (f ? { ...f, [k]: v } : f));
    const dirty = JSON.stringify(form) !== JSON.stringify(saved);

    const save = async (next: ReminderSettings) => {
        if (saving) return;
        setSaving(true);
        try {
            const s = await crmService.saveReminderSettings(next);
            setSaved(s); setForm(s);
            onNotify(s.enabled !== saved.enabled ? (s.enabled ? 'Debt reminders are on.' : 'Debt reminders are off.') : 'Reminder settings saved.', 'success');
        } catch (e: any) {
            onNotify(e?.message || 'Could not save the reminder settings.', 'error');
        } finally { setSaving(false); }
    };

    return (
        <div className="ct-cols">
            <div className="ct-stack">
                <section className="crm-panel ct-form" style={{ padding: 16 }}>
                    <div className="crm-wa-conn-row">
                        <div>
                            <h2 className="crm-wa-conn-title">Remind customers who owe you</h2>
                            <p className="crm-wa-conn-sub">
                                {saved.enabled ? `On. Sent by ${saved.channel === 'sms' ? 'SMS' : 'WhatsApp'} from ${saved.sendHour}:00.` : 'Off. No customer is messaged.'}
                            </p>
                        </div>
                        <button type="button" role="switch" aria-checked={saved.enabled} aria-label="Automatic debt reminders" disabled={!canManage || saving}
                            className={`crm-switch${saved.enabled ? ' is-on' : ''}`} onClick={() => save({ ...form, enabled: !saved.enabled })}>
                            <span className="crm-switch__dot" />
                        </button>
                    </div>
                    {saved.enabled && saved.problem && <Banner tone="bad" icon="error">Nothing is being sent. {saved.problem}</Banner>}

                    <Field label="Send by" hint={form.channel === 'sms' ? 'Each SMS is charged for.' : 'WhatsApp needs a template approved by Meta for this.'}>
                        <select className="ak-input" value={form.channel} disabled={!canManage} onChange={e => set('channel', e.target.value as ReminderSettings['channel'])}>
                            <option value="sms">SMS</option>
                            <option value="whatsapp">WhatsApp</option>
                        </select>
                    </Field>
                    {form.channel === 'sms' ? (
                        <Field label="Message" hint="[Name], [Amount], [Due] and [Store] are filled in for each customer.">
                            <textarea className="ak-input" rows={4} maxLength={480} value={form.message} disabled={!canManage} onChange={e => set('message', e.target.value)} />
                        </Field>
                    ) : (
                        <>
                            <Field label="Template name" hint={`Create a Utility template in WhatsApp Manager with this text: ${WHATSAPP_SAMPLE}`}>
                                <input className="ak-input" value={form.templateName} disabled={!canManage} placeholder="e.g. debt_reminder"
                                    onChange={e => set('templateName', e.target.value.toLowerCase().replace(/\s+/g, '_'))} />
                            </Field>
                            <Field label="Template language">
                                <input className="ak-input" value={form.templateLang} disabled={!canManage} onChange={e => set('templateLang', e.target.value)} />
                            </Field>
                        </>
                    )}
                    <NumberField label="Days before the due date" hint="One gentle message first. 0 for none." value={form.daysBefore} min={0} max={14} disabled={!canManage} onChange={n => set('daysBefore', n)} />
                    <NumberField label="Once overdue, ask again every (days)" value={form.repeatDays} min={1} max={60} disabled={!canManage} onChange={n => set('repeatDays', n)} />
                    <NumberField label="Stop after this many overdue reminders" value={form.maxReminders} min={1} max={12} disabled={!canManage} onChange={n => set('maxReminders', n)} />
                    <NumberField label="Credit sales with no due date fall due after (days)" value={form.termsDays} min={0} max={365} disabled={!canManage} onChange={n => set('termsDays', n)} />
                    <Field label="Time of day">
                        <Picker ariaLabel="Time of day" value={String(form.sendHour)} onChange={v => canManage && set('sendHour', Number(v))}
                            options={HOURS.map(h => ({ id: String(h), label: `${h}:00` }))} />
                    </Field>
                    {canManage
                        ? <button type="button" className="ak-btn" disabled={!dirty || saving} onClick={() => save(form)}>{saving ? 'Saving…' : 'Save changes'}</button>
                        : <p className="ak-note" style={{ margin: 0 }}>Only an owner can change these.</p>}
                </section>
            </div>

            <div className="ct-stack">
                {canManage && preview && (
                    <ContactSection
                        title={saved.enabled && !dirty ? 'Still to be asked today' : 'Who would be asked today'}
                        aside={preview.count ? `${plural(preview.count, 'customer')} · ${formatMoney(preview.total, storeSettings)}` : undefined}
                        empty={!preview.count && 'Nobody needs a reminder today.'}
                    >
                        {preview.customers.map(c => (
                            <ContactLine key={c.customerId} name={c.name} meta={`Due ${formatDate(c.dueOn)}`} amount={formatMoney(c.amount, storeSettings)}
                                side={<button type="button" className="crm-textlink" onClick={() => onOpenCustomer(c.customerId)}>Open</button>} />
                        ))}
                        {preview.count > preview.customers.length && <p className="ct-none">and {preview.count - preview.customers.length} more</p>}
                    </ContactSection>
                )}
                {canManage && preview && (preview.noPhone > 0 || preview.paused > 0) && (
                    <p className="ak-note" style={{ margin: 0 }}>
                        Left out: {[preview.noPhone && `${preview.noPhone} with no phone number`, preview.paused && `${preview.paused} paused`].filter(Boolean).join(', ')}.
                    </p>
                )}
                {canManage && preview && form.channel === 'sms' && (
                    <section>
                        <div className="ct-section__head"><h2 className="ct-section__title">What they will read</h2></div>
                        <div className="crm-panel" style={{ padding: 14, display: 'flex', gap: 10 }}>
                            <Icon name="sms" size={20} />
                            <p style={{ margin: 0, fontSize: 'var(--fs-sm)', overflowWrap: 'anywhere' }}>{preview.sampleText}</p>
                        </div>
                    </section>
                )}
                <ContactSection title="Reminders sent" aside={log.length === 100 ? 'Latest 100' : undefined} empty={!log.length && 'None yet.'}>
                    {log.map(r => <ReminderLine key={r.id} reminder={r} showName storeSettings={storeSettings} />)}
                </ContactSection>
            </div>
        </div>
    );
};

export default CrmDebtReminders;
