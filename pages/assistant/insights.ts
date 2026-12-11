/**
 * Currency, greeting and money formatting for the Business Agent surfaces.
 *
 * This file used to hold a whole insights engine: three "bento" cards and a
 * summary line, computed on the client from whatever products, sales and
 * customers the host had already loaded. It was deleted when the assistant
 * became a deterministic agent, and the reason is worth keeping.
 *
 * Those cards were a SECOND OPINION. They applied their own idea of "low
 * stock", their own window for "today" and their own rounding, all in
 * JavaScript, against rows the host happened to have in memory — while the
 * server answered the same questions with its own rules and the shop's own
 * thresholds. Two engines for one figure means a shopkeeper can be told two
 * things about one number, and neither screen can say which is right.
 *
 * The dashboard now renders the agent's monitor sweep (GET /agent/monitor):
 * the same rules, the same thresholds and the same SQL that answer the
 * question when it is asked in words. What is left here is presentation —
 * nothing in this file decides anything about the business.
 */
import type { StoreSettings } from '../../types';
import { formatCurrency } from '../../utils/currency';

export interface CurrencyContext {
  symbol: string;
  code: string;
  position: 'before' | 'after';
}

/**
 * Money inside the assistant's prose — "You sold K12,400 today", so no
 * trailing `.00` and whole units from a thousand up. That rounding is the
 * only thing particular to it; the grouping and the sign now come from the
 * one formatter, so a figure the assistant quotes matches the screen the
 * reader checks it against.
 */
export const formatMoney = (amount: number, c: CurrencyContext): string =>
  formatCurrency(amount, { currency: { symbol: c.symbol, position: c.position } }, { round: true });

export const greetingWord = (d = new Date()): string => {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export const currencyFromSettings = (settings: StoreSettings | null): CurrencyContext => ({
  symbol: settings?.currency?.symbol || '$',
  code: settings?.currency?.code || 'USD',
  position: settings?.currency?.position || 'before',
});
