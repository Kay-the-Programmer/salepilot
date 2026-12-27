import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '../../services/api';
import { useGuardedAction } from '../../hooks/useGuardedAction';
import { INPUT_CLASS } from '../../utils/ui';

const button = 'px-4 py-2.5 bg-primary text-on-primary text-sm font-bold rounded-xl disabled:opacity-50';
const post = <T,>(path: string, body: object) => api.post<T>(path, body, { skipQueue: true });

/** Turning the super admin's second sign-in step on and off. */
const TwoStepSetup: React.FC = () => {
    const [enabled, setEnabled] = useState<boolean | null>(null);
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [setup, setSetup] = useState<{ secret: string; picture: string } | null>(null);
    const [recovery, setRecovery] = useState<string[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        api.get<{ enabled: boolean }>('/auth/two-step').then(r => setEnabled(r.enabled)).catch(e => setError(e?.message || 'Could not load this.'));
    }, []);

    const attempt = async (work: () => Promise<void>) => {
        setError(null);
        try { await work(); } catch (e: any) { setError(e?.message || 'That did not work. Try again.'); }
    };
    const [start, starting] = useGuardedAction(() => attempt(async () => {
        const r = await post<{ secret: string; link: string }>('/auth/two-step/start', { password });
        setSetup({ secret: r.secret, picture: await QRCode.toDataURL(r.link, { margin: 1, width: 200 }) });
        setPassword('');
    }));
    const [confirm, confirming] = useGuardedAction(() => attempt(async () => {
        const r = await post<{ recoveryCodes: string[] }>('/auth/two-step/confirm', { code });
        setRecovery(r.recoveryCodes); setEnabled(true); setSetup(null); setCode('');
    }));
    const [turnOff, turningOff] = useGuardedAction(() => attempt(async () => {
        await post('/auth/two-step/off', { password, code });
        setEnabled(false); setRecovery(null); setPassword(''); setCode('');
    }));

    const passwordBox = (
        <input type="password" autoComplete="current-password" aria-label="Your password" placeholder="Your password" className={INPUT_CLASS} value={password} onChange={e => setPassword(e.target.value)} />
    );
    const codeBox = (
        <input inputMode="numeric" autoComplete="one-time-code" aria-label="Code from the app" placeholder="Code from the app" className={INPUT_CLASS} value={code} onChange={e => setCode(e.target.value)} />
    );

    return (
        <section className="bg-surface border border-brand-border rounded-2xl p-5 space-y-3">
            <h2 className="text-lg font-extrabold text-brand-text">Two-step sign-in</h2>
            {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
            {recovery && (
                <div className="rounded-xl bg-warning-muted p-4 space-y-2">
                    <p className="text-sm font-bold text-brand-text">Write these recovery codes down now. They are not shown again.</p>
                    <p className="text-sm text-brand-text-muted">Each one signs you in once if you lose your phone.</p>
                    <code className="grid grid-cols-2 gap-1 text-sm text-brand-text select-all">{recovery.map(c => <span key={c}>{c}</span>)}</code>
                </div>
            )}
            {enabled === false && !setup && (
                <form className="space-y-3 max-w-sm" onSubmit={e => { e.preventDefault(); start(); }}>
                    <p className="text-sm text-brand-text-muted">
                        Off. Turn it on and signing in also takes a code from an app on your phone, such as Google Authenticator.
                        The Android and Windows apps cannot ask for the code, so this account will then only work on the web.
                    </p>
                    {passwordBox}
                    <button type="submit" className={button} disabled={!password || starting}>Turn on</button>
                </form>
            )}
            {setup && (
                <form className="space-y-3 max-w-sm" onSubmit={e => { e.preventDefault(); confirm(); }}>
                    <p className="text-sm text-brand-text-muted">Scan this with your authenticator app, then type the code it shows.</p>
                    <img src={setup.picture} alt="Code to scan with your authenticator app" width={200} height={200} className="rounded-xl bg-white" />
                    <p className="text-xs text-brand-text-muted break-all">Cannot scan? Type this key: <span className="select-all">{setup.secret}</span></p>
                    {codeBox}
                    <button type="submit" className={button} disabled={code.trim().length < 6 || confirming}>Confirm</button>
                </form>
            )}
            {enabled && (
                <form className="space-y-3 max-w-sm" onSubmit={e => { e.preventDefault(); turnOff(); }}>
                    <p className="text-sm text-brand-text-muted">On. To turn it off, enter your password and a code.</p>
                    {passwordBox}{codeBox}
                    <button type="submit" className="px-4 py-2.5 text-sm font-bold rounded-xl border border-danger/40 text-danger disabled:opacity-50" disabled={!password || !code || turningOff}>Turn off</button>
                </form>
            )}
        </section>
    );
};

export default TwoStepSetup;
