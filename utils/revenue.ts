import { Sale } from '../types';
import { num, round2 } from './money';

/**
 * What ONE sale was worth, for lists that show sales or customers one by one.
 *
 * Totals and profit are never added up here: they are the server's, from the
 * ledger (GET /metrics, /reports/dashboard, /accounting/summary), because this
 * device holds only some of the sales and none of the stock losses.
 *
 * Same definition as `s-back/src/utils/revenue.ts`:
 *   accrual · without tax · net of discount · cancelled sales are zero
 *
 * {@link saleRevenue} leaves refunds in, as the server does: a refund belongs
 * to the day it happens. {@link saleNetOfRefunds} takes them off.
 */

/** Cancelled sales never happened, financially. */
export const isCancelled = (s: Sale): boolean =>
    (s as { fulfillmentStatus?: string }).fulfillmentStatus === 'cancelled';

/**
 * Sale-level revenue: what the customer agreed to pay, before tax and after
 * the order discount. Zero for a cancelled sale.
 */
export const saleRevenue = (s: Sale): number => {
    if (isCancelled(s)) return 0;
    return Math.max(0, num(s.subtotal) - num((s as { discount?: number }).discount));
};

/**
 * What a sale came to in full: refunds put back, and the part paid with store
 * credit counted. `total` as `/sales` sends it has both taken off.
 */
export const fullAmountOfSale = (s: Pick<Sale, 'total' | 'originalTotal' | 'totalRefunded' | 'storeCreditUsed'>): number =>
    round2((num(s.originalTotal) || num(s.total) + num(s.totalRefunded)) + num(s.storeCreditUsed));

/**
 * The share of a sale that survived refunds, 0–1.
 *
 * Measured against what the GOODS cost the customer, which is what a refund is
 * worked out on: the full amount less the delivery fee. By the total alone, a
 * K50 refund on a K100 sale half paid with store credit read as all of it.
 */
export const survivingFraction = (s: Sale): number => {
    const refunded = num(s.totalRefunded);
    if (refunded <= 0) return 1;
    const goods = fullAmountOfSale(s) - num((s as { deliveryFee?: number }).deliveryFee);
    return goods > 0 ? 1 - Math.min(1, refunded / goods) : 1;
};

/** Sale-level revenue with the refunded share taken off. */
export const saleNetOfRefunds = (s: Sale): number => saleRevenue(s) * survivingFraction(s);
