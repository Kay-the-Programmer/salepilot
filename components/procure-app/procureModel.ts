import { OPEN_STATUSES, countReorderItems, ReorderDraft } from '../purchase-orders/poModel';

/**
 * Procurement helpers. The summary figures (payables, overdue bills, orders on
 * the way) moved to the server's metrics layer (GET /metrics?scope=procure)
 * so they agree with Books and the home screen.
 *
 * PO domain logic (status, totals, reorder drafts) lives in the single source of
 * truth `components/purchase-orders/poModel`; re-exported here for existing
 * procure-app imports.
 */

export { OPEN_STATUSES, countReorderItems };
export type { ReorderDraft };
