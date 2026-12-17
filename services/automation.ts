import { api } from './api';

/** Client for /api/automation — the deterministic store automations (s-back services/automation.ts). */

export interface ReorderPointRow {
    productId: string; name: string; sku: string; unitOfMeasure: string;
    supplierName: string | null; stock: number; current: number; currentIsShopDefault: boolean;
    learned: number; unitsSold30: number; leadTimeDays: number;
}

export type StockIssueKind = 'negative_stock' | 'selling_at_zero' | 'missing_cost' | 'below_cost' | 'dead_stock';

export interface StockHealthRow {
    kind: StockIssueKind; severity: 'high' | 'medium' | 'low';
    fix: 'count' | 'receive' | 'set_cost' | 'set_price' | 'discount';
    productId: string; name: string; sku: string; stock: number; price: number; costPrice: number | null;
}

export interface PriceSuggestionRow {
    productId: string; name: string; sku: string; price: number; costPrice: number;
    currentMargin: number; targetMargin: number; suggestedPrice: number; basedOnHistory: boolean;
}

export interface PriceForCost { price: number; margin: number; source: 'category' | 'store' | 'default' }

const fresh = { useCache: false };

export const automationApi = {
    reorderPoints: () => api.get<{ items: ReorderPointRow[] }>('/automation/reorder-points', fresh),
    applyReorderPoints: (productIds: string[]) =>
        api.post<{ applied: ReorderPointRow[] }>('/automation/reorder-points/apply', { productIds }, { skipQueue: true }),
    stockHealth: () => api.get<{ items: StockHealthRow[] }>('/automation/stock-health', fresh),
    prices: () => api.get<{ items: PriceSuggestionRow[] }>('/automation/prices', fresh),
    applyPrices: (productIds: string[]) =>
        api.post<{ applied: PriceSuggestionRow[] }>('/automation/prices/apply', { productIds }, { skipQueue: true }),
    priceForCost: (cost: number, categoryId?: string) =>
        api.get<PriceForCost>(`/automation/price-for-cost?cost=${encodeURIComponent(cost)}${categoryId ? `&categoryId=${encodeURIComponent(categoryId)}` : ''}`, fresh),
    barcode: (code: string) => api.get<{ found: boolean; product?: { id: string; name: string } }>(`/automation/barcode/${encodeURIComponent(code)}`, fresh),
    daySummary: (date?: string) =>
        api.get<{ date: string; title: string; message: string }>(`/automation/day-summary${date ? `?date=${date}` : ''}`, fresh),
};
