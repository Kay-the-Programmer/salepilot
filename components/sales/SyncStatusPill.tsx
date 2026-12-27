import React from 'react';
import { useNavigate } from 'react-router-dom';
import PosIcon from './PosIcon';
import useSyncStatus from '../../hooks/useSyncStatus';

/**
 * Connection and offline-queue state for the till.
 *
 * A cashier working through a network drop needs to know three things without
 * asking anyone: that the till is offline, that their sales were kept, and
 * that those sales eventually reached the server. The engine tracked all of
 * it already; this is the part that says so out loud.
 *
 * Deliberately quiet while everything is normal — online with an empty queue
 * renders nothing, so the top bar stays clear during an ordinary shift.
 *
 * Tapping it opens the list of what is waiting or was refused.
 */
const SyncStatusPill: React.FC = () => {
    const { online, pending, failed, syncing } = useSyncStatus();
    const navigate = useNavigate();

    if (online && pending === 0 && failed === 0 && !syncing) return null;

    const pill = (tone: string, icon: string, label: string, title: string) => (
        <span role="status">
            <button type="button" className={`sale__sync sale__sync--${tone}`} title={title} onClick={() => navigate('/account/unsent')}>
                <PosIcon name={icon} size={16} className={tone === 'syncing' ? 'sale__sync-spin' : undefined} />
                {label}
            </button>
        </span>
    );

    if (!online) {
        return pill('offline', 'cloud_off', pending > 0
            ? `Offline — ${pending} sale${pending === 1 ? '' : 's'} saved here`
            : 'Offline — sales are saved on this device',
        'No connection. Sales are stored on this device and sent automatically once you are back online.');
    }

    if (syncing) {
        return pill('syncing', 'sync', `Syncing${pending > 0 ? ` ${pending}` : ''}…`, 'Sending queued sales to the server.');
    }

    // Refused changes outrank waiting ones: only these need somebody to act.
    if (failed > 0) {
        return pill('failed', 'warning', `${failed} not saved`, 'The server refused these. Tap to see why and try again.');
    }

    // Online with a non-empty queue: the retry timer will pick these up.
    return pill('pending', 'cloud_upload', `${pending} waiting to sync`, 'These sales are saved on this device and are waiting to reach the server.');
};

export default SyncStatusPill;
