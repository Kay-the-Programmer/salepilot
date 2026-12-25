import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { switchCashier, setTillPin, getTillPin } from '../../services/authService';

/**
 * Hand the till to another cashier with their 4–6 digit PIN, or set your own.
 * After a switch the page reloads as the new cashier; the cart and held sales
 * are kept on the device, so nothing in progress is lost.
 */
const SwitchCashierModal: React.FC<{ isOpen: boolean; onClose: () => void; currentName?: string }> = ({ isOpen, onClose, currentName }) => {
    const [mode, setMode] = useState<'switch' | 'set'>('switch');
    const [pin, setPin] = useState('');
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
    const [hasPin, setHasPin] = useState<boolean | null>(null);
    /** The PIN is an admin's, so their password is wanted too. */
    const [askPassword, setAskPassword] = useState(false);
    const [password, setPassword] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        setPin(''); setMsg(null); setMode('switch'); setAskPassword(false); setPassword('');
        getTillPin().then(r => setHasPin(r.hasTillPin)).catch(() => setHasPin(null));
    }, [isOpen]);

    const submit = async (value = pin) => {
        if (value.length < 4 || busy || (askPassword && !password)) return;
        setBusy(true);
        setMsg(null);
        try {
            if (mode === 'switch') {
                const u = await switchCashier(value, askPassword ? password : undefined);
                setMsg({ text: `Over to ${u.name}…`, ok: true });
                setTimeout(() => window.location.reload(), 300);
            } else {
                await setTillPin(value);
                setHasPin(true);
                setMode('switch');
                setPin('');
                setMsg({ text: 'Your till PIN is saved.', ok: true });
            }
        } catch (e: any) {
            setMsg({ text: e?.message || 'That didn’t work.' });
            setPassword('');
            if (e?.body?.code === 'PASSWORD_REQUIRED') { setAskPassword(true); return; }
            setAskPassword(false);
            setPin('');
        } finally {
            setBusy(false);
        }
    };

    // Physical keyboard too: digits, Backspace, Enter.
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            // Typing the password: only Enter and Escape are for us.
            if (askPassword && !['Enter', 'Escape'].includes(e.key)) return;
            if (/^\d$/.test(e.key)) setPin(p => (p.length < 6 ? p + e.key : p));
            else if (e.key === 'Backspace') setPin(p => p.slice(0, -1));
            else if (e.key === 'Enter') void submit();
            else if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    if (!isOpen) return null;
    const press = (d: string) => setPin(p => (p.length < 6 ? p + d : p));
    const key = 'h-14 rounded-xl text-xl font-bold bg-surface-variant text-brand-text active:scale-95 transition disabled:opacity-40';

    return createPortal(
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
            <div role="dialog" aria-modal="true" aria-label={mode === 'switch' ? 'Switch cashier' : 'Set your till PIN'}
                className="w-full max-w-xs rounded-2xl bg-surface border border-brand-border p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
                <h2 className="text-lg font-bold text-brand-text">{mode === 'switch' ? 'Switch cashier' : 'Set your till PIN'}</h2>
                <p className="text-sm text-brand-text-muted mt-1">
                    {mode === 'switch'
                        ? `${currentName ? `${currentName} is on the till. ` : ''}Next cashier: type your PIN.`
                        : 'Choose 4 to 6 digits only you know.'}
                </p>
                <div className="flex justify-center gap-2 my-5" aria-live="polite">
                    {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                        <span key={i} className={`w-3.5 h-3.5 rounded-full ${i < pin.length ? 'bg-primary' : 'bg-surface-variant border border-brand-border'}`} />
                    ))}
                </div>
                {msg && <p className={`text-sm text-center mb-3 ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</p>}
                {askPassword ? (
                    <div className="space-y-2">
                        <input type="password" autoFocus autoComplete="off" aria-label="Admin password" placeholder="Admin password"
                            className="w-full h-12 rounded-xl px-3 bg-surface-variant text-brand-text border border-brand-border"
                            value={password} disabled={busy} onChange={e => setPassword(e.target.value)} />
                        <button type="button" className={`${key} w-full !bg-primary !text-on-primary`} disabled={busy || !password}
                            onClick={() => void submit()}>Switch</button>
                    </div>
                ) : <div className="grid grid-cols-3 gap-2">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button key={d} type="button" className={key} disabled={busy} onClick={() => press(d)}>{d}</button>)}
                    <button type="button" className={key} disabled={busy || !pin} onClick={() => setPin(p => p.slice(0, -1))} aria-label="Delete">⌫</button>
                    <button type="button" className={key} disabled={busy} onClick={() => press('0')}>0</button>
                    <button type="button" className={`${key} !bg-primary !text-on-primary`} disabled={busy || pin.length < 4} onClick={() => void submit()} aria-label="OK">OK</button>
                </div>}
                <div className="flex justify-between mt-4 text-sm">
                    <button type="button" className="font-semibold text-primary"
                        onClick={() => { setMode(mode === 'switch' ? 'set' : 'switch'); setPin(''); setMsg(null); setAskPassword(false); setPassword(''); }}>
                        {mode === 'switch' ? (hasPin ? 'Change my PIN' : 'Set my PIN') : 'Back'}
                    </button>
                    <button type="button" className="text-brand-text-muted hover:text-brand-text" onClick={onClose}>Close</button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default SwitchCashierModal;
