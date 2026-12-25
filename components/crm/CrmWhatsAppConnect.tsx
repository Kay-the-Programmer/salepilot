import React, { useEffect, useState } from 'react';
import { Icon } from './CrmBits';
import { whatsappService, repliesProblem, WhatsAppStatus } from '../../services/whatsappService';
import { API_BASE_URL } from '../../services/api';

interface CrmWhatsAppConnectProps {
    status: WhatsAppStatus | null;
    canManage: boolean;
    onNotify: (msg: string) => void;
    /** Called after a successful save so the hub can re-fetch connection status. */
    onSaved?: () => void;
}

interface ConnectForm {
    phone_number_id: string;
    business_account_id: string;
    display_phone_number: string;
    access_token: string;
    /** Meta app secret — what Meta signs this store's inbound webhooks with. */
    app_secret: string;
    webhook_verify_token: string;
    is_enabled: boolean;
    auto_reply_enabled: boolean;
}

// The verify token gates who may register this store's webhook, so it must
// not be guessable: crypto randomness, 128 bits.
const genToken = () => {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return `sb_${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`;
};

const CALLBACK_URL = `${API_BASE_URL}/whatsapp/webhook`;

const copy = (value: string, onNotify: (m: string) => void) => {
    navigator.clipboard?.writeText(value).then(
        () => onNotify('Copied to clipboard.'),
        () => onNotify('Could not copy — select and copy manually.'),
    );
};

/**
 * In-CRM WhatsApp Cloud API connection. Lets a store admin paste their Meta
 * credentials (stored encrypted by the backend) and shows the webhook callback
 * URL + verify token to register in the Meta App dashboard. Mirrors the legacy
 * superadmin WhatsAppSettingsPage but store-scoped and in the CRM design system.
 */
