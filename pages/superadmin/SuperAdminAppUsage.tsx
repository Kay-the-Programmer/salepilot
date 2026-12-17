import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { STANDALONE_APPS } from '../../components/standalone/standaloneApps';

type Row = { app: string; shops: number; opens: number; shopDays: number; shareOfShops: number; lastUsed: string | null; byClient: Record<string, number> | null };
type Report = { days: number; activeShops: number; apps: Row[] };

/** Route segment → the name shops see. Routes not in the launcher show as-is. */
const NAMES: Record<string, string> = Object.fromEntries(STANDALONE_APPS.map(a => [a.route, a.name]));
const nameOf = (app: string) => NAMES[app] || app;

/** Below this share of active shops an app is worth a hard look. */
const CUT_LINE = 10;

/**
 * Which parts of SalePilot shops actually open. Least used first: the point
 * is to find what to cut, simplify or explain better. Counts come from one
 * counter per shop, app and day (no user ids, no content).
 */
const SuperAdminAppUsage: React.FC = () => {
    const [days, setDays] = useState(30);
    const [data, setData] = useState<Report | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        setData(null); setError(null);
        api.get<Report>(`/superadmin/analytics/app-usage?days=${days}`)
            .then(r => { if (live) setData(r); })
            .catch(e => { if (live) setError(e?.message || 'Could not load usage.'); });
        return () => { live = false; };
    }, [days]);

    // Launcher apps nobody opened at all don't appear in the counts, so add them as zeros.
    const rows: Row[] = data ? [
        ...STANDALONE_APPS.filter(a => a.page !== 'superadmin' && !data.apps.some(r => r.app === a.route))
            .map(a => ({ app: a.route, shops: 0, opens: 0, shopDays: 0, shareOfShops: 0, lastUsed: null, byClient: null })),
        ...data.apps.filter(r => r.app !== 'superadmin'),
    ] : [];

    return (
        <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold text-brand-text">App usage</h1>
                    <p className="text-sm text-brand-text-muted">
                        Which apps shops open, least used first.
                        {data ? ` ${data.activeShops} shop${data.activeShops === 1 ? '' : 's'} opened SalePilot in the last ${data.days} days.` : ''}
                    </p>
                </div>
                <div className="flex gap-1 rounded-full border border-brand-border p-1 bg-surface">
                    {[7, 30, 90].map(d => (
                        <button key={d} type="button" onClick={() => setDays(d)}
                            className={`px-3 h-8 rounded-full text-sm font-semibold ${days === d ? 'bg-primary text-on-primary' : 'text-brand-text-muted hover:text-brand-text'}`}>
                            {d} days
                        </button>
                    ))}
                </div>
            </div>

            {error && <p className="rounded-xl border border-red-300 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</p>}
            {!data && !error && <p className="text-sm text-brand-text-muted">Loading…</p>}
            {data && data.activeShops === 0 && (
                <p className="rounded-xl border border-brand-border bg-surface px-4 py-6 text-sm text-brand-text-muted text-center">
                    No usage recorded yet. Counting started with this release; give it a few days.
                </p>
            )}

            {data && data.activeShops > 0 && (
                <div className="rounded-2xl border border-brand-border bg-surface overflow-hidden">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-xs uppercase tracking-wider text-brand-text-muted border-b border-brand-border">
                                <th className="px-4 py-3">App</th>
                                <th className="px-4 py-3">Shops using it</th>
                                <th className="px-4 py-3 text-right">Opens</th>
                                <th className="px-4 py-3 text-right hidden md:table-cell">Last used</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(r => (
                                <tr key={r.app} className="border-b border-brand-border last:border-0">
                                    <td className="px-4 py-3">
                                        <span className="font-bold text-brand-text">{nameOf(r.app)}</span>
                                        {r.shareOfShops < CUT_LINE && (
                                            <span className="ml-2 inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                                {r.shops === 0 ? 'unused' : 'rarely used'}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            <div className="h-2 w-28 rounded-full bg-surface-variant overflow-hidden" aria-hidden="true">
                                                <div className="h-full bg-primary" style={{ width: `${Math.min(100, r.shareOfShops)}%` }} />
                                            </div>
                                            <span className="tabular-nums text-brand-text">{r.shops} · {Math.round(r.shareOfShops)}%</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-right tabular-nums">{r.opens.toLocaleString()}</td>
                                    <td className="px-4 py-3 text-right text-brand-text-muted hidden md:table-cell">{r.lastUsed || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <p className="text-xs text-brand-text-muted">
                One count per shop, app and day, with a repeat within five minutes counted once. No user names, products or customer data are collected.
                Apps marked rarely used are opened by fewer than {CUT_LINE}% of active shops.
            </p>
        </div>
    );
};

export default SuperAdminAppUsage;
