import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import TwoStepSetup from '../../components/superadmin/TwoStepSetup';
import { Sk } from '../../components/ui/Skeleton';

type Overview = {
    counts: Record<string, { day: number; week: number }>;
    sources: { ip: string; count: number; lastAt: string }[];
    events: { id: string; at: string; kind: string; email: string | null; ip: string | null; detail: string | null }[];
};

const KINDS: Record<string, string> = {
    signup: 'New account',
    signup_blocked: 'Sign-up blocked',
    login_failed: 'Wrong password',
    two_step_failed: 'Wrong two-step code',
    rate_limited: 'Too many tries',
    google_rejected: 'Google sign-in refused',
    new_device: 'Admin on a new device',
};
const when = (iso: string) => new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** What has been tried against SalePilot lately, and the super admin's own second step. */
const SuperAdminSecurity: React.FC = () => {
    const [data, setData] = useState<Overview | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        api.get<Overview>('/superadmin/security')
            .then(r => { if (live) setData(r); })
            .catch(e => { if (live) setError(e?.message || 'Could not load this.'); });
        return () => { live = false; };
    }, []);

    return (
        <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-5">
            <div>
                <h1 className="text-2xl font-extrabold text-brand-text">Security</h1>
                <p className="text-sm text-brand-text-muted">Sign-ups, failed sign-ins and blocked attempts. Kept for 90 days.</p>
            </div>
            <TwoStepSetup />
            {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
            {!data && !error && <Sk h={160} style={{ borderRadius: 16 }} />}
            {data && (
                <>
                    <dl className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {Object.entries(KINDS).map(([kind, label]) => (
                            <div key={kind} className="bg-surface border border-brand-border rounded-2xl p-4">
                                <dt className="text-xs font-semibold text-brand-text-muted">{label}</dt>
                                <dd className="text-xl font-extrabold text-brand-text">{data.counts[kind]?.day ?? 0}</dd>
                                <dd className="text-xs text-brand-text-muted">last 24 hours, {data.counts[kind]?.week ?? 0} this week</dd>
                            </div>
                        ))}
                    </dl>
                    {data.sources.length > 0 && (
                        <section className="bg-surface border border-brand-border rounded-2xl p-5">
                            <h2 className="text-lg font-extrabold text-brand-text">Where trouble came from today</h2>
                            <ul className="mt-2 divide-y divide-brand-border text-sm">
                                {data.sources.map(s => (
                                    <li key={s.ip} className="py-2 flex justify-between gap-3">
                                        <span className="text-brand-text break-all">{s.ip}</span>
                                        <span className="text-brand-text-muted shrink-0">{s.count} · last {when(s.lastAt)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                    <section className="bg-surface border border-brand-border rounded-2xl p-5">
                        <h2 className="text-lg font-extrabold text-brand-text">Latest</h2>
                        {data.events.length === 0 && <p className="mt-2 text-sm text-brand-text-muted">Nothing recorded yet.</p>}
                        <ul className="mt-2 divide-y divide-brand-border text-sm">
                            {data.events.map(e => (
                                <li key={e.id} className="py-2 flex flex-wrap justify-between gap-x-3">
                                    <span className="text-brand-text font-semibold">{KINDS[e.kind] || e.kind}</span>
                                    <span className="text-brand-text-muted">{when(e.at)}</span>
                                    <span className="w-full text-brand-text-muted break-all">{[e.email, e.ip, e.detail].filter(Boolean).join(' · ')}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                </>
            )}
        </div>
    );
};

export default SuperAdminSecurity;
