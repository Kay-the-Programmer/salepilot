import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, API_BASE_URL, getAuthHeaders, getCsrfHeader } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';

/**
 * Settings → Backups. Shop owner only (the server enforces it too).
 *
 * Backups go to the owner's own Google Drive; restore reads one back, or a file
 * downloaded earlier. Restore replaces the whole shop, so it asks for the shop
 * name typed out, and every restore can be undone from the history list.
 */

interface Run {
  id: string; kind: 'backup' | 'restore'; trigger: string; status: string;
  file_name: string | null; bytes: number | null; row_count: number | null;
  error: string | null; started_at: string; undoable: boolean;
}
interface Status {
  storeName: string;
  driveConfigured: boolean; connected: boolean; googleEmail: string | null; enabled: boolean;
  lastBackupAt: string | null; lastBackupStatus: string | null; lastBackupError: string | null;
  keep: number; intervalHours: number; runs: Run[];
}
interface RestorePoint { id: string; file_name: string; bytes: number; row_count: number; started_at: string; trigger: string; }

type Pending =
  | { kind: 'drive'; point: RestorePoint }
  | { kind: 'file'; file: File }
  | { kind: 'undo'; run: Run };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const size = (b: number | null) => (!b ? '' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const btn = 'px-4 py-2.5 rounded-xl text-sm font-semibold active:scale-95 transition disabled:opacity-50 disabled:pointer-events-none';
const primary = `${btn} m3-bg-primary m3-text-on-primary`;
const quiet = `${btn} border m3-border-outline-variant m3-text-on-surface`;

const BackupsCard: React.FC<{ inputCls: string }> = ({ inputCls }) => {
  const { showToast } = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [points, setPoints] = useState<RestorePoint[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [typed, setTyped] = useState('');
  const [denied, setDenied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const s = await api.get<Status>('/backups', { useCache: false });
      setStatus(s);
      if (s.connected) setPoints(await api.get<RestorePoint[]>('/backups/restore-points', { useCache: false }));
      else setPoints([]);
    } catch (e: any) {
      if (e?.status === 403) setDenied(true);
      else showToast(e?.message || 'Could not load backups.', 'error');
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  // Back from Google.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const d = q.get('drive');
    if (!d) return;
    const msg: Record<string, [string, 'success' | 'error']> = {
      connected: ['Google Drive connected. Your first backup is on its way.', 'success'],
      cancelled: ['Google Drive was not connected.', 'error'],
      expired: ['That took too long. Try connecting again.', 'error'],
      forbidden: ['Only the shop owner can connect Google Drive.', 'error'],
      failed: ['Google Drive could not be connected. Try again.', 'error'],
    };
    const [text, tone] = msg[d] || msg.failed;
    showToast(text, tone);
    window.history.replaceState(null, '', window.location.pathname);
    if (d === 'connected') setTimeout(load, 6000);
  }, [showToast, load]);

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e: any) { showToast(e?.message || 'Something went wrong.', 'error'); } finally { setBusy(null); }
  };

  const connect = () => act('connect', async () => {
    const { url } = await api.get<{ url: string }>('/backups/google/connect', { useCache: false });
    window.location.href = url;
  });
  const disconnect = () => act('disconnect', async () => {
    await api.delete('/backups/google', undefined, { skipQueue: true });
    showToast('Google Drive disconnected. Backups already in your Drive stay there.', 'success');
    await load();
  });
  const toggle = () => act('toggle', async () => {
    setStatus(await api.patch<Status>('/backups/settings', { enabled: !status?.enabled }, { skipQueue: true }) as Status);
  });
  const backupNow = () => act('run', async () => {
    const r = await api.post<{ rowCount: number }>('/backups/run', {}, { skipQueue: true }) as { rowCount: number };
    showToast(`Backed up ${r.rowCount.toLocaleString()} records to Google Drive.`, 'success');
    await load();
  });

  const download = () => act('download', async () => {
    const res = await fetch(`${API_BASE_URL}/backups/download`, { headers: { ...getAuthHeaders() }, credentials: 'include' });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'Download failed.');
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'salepilot-backup.salepilot.gz';
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  const runRestore = () => {
    if (!pending) return;
    act('restore', async () => {
      let res: Response;
      const auth = { ...getAuthHeaders(), ...getCsrfHeader() };
      if (pending.kind === 'file') {
        res = await fetch(`${API_BASE_URL}/backups/restore/upload`, {
          method: 'POST', credentials: 'include', body: pending.file,
          headers: { ...auth, 'Content-Type': 'application/octet-stream', 'X-Confirm-Store': encodeURIComponent(typed) },
        });
      } else {
        const path = pending.kind === 'drive' ? '/backups/restore' : `/backups/restore/${pending.run.id}/undo`;
        const body = pending.kind === 'drive' ? { runId: pending.point.id, confirm: typed } : { confirm: typed };
        res = await fetch(`${API_BASE_URL}${path}`, {
          method: 'POST', credentials: 'include', body: JSON.stringify(body),
          headers: { ...auth, 'Content-Type': 'application/json' },
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Restore failed. Nothing was changed.');
      showToast(`Restored ${Number(data.totalRows || 0).toLocaleString()} records. Reloading…`, 'success');
      setPending(null);
      // Every screen holds data from before the restore: start clean.
      setTimeout(() => window.location.reload(), 1200);
    });
  };

  const openConfirm = (p: Pending) => { setTyped(''); setPending(p); };

  if (denied) {
    return (
      <div className="rounded-2xl m3-bg-surface-lowest border m3-border-outline-variant p-5 text-sm m3-text-on-surface-variant">
        Backups and restores are managed by the shop owner. Ask them to set up Google Drive backups here.
      </div>
    );
  }
  if (!status) {
    return <div className="rounded-2xl m3-bg-surface-lowest border m3-border-outline-variant p-5 h-40 animate-pulse" />;
  }

  const storeName = status.storeName;
  const section = 'rounded-2xl m3-bg-surface-lowest border m3-border-outline-variant p-5 space-y-4';
  const failed = status.lastBackupStatus === 'failed';

  return (
    <div className="space-y-5">
      {/* Google Drive */}
      <div className={section}>
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl m3-bg-primary-fixed m3-text-primary flex items-center justify-center"><span className="material-symbols-outlined">cloud_upload</span></span>
          <div className="min-w-0">
            <p className="font-bold m3-text-on-surface">Back up to Google Drive</p>
            <p className="text-xs m3-text-on-surface-variant">
              A copy of your products, sales, customers and books goes to your own Drive every {status.intervalHours === 24 ? 'night' : `${status.intervalHours} hours`}. The newest {status.keep} are kept.
            </p>
          </div>
        </div>

        {!status.driveConfigured ? (
          <p className="text-sm m3-text-on-surface-variant">Google Drive backups are not switched on for SalePilot yet. You can still download a backup file below.</p>
        ) : !status.connected ? (
          <>
            <p className="text-sm m3-text-on-surface-variant">SalePilot only sees the backup folder it creates, nothing else in your Drive.</p>
            <button className={primary} onClick={connect} disabled={!!busy}>{busy === 'connect' ? 'Opening Google…' : 'Connect Google Drive'}</button>
          </>
        ) : (
          <>
            <div className="text-sm space-y-1">
              <p className="m3-text-on-surface">Connected{status.googleEmail ? <> as <strong>{status.googleEmail}</strong></> : null}</p>
              <p className={failed ? 'm3-text-error' : 'm3-text-on-surface-variant'}>
                Last backup: {when(status.lastBackupAt)}{failed ? ' — failed' : status.lastBackupAt ? ' — done' : ''}
              </p>
              {failed && status.lastBackupError && <p className="text-xs m3-text-error">{status.lastBackupError}</p>}
            </div>
            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="text-sm font-semibold m3-text-on-surface">Back up automatically</span>
              <span className={`relative w-12 h-7 rounded-full transition-colors ${status.enabled ? 'm3-bg-primary' : 'sp-track-off'}`}>
                <input type="checkbox" checked={status.enabled} onChange={toggle} disabled={!!busy} className="sr-only" />
                <span className="absolute top-1 w-5 h-5 rounded-full sp-knob shadow transition-all" style={{ left: status.enabled ? 24 : 4 }} />
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button className={primary} onClick={backupNow} disabled={!!busy}>{busy === 'run' ? 'Backing up…' : 'Back up now'}</button>
              {failed && <button className={quiet} onClick={connect} disabled={!!busy}>Reconnect</button>}
              <button className={quiet} onClick={disconnect} disabled={!!busy}>Disconnect</button>
            </div>
          </>
        )}
        <div className="pt-3 border-t m3-border-outline-variant">
          <button className={quiet} onClick={download} disabled={!!busy}>
            <span className="material-symbols-outlined align-middle text-base mr-1">download</span>
            {busy === 'download' ? 'Preparing…' : 'Download a backup file'}
          </button>
        </div>
      </div>

      {/* Restore */}
      <div className={section}>
        <div>
          <p className="font-bold m3-text-on-surface">Restore</p>
          <p className="text-xs m3-text-on-surface-variant">
            Puts the whole shop back to how it was when the backup was made. Anything recorded since is replaced, so do this when the shop is closed.
            A copy of the shop as it is now is kept first, so you can undo it.
          </p>
        </div>
        {points.length > 0 && (
          <ul className="divide-y m3-divide-outline-variant">
            {points.slice(0, 10).map(p => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold m3-text-on-surface">{when(p.started_at)}</p>
                  <p className="text-xs m3-text-on-surface-variant">{p.row_count?.toLocaleString()} records · {size(p.bytes)} · {p.trigger === 'scheduled' ? 'automatic' : 'manual'}</p>
                </div>
                <button className={quiet} onClick={() => openConfirm({ kind: 'drive', point: p })} disabled={!!busy}>Restore</button>
              </li>
            ))}
          </ul>
        )}
        <input ref={fileRef} type="file" accept=".gz" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openConfirm({ kind: 'file', file: f }); }} />
        <button className={quiet} onClick={() => fileRef.current?.click()} disabled={!!busy}>Restore from a file…</button>
      </div>

      {/* History */}
      {status.runs.length > 0 && (
        <div className={section}>
          <p className="font-bold m3-text-on-surface">History</p>
          <ul className="divide-y m3-divide-outline-variant">
            {status.runs.map(r => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm m3-text-on-surface">
                    <span className="font-semibold">{r.kind === 'backup' ? 'Backup' : r.trigger === 'undo' ? 'Undo restore' : 'Restore'}</span>
                    {' · '}{when(r.started_at)}
                  </p>
                  <p className={`text-xs ${r.status === 'failed' ? 'm3-text-error' : 'm3-text-on-surface-variant'}`}>
                    {r.status === 'running' ? 'In progress…' : r.status === 'failed' ? (r.error || 'Failed') : `${(r.row_count ?? 0).toLocaleString()} records`}
                  </p>
                </div>
                {r.kind === 'restore' && r.status === 'ok' && r.undoable && (
                  <button className={quiet} onClick={() => openConfirm({ kind: 'undo', run: r })} disabled={!!busy}>Undo</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {pending && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" onClick={() => busy !== 'restore' && setPending(null)}>
          <div className="w-full max-w-md rounded-2xl m3-bg-surface-lowest border m3-border-outline-variant shadow-xl p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <p className="text-lg font-bold m3-text-on-surface">
              {pending.kind === 'undo' ? 'Undo this restore?' : 'Restore the whole shop?'}
            </p>
            <p className="text-sm m3-text-on-surface-variant">
              {pending.kind === 'drive' && <>Your shop goes back to <strong>{when(pending.point.started_at)}</strong>. Sales, stock and changes since then are replaced.</>}
              {pending.kind === 'file' && <>Your shop goes back to the backup in <strong>{pending.file.name}</strong>. Everything recorded since it was made is replaced.</>}
              {pending.kind === 'undo' && <>Your shop goes back to how it was just before the restore of {when(pending.run.started_at)}. Anything recorded since that restore is replaced.</>}
              {' '}Tills that are offline should sync first.
            </p>
            <label className="block text-sm font-semibold m3-text-on-surface" htmlFor="bk-confirm">
              Type <strong>{storeName}</strong> to confirm
            </label>
            <input id="bk-confirm" className={inputCls} value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" autoFocus />
            <div className="flex justify-end gap-2">
              <button className={quiet} onClick={() => setPending(null)} disabled={busy === 'restore'}>Cancel</button>
              <button className={`${btn} m3-bg-error m3-text-on-error`} onClick={runRestore}
                disabled={busy === 'restore' || typed.trim().toLowerCase() !== storeName.trim().toLowerCase()}>
                {busy === 'restore' ? 'Restoring…' : pending.kind === 'undo' ? 'Undo restore' : 'Restore'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BackupsCard;