export const CrmWhatsAppConnect: React.FC<CrmWhatsAppConnectProps> = ({ status, canManage, onNotify, onSaved }) => {
    const [form, setForm] = useState<ConnectForm>({
        phone_number_id: '', business_account_id: '', display_phone_number: '',
        access_token: '', app_secret: '', webhook_verify_token: genToken(), is_enabled: true, auto_reply_enabled: false,
    });
    const [tokenSet, setTokenSet] = useState(false);
    const [secretSet, setSecretSet] = useState(false);
    /**
     * True when the verify token on screen is the one the SERVER holds.
     *
     * It matters because the token is generated here, in the browser, and only
     * reaches the server on save. Handing Meta an unsaved one fails
     * verification with a bare 403 that says nothing about why.
     */
    const [tokenStored, setTokenStored] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    /**
     * False when we could not read the saved connection. Then the boxes on
     * screen are empty because we don't KNOW what is stored — not because
     * nothing is — so a save must touch only what was typed. Sending the rest
     * would blank a working connection, and regenerate the verify token Meta
     * is already checking against.
     */
    const [serverKnown, setServerKnown] = useState(false);
    /**
     * The answer Meta gave the last time we asked. "I filled everything in"
     * and "it can send" are different claims: a token expires, a phone number
     * id can belong to a different app, and nothing on this form can tell the
     * two apart. This asks the Graph API and prints what it says.
     */
    const [probe, setProbe] = useState<{ ok: boolean; message: string } | null>(null);
    const [testing, setTesting] = useState(false);

    useEffect(() => {
        let active = true;
        whatsappService.getConfig()
            .then(cfg => {
                if (!active || !cfg) return;
                setServerKnown(true);
                setForm({
                    phone_number_id: cfg.phone_number_id || '',
                    business_account_id: cfg.business_account_id || '',
                    display_phone_number: cfg.display_phone_number || '',
                    access_token: '',
                    app_secret: '',
                    webhook_verify_token: cfg.webhook_verify_token || genToken(),
                    is_enabled: cfg.is_enabled ?? true,
                    auto_reply_enabled: cfg.auto_reply_enabled === true,
                });
                setTokenSet(!!cfg.access_token_set);
                setSecretSet(!!cfg.app_secret_set);
                setTokenStored(!!cfg.webhook_verify_token);
            })
            .catch(() => { /* keep the generated verify token; serverKnown stays false */ })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const set = <K extends keyof ConnectForm>(k: K, v: ConnectForm[K]) => setForm(f => ({ ...f, [k]: v }));

    /**
     * The store has a working connection — from what we loaded, or from the
     * status the page already fetched. Either source is enough to know the
     * secrets need not be retyped.
     */
    const connected = tokenSet || !!status?.configured;
    // What the server has seen, unless a secret was saved since it looked.
    const deaf = status?.inboundProblem === 'no_secret' && secretSet ? null : repliesProblem(status);

    const save = async () => {
        if (!canManage) return;
        // Required means required to CONNECT. Once a store is connected the
        // server already holds the id, the token and the verify token, and the
        // two secrets are write-only — so demanding them again to change one
        // field asks for the one thing the form is unable to show. Adding the
        // App Secret on its own has to be a two-box job: paste, save.
        if (!connected) {
            if (!form.phone_number_id.trim()) { onNotify('Phone Number ID is required to connect.'); return; }
            if (!form.access_token.trim()) { onNotify('Access Token is required to connect.'); return; }
        }
        setSaving(true);
        try {
            // Only what is actually on screen, so a blank box never erases a
            // saved value. is_enabled is a real choice either way; the rest
            // goes only when we know it is the store's own value.
            const payload: Record<string, unknown> = { is_enabled: form.is_enabled };
            const put = (key: string, value: string) => { if (value.trim()) payload[key] = value.trim(); };
            put('phone_number_id', form.phone_number_id);
            put('business_account_id', form.business_account_id);
            put('display_phone_number', form.display_phone_number);
            if (serverKnown || !connected) {
                put('webhook_verify_token', form.webhook_verify_token);
                payload.auto_reply_enabled = form.auto_reply_enabled;
            }
            if (form.access_token.trim()) payload.access_token = form.access_token.trim();
            if (form.app_secret.trim()) payload.app_secret = form.app_secret.trim();
            await whatsappService.saveConfig(payload);
            if (form.access_token.trim()) setTokenSet(true);
            if (form.app_secret.trim()) setSecretSet(true);
            setForm(f => ({ ...f, access_token: '', app_secret: '' }));
            // Only claim the server holds the token on screen if we just sent
            // it. Where we deliberately withheld it, the one displayed is a
            // browser-generated stand-in and registering it with Meta would
            // fail — the warning above has to stay up.
            if (payload.webhook_verify_token) setTokenStored(true);
            onNotify(secretSet || form.app_secret.trim()
                ? 'WhatsApp connection saved.'
                : 'Saved. You can send, but add the App Secret too or replies will not reach you.');
            onSaved?.();
        } catch (e: any) {
            onNotify(e?.message || 'Failed to save WhatsApp settings.');
        } finally {
            setSaving(false);
        }
    };

    const test = async () => {
        setTesting(true);
        setProbe(null);
        try {
            const r = await whatsappService.test();
            setProbe({ ok: !!r?.ok, message: r?.message || 'No answer from Meta.' });
            if (r?.ok) onSaved?.();
        } catch (e: any) {
            setProbe({ ok: false, message: e?.message || 'Could not reach the server.' });
        } finally {
            setTesting(false);
        }
    };

    if (loading) {
        return <div className="crm-card crm-card--pad"><div className="crm-inbox__hint">Loading connection…</div></div>;
    }

    const ro = !canManage;

    return (
        <div className="crm-card crm-card--pad crm-wa-connect">
            {ro && (
                <div className="crm-channel-note crm-channel-note--warn" style={{ marginTop: 0 }}>
                    <Icon name="lock" size={16} fill={1} />
                    <span>Only store admins can change the WhatsApp connection. Ask an admin to connect it.</span>
                </div>
            )}

            {/* Enable + live state */}
            <div className="crm-wa-conn-row">
                <div>
                    <h3 className="crm-wa-conn-title">Connection</h3>
                    <p className="crm-wa-conn-sub">
                        {status?.configured
                            ? (status.enabled ? 'Connected and active.' : 'Connected — switch on to start messaging.')
                            : 'Not connected yet. Add your Meta Cloud API credentials below.'}
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={form.is_enabled}
                    disabled={ro}
                    className={`crm-switch${form.is_enabled ? ' is-on' : ''}`}
                    onClick={() => set('is_enabled', !form.is_enabled)}
                >
                    <span className="crm-switch__dot" />
                </button>
            </div>

            <div className="crm-wa-conn-row">
                <div>
                    <h3 className="crm-wa-conn-title">Automatic replies</h3>
                    <p className="crm-wa-conn-sub">
                        {form.auto_reply_enabled
                            ? 'An AI assistant answers every text customers send, using your shop details and their recent orders. Check its answers in Chats.'
                            : 'Off. Messages wait in Chats for you or your staff.'}
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={form.auto_reply_enabled}
                    aria-label="Automatic replies"
                    disabled={ro || (connected && !serverKnown)}
                    className={`crm-switch${form.auto_reply_enabled ? ' is-on' : ''}`}
                    onClick={() => set('auto_reply_enabled', !form.auto_reply_enabled)}
                >
                    <span className="crm-switch__dot" />
                </button>
            </div>

            {/* Ask Meta, rather than guess from a form that looks complete. */}
            <div className="crm-wa-conn-test">
                <button type="button" className="crm-btn crm-btn--ghost" onClick={test} disabled={testing || !status?.configured}>
                    <Icon name={testing ? 'hourglass_top' : 'network_check'} size={18} />
                    {testing ? 'Checking with Meta…' : 'Test connection'}
                </button>
                {!status?.configured && <span className="crm-wa-conn-testhint">Save your credentials first.</span>}
                {probe && (
                    <span className={`crm-wa-conn-result crm-wa-conn-result--${probe.ok ? 'ok' : 'bad'}`}>
                        <Icon name={probe.ok ? 'check_circle' : 'error'} size={16} fill={1} />
                        {probe.message}
                    </span>
                )}
            </div>

            {connected && !serverKnown && (
                <div className="crm-channel-note crm-channel-note--warn">
                    <Icon name="warning" size={16} fill={1} />
                    <span>
                        We couldn't read your saved connection just now, so these boxes are blank — your settings are
                        still there. Fill in only what you want to change; everything you leave empty is left alone.
                    </span>
                </div>
            )}

            {/* Credentials */}
            <div className="crm-wa-conn-grid">
                <label className="crm-field">
                    <span className="crm-field__label">Phone Number ID{connected ? '' : ' *'}</span>
                    <input className="crm-input" type="text" value={form.phone_number_id} disabled={ro}
                        onChange={e => set('phone_number_id', e.target.value)} placeholder="From WhatsApp → API setup" />
                </label>
                <label className="crm-field">
                    <span className="crm-field__label">Business Account ID (WABA)</span>
                    <input className="crm-input" type="text" value={form.business_account_id} disabled={ro}
                        onChange={e => set('business_account_id', e.target.value)} placeholder="Optional" />
                </label>
            </div>

            <label className="crm-field">
                <span className="crm-field__label">Display Phone Number</span>
                <input className="crm-input" type="text" value={form.display_phone_number} disabled={ro}
                    onChange={e => set('display_phone_number', e.target.value)} placeholder="+260 97 123 4567 — the number customers see" />
            </label>

            <label className="crm-field">
                <span className="crm-field__label">Access Token{tokenSet ? ' — saved' : ' *'}</span>
                <input className="crm-input" type="password" value={form.access_token} disabled={ro}
                    onChange={e => set('access_token', e.target.value)}
                    placeholder={tokenSet ? '•••••••• saved — leave blank to keep it' : 'EAAG… permanent System User token'} />
                <span className="crm-wa-hint">
                    {tokenSet
                        ? 'Already stored, encrypted. Leave this blank unless you are replacing it.'
                        : 'Stored encrypted; never shown again. A permanent System User token is recommended.'}
                </span>
            </label>

            {/*
                Sending needs the token. RECEIVING needs this: Meta signs every
                inbound message with the app secret of the store's OWN Meta app,
                and a message we cannot verify is dropped. Left out, the shop
                sees a connection that sends perfectly and never hears back.
            */}
            <label className="crm-field">
                <span className="crm-field__label">App Secret{secretSet ? ' — saved' : ' *'}</span>
                <input className="crm-input" type="password" value={form.app_secret} disabled={ro}
                    onChange={e => set('app_secret', e.target.value)}
                    placeholder={secretSet ? '•••••••• saved — leave blank to keep it' : 'Meta App → App settings → Basic → App secret'} />
                <span className="crm-wa-hint">
                    Needed to <b>receive</b> messages. Meta signs each incoming message with it; without it we cannot
                    tell a real message from a forged one, so nothing reaches your inbox.
                </span>
            </label>

            {deaf && (
                <div className="crm-channel-note crm-channel-note--warn" role="alert">
                    <Icon name="warning" size={16} fill={1} />
                    <span>
                        {deaf} In Meta, open your app, then App settings, then Basic, and copy the App Secret. Paste it
                        above and press Save. Nothing else needs re-entering.
                    </span>
                </div>
            )}

            {/* Webhook */}
            <div className="crm-wa-webhook">
                <h4 className="crm-wa-conn-title" style={{ fontSize: 'var(--fs-base)' }}>Webhook</h4>
                <p className="crm-wa-conn-sub" style={{ marginBottom: 10 }}>
                    In your Meta App → WhatsApp → Configuration, set these, then subscribe to the <b>messages</b> field.
                </p>
                {!tokenStored && (
                    <div className="crm-channel-note crm-channel-note--warn" style={{ marginTop: 0, marginBottom: 10 }}>
                        <Icon name="warning" size={16} fill={1} />
                        <span>
                            Save the connection first. This verify token was generated here in your browser — until you
                            save, the server has never seen it and Meta's check will fail with “Forbidden”.
                        </span>
                    </div>
                )}
                <div className="crm-wa-copyrow">
                    <span className="crm-wa-copyrow__label">Callback URL</span>
                    <code className="crm-wa-copyrow__val">{CALLBACK_URL}</code>
                    <button type="button" className="crm-iconbtn" aria-label="Copy callback URL" onClick={() => copy(CALLBACK_URL, onNotify)}><Icon name="content_copy" size={18} /></button>
                </div>
                <div className="crm-wa-copyrow">
                    <span className="crm-wa-copyrow__label">Verify Token</span>
                    <code className="crm-wa-copyrow__val">{form.webhook_verify_token}</code>
                    <button type="button" className="crm-iconbtn" aria-label="Copy verify token" onClick={() => copy(form.webhook_verify_token, onNotify)}><Icon name="content_copy" size={18} /></button>
                    {!ro && <button type="button" className="crm-iconbtn" aria-label="Regenerate verify token" title="Regenerate" onClick={() => { set('webhook_verify_token', genToken()); setTokenStored(false); }}><Icon name="refresh" size={18} /></button>}
                </div>
            </div>

            {!ro && (
                <div className="crm-wa-conn-foot">
                    <button type="button" className="crm-btn crm-btn--primary" disabled={saving} onClick={save}>
                        <Icon name="link" size={18} /> {saving ? 'Saving…' : (connected ? 'Save' : 'Save connection')}
                    </button>
                </div>
            )}
        </div>
    );
};

export default CrmWhatsAppConnect;
