import { describe, expect, it } from 'vitest';
import { broadcastPriority, nextBroadcast } from './broadcasts';
import type { Announcement } from '../types';

const n = (id: string, over: Partial<Announcement> = {}): Announcement =>
    ({ id, title: id, message: '', createdAt: '2026-12-19T08:00:00Z', type: 'system_priority', isRead: false, ...over });

describe('broadcasts', () => {
    it('shows the newest unread one', () => {
        expect(nextBroadcast([n('a', { isRead: true }), n('b'), n('c')])?.id).toBe('b');
    });
    it('puts urgent ahead of newer ones', () => {
        expect(nextBroadcast([n('a'), n('b', { priority: 'urgent' })])?.id).toBe('b');
    });
    it('ignores ordinary notifications', () => {
        expect(nextBroadcast([n('a', { type: 'info' }), n('b', { type: 'system_targeted' })])).toBeNull();
    });
    it('reads a missing or unknown priority as information', () => {
        expect(broadcastPriority({})).toBe('info');
        expect(broadcastPriority({ priority: 'loud' })).toBe('info');
    });
});
