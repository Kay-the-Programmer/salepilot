import React, { useCallback, useEffect, useState } from 'react';
import type { Product, StoreSettings, User } from '../../types';
import StandaloneShell from '../../components/standalone/StandaloneShell';
import { useConfirm } from '../../components/ui/useConfirm';
import { useGuardedAction } from '../../hooks/useGuardedAction';
import useSyncStatus from '../../hooks/useSyncStatus';
import { getUnsentChanges, removeFailedMutation, SYNC_CHANGE_EVENT } from '../../services/api';
import type { SyncQueueItem } from '../../services/dbService';
import { describeUnsentChange } from '../../utils/unsentChange';

interface UnsentChangesPageProps {
  user: User;
  storeSettings?: StoreSettings | null;
  products: Product[];
  /** Send the failed changes again: all of them, or one. */
  onRetry: (id?: number) => Promise<void>;
}

const when = (ts: number) =>
  new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const TEXT_BTN = 'h-10 px-3 rounded-full text-sm font-semibold hover:m3-bg-surface-high transition active:scale-95 disabled:opacity-50';

/**
 * What this device still holds: changes the server refused, with the reason and
 * a way to send them again, and changes that are only waiting for a connection.
 */
const UnsentChangesPage: React.FC<UnsentChangesPageProps> = ({ user, storeSettings, products, onRetry }) => {
  const { confirm } = useConfirm();
  const { online, syncing } = useSyncStatus();
  const [changes, setChanges] = useState<{ failed: SyncQueueItem[]; waiting: SyncQueueItem[] } | null>(null);
  const [unreadable, setUnreadable] = useState(false);

  const load = useCallback(() => {
    getUnsentChanges().then(c => { setChanges(c); setUnreadable(false); }, () => setUnreadable(true));
  }, []);
  useEffect(() => {
    load();
    window.addEventListener(SYNC_CHANGE_EVENT, load);
    return () => window.removeEventListener(SYNC_CHANGE_EVENT, load);
  }, [load]);

  const describe = (item: SyncQueueItem) =>
    describeUnsentChange(item, storeSettings, id => products.find(p => p.id === id)?.name);

  const [retry, retrying] = useGuardedAction(onRetry);
  const [remove] = useGuardedAction(async (item: SyncQueueItem) => {
    const { title, detail } = describe(item);
    const ok = await confirm({
      title: 'Remove this change?',
      message: `${[title, detail].filter(Boolean).join(' · ')} was never saved to your shop, and it will be gone for good.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (ok && item.id != null) await removeFailedMutation(item.id);
  });

  // A refused sale is money that was taken, so a cashier cannot make it disappear.
  const canRemove = user.role === 'admin' || user.role === 'superadmin';
  const busy = retrying || syncing;
  const failed = changes?.failed ?? [];
  const waiting = changes?.waiting ?? [];

  const row = (item: SyncQueueItem, isFailed: boolean) => {
    const { title, detail } = describe(item);
    return (
      <li key={item.id} className="px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold m3-text-on-surface">{title}</h3>
          <span className="text-xs m3-text-on-surface-variant shrink-0">{when(item.timestamp)}</span>
        </div>
        {detail && <p className="text-sm m3-text-on-surface-variant mt-0.5 break-words">{detail}</p>}
        {isFailed && (
          <>
            <p className="text-sm m3-text-error mt-1 break-words">{item.lastError || 'The server refused it without saying why.'}</p>
            <div className="flex gap-1 mt-1 -ml-3">
              <button type="button" className={`${TEXT_BTN} m3-text-primary`} disabled={!online || busy} onClick={() => retry(item.id)}>Try again</button>
              {canRemove && <button type="button" className={`${TEXT_BTN} m3-text-error`} disabled={busy} onClick={() => remove(item)}>Remove</button>}
            </div>
          </>
        )}
      </li>
    );
  };

  const list = (items: SyncQueueItem[], isFailed: boolean) => (
    <ul className="m3-bg-surface-lowest rounded-2xl border m3-border-outline-variant divide-y divide-[var(--m3-outline-variant)]">
      {items.map(item => row(item, isFailed))}
    </ul>
  );

  return (
    <StandaloneShell title="Unsent changes">
      <div className="px-4 md:px-8 py-5 max-w-2xl mx-auto w-full pb-24 md:pb-8 space-y-6">
        {!online && (
          <p role="status" className="text-sm m3-text-on-surface-variant">You are offline. Changes will be sent when you are back online.</p>
        )}

        {unreadable && (
          <div role="alert" className="flex items-center justify-between gap-3 text-sm m3-text-on-surface">
            Could not read the changes kept on this device.
            <button type="button" className={`${TEXT_BTN} m3-text-primary`} onClick={load}>Try again</button>
          </div>
        )}

        {failed.length > 0 && (
          <section>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold m3-text-on-surface">Not saved</h2>
              {failed.length > 1 && (
                <button type="button" className={`${TEXT_BTN} m3-text-primary`} disabled={!online || busy} onClick={() => retry()}>
                  Try all {failed.length} again
                </button>
              )}
            </div>
            <p className="text-sm m3-text-on-surface-variant mt-0.5 mb-3">
              These are kept on this device. Do not enter them twice.{!canRemove && ' If one keeps failing, show it to the shop owner.'}
            </p>
            {list(failed, true)}
          </section>
        )}

        {waiting.length > 0 && (
          <section>
            <h2 className="text-lg font-bold m3-text-on-surface">Waiting to be sent</h2>
            <p className="text-sm m3-text-on-surface-variant mt-0.5 mb-3">These go by themselves. Keep SalePilot open on this device.</p>
            {list(waiting, false)}
          </section>
        )}

        {changes && !unreadable && failed.length + waiting.length === 0 && (
          <div className="text-center py-20 m3-text-on-surface-variant">
            <span className="material-symbols-outlined" style={{ fontSize: 44 }} aria-hidden="true">check_circle</span>
            <h2 className="mt-3 text-base font-semibold m3-text-on-surface">Everything is saved</h2>
            <p className="mt-1 text-sm">Nothing on this device is waiting to be sent.</p>
          </div>
        )}
      </div>
    </StandaloneShell>
  );
};

export default UnsentChangesPage;
