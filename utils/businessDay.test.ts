import { describe, it, expect } from 'vitest';
import { rememberDayStartHour } from './businessDay';
import { windowFor, rangeDaysOf } from '../components/dash-app/dashboardModel';
describe('bar trading day', () => {
  it('02:00 today = last night; 15:00 = new day', () => {
    rememberDayStartHour({ businessMode: 'hospitality' } as any);
    const at2 = new Date(2026, 11, 17, 2, 0).getTime();
    const w = windowFor({ kind: 'preset', preset: 'today' } as any, at2);
    expect(new Date(w.start)).toEqual(new Date(2026, 11, 16, 6, 0));
    expect(rangeDaysOf(w.start, w.end).startDay).toBe('2026-12-16');
    const at15 = new Date(2026, 11, 17, 15, 0).getTime();
    expect(new Date(windowFor({ kind: 'preset', preset: 'today' } as any, at15).start)).toEqual(new Date(2026, 11, 17, 6, 0));
  });
});
