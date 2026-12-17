/**
 * The shop's TRADING day — the client half of s-back/src/utils/businessTime.
 *
 * A bar trades past midnight. With plain calendar days its 01:30 sales were
 * counted with the NEXT afternoon's shift, so the day-end figures of two
 * different shifts were mixed together. A shop sets the hour its day starts
 * (0–11; 0 is the calendar day); when it never chose, a restaurant/bar/cafe
 * gets 06:00 and a retail shop midnight — the same rule the server applies, so
 * the dashboard cards and the server reports cut the day at the same instant.
 */
import type { StoreSettings } from '../types';

export const DEFAULT_HOSPITALITY_DAY_START_HOUR = 6;
const HOUR = 3600000;
const KEY = 'salepilot.dayStartHour';

export const clampDayStartHour = (v: unknown): number => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 0 && n <= 11 ? n : 0;
};

export const dayStartHourOf = (settings?: Partial<StoreSettings> | null): number => {
    const stored = (settings as any)?.dayStartHour;
    if (stored === null || stored === undefined) {
        return settings?.businessMode === 'hospitality' ? DEFAULT_HOSPITALITY_DAY_START_HOUR : 0;
    }
    return clampDayStartHour(stored);
};

let current: number | null = null;

/** Called when store settings load or are saved. */
export const rememberDayStartHour = (settings?: Partial<StoreSettings> | null): void => {
    if (!settings) return;
    current = dayStartHourOf(settings);
    try { localStorage.setItem(KEY, String(current)); } catch { /* private mode */ }
};

export const forgetDayStartHour = (): void => {
    current = null;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
};

/** The active shop's day-start hour (0 until settings have loaded once). */
export const getDayStartHour = (): number => {
    if (current !== null) return current;
    try { current = clampDayStartHour(localStorage.getItem(KEY)); } catch { current = 0; }
    return current;
};

export const dayShiftMs = (): number => getDayStartHour() * HOUR;

/** Start (epoch ms) of the trading day containing `t`. */
export const startOfTradingDay = (t: number): number => {
    const shift = dayShiftMs();
    const d = new Date(t - shift);
    d.setHours(0, 0, 0, 0);
    return d.getTime() + shift;
};

/** Label for an hour, e.g. 6 → "06:00". */
export const hourLabel = (h: number): string => `${String(h).padStart(2, '0')}:00`;
