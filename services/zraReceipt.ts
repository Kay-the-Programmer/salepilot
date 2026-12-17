import { api } from './api';
import type { ZraReceipt } from '../utils/receiptEscPos';

/**
 * The ZRA Smart Invoice details for a sale's receipt, or null when the sale
 * has no filing (the shop does not file with ZRA, or it is offline).
 *
 * A fresh sale is usually still being filed by the till's VSDC bridge, so this
 * waits up to `waitMs` for the number to land. Past that it returns the
 * pending filing and the receipt says the number is to follow - the customer
 * is never held at the counter for ZRA.
 */
export const fetchZraReceipt = async (saleId: string, waitMs = 4000): Promise<ZraReceipt | null> => {
    const deadline = Date.now() + waitMs;
    for (;;) {
        let found: ZraReceipt | null;
        try {
            found = await api.get<ZraReceipt>(`/zra/receipt/${encodeURIComponent(saleId)}`, { skipQueue: true } as any);
        } catch {
            return null; // 404 (no filing), 402 (not on the plan) or offline: print as before
        }
        if (!found || found.status === 'filed' || found.status === 'rejected' || Date.now() >= deadline) return found;
        await new Promise(r => setTimeout(r, 800));
    }
};
