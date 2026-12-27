import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Logo from '../assets/logo.png';
import LoginPage from './LoginPage';
import { api } from '../services/api';
import { getCurrentUser } from '../services/authService';
import { useSession } from '../hooks/useSession';
import type { User } from '../types';

interface ConnectRequest {
    app: { name: string; address: string };
    permissions: string[];
    account: { name: string; email: string };
    stores: { id: string; name: string }[];
    allowed: boolean;
    reason?: string;
}

/** Another site could put this page in a frame and trick somebody into pressing Allow. */
const framed = window.top !== window.self;

/**
 * "Allow this app to use your SalePilot account?"
 *
 * Another SalePilot app (the Stock Importer) sends people here to connect.
 * They sign in to SalePilot itself, so that app never sees a password, and it
 * gets a short-lived key of its own only after Allow is pressed. The server
 * checks who is asking and where the answer may be sent; this page shows it.
 */
export default function ConnectAppPage() {
    const [params] = useSearchParams();
    useSession();
    const [signedIn, setSignedIn] = useState<User | null>(null);
    const user = getCurrentUser() ?? signedIn;
    const [ask, setAsk] = useState<ConnectRequest | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const query = params.toString();
    const userId = user?.id;

    useEffect(() => {
        if (!userId || framed) return;
        let current = true;
        setAsk(null);
        setError(null);
        api.get<ConnectRequest>(`/connect/request?${query}`)
            .then(r => { if (current) setAsk(r); })
            .catch(e => { if (current) setError(e?.message || 'SalePilot could not be reached. Check your connection and reload.'); });
        return () => { current = false; };
    }, [query, userId]);

    if (framed) return null;
    if (!user) return <LoginPage onLogin={setSignedIn} />;

    const allow = async () => {
        setBusy(true);
        setError(null);
        try {
            const r = await api.post<{ redirectTo: string }>('/connect/approve', Object.fromEntries(params), { skipQueue: true });
            if (!('redirectTo' in r) || !r.redirectTo) throw new Error('You are offline. Connect to the internet and try again.');
            window.location.assign(r.redirectTo);
        } catch (e: any) {
            setError(e?.message || 'That did not work. Try again.');
            setBusy(false);
        }
    };

    return (
        <div className="min-h-screen overflow-y-auto bg-background flex items-center justify-center px-5 py-10">
            <main className="w-full max-w-[420px] rounded-2xl border border-brand-border bg-surface p-7 shadow-sm sm:p-8">
                <img src={Logo} alt="SalePilot" className="h-8 object-contain" />

                {!ask && !error && <p role="status" className="mt-6 text-sm text-brand-text-muted">Checking the request…</p>}

                {ask && (
                    <>
                        <h1 className="mt-6 text-xl font-bold text-brand-text">Connect {ask.app.name}?</h1>
                        <p className="mt-2 text-sm text-brand-text-muted">
                            Signed in as <strong className="font-semibold text-brand-text">{ask.account.name}</strong> ({ask.account.email}).
                        </p>
                        <h2 className="mt-6 text-sm font-semibold text-brand-text">It will be able to:</h2>
                        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-brand-text">
                            {ask.permissions.map(p => <li key={p}>{p}</li>)}
                        </ul>
                        <p className="mt-4 text-sm text-brand-text-muted">
                            {ask.stores.length
                                ? <>Shops: {ask.stores.map(s => s.name).join(', ')}.</>
                                : 'You have no shop yet. Set one up in SalePilot first.'}
                            {' '}It cannot see your sales, customers or password.
                        </p>
                        {!ask.allowed && <p role="alert" className="mt-5 text-sm font-semibold text-red-600 dark:text-red-400">{ask.reason}</p>}
                    </>
                )}

                {error && <p role="alert" className="mt-5 text-sm font-semibold text-red-600 dark:text-red-400">{error}</p>}

                {ask?.allowed && ask.stores.length > 0 && (
                    <button
                        type="button"
                        onClick={allow}
                        disabled={busy}
                        className="mt-7 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-on-primary disabled:opacity-60"
                    >
                        {busy ? 'Connecting…' : 'Allow'}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => window.history.back()}
                    disabled={busy}
                    className="mt-3 w-full rounded-xl border border-brand-border px-4 py-3 text-sm font-semibold text-brand-text disabled:opacity-60"
                >
                    Cancel
                </button>
                {ask && <p className="mt-5 text-xs text-brand-text-muted">You will go back to {ask.app.address}. You can disconnect there at any time.</p>}
            </main>
        </div>
    );
}
