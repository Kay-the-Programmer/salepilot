import { describe, it, expect } from 'vitest';
import { STANDALONE_APPS, isUnlocked, getLaunchableApps, LauncherProgress } from './standaloneApps';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-17T12:00:00Z');
const fresh: LauncherProgress = { customers: 0, firstSaleAt: null, staff: 1, shops: 1 };

describe('launcher places', () => {
    it('keeps the home screen to a handful of places for an owner', () => {
        const home = getLaunchableApps({ role: 'admin' }, { businessMode: 'retail' } as any).filter(a => a.place === 'home');
        expect(home.map(a => a.route)).toEqual(['pos', 'dash', 'crm', 'inv', 'books']);
    });

    it('gives every inside app a parent that is a home app', () => {
        const homes = new Set(STANDALONE_APPS.filter(a => a.place === 'home').map(a => a.route));
        for (const a of STANDALONE_APPS.filter(x => x.place === 'inside')) {
            expect(homes.has(a.parent!), a.name).toBe(true);
        }
    });
});

describe('isUnlocked', () => {
    it('shows everything when progress is unknown', () => {
        expect(isUnlocked({ unlock: 'twoWeeksSelling' }, null, NOW)).toBe(true);
    });

    it('hides Customers until the first customer is saved', () => {
        expect(isUnlocked({ unlock: 'firstCustomer' }, fresh, NOW)).toBe(false);
        expect(isUnlocked({ unlock: 'firstCustomer' }, { ...fresh, customers: 1 }, NOW)).toBe(true);
    });

    it('opens Books after two weeks of selling', () => {
        const at = (days: number) => ({ ...fresh, firstSaleAt: new Date(NOW - days * DAY).toISOString() });
        expect(isUnlocked({ unlock: 'twoWeeksSelling' }, fresh, NOW)).toBe(false);
        expect(isUnlocked({ unlock: 'twoWeeksSelling' }, at(13), NOW)).toBe(false);
        expect(isUnlocked({ unlock: 'twoWeeksSelling' }, at(14), NOW)).toBe(true);
    });

    it('never locks an app without an unlock rule', () => {
        expect(isUnlocked({}, fresh, NOW)).toBe(true);
    });
});
