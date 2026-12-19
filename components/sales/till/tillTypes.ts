import { User, Product, Customer, Sale, StoreSettings, Category, Return } from '@/types';

// What the till's hooks and views share.

/**
 * The quantity ceiling for an item that does not count stock.
 *
 * Finite on purpose: the cart is persisted to localStorage, and JSON turns
 * Infinity into null, which the clamp on reload would read as zero and use to
 * empty the line. No till ever rings up nine thousand of anything, so this is a
 * ceiling in name only.
 */
export const UNCOUNTED_CAP = 9999;

/** The till's places: selling, open bills, orders coming in, sales history. */
export type PosView = 'sell' | 'history' | 'tabs' | 'orders';

export interface SalesPageProps {
    user: User;
    products: Product[];
    customers: Customer[];
    onProcessSale: (sale: Sale) => Promise<Sale | null>;
    isLoading: boolean;
    storeSettings: StoreSettings;
    onOpenSidebar?: () => void;
    onLogout?: () => void;
    categories: Category[];
    onProcessReturn: (returnInfo: Return) => void;
    /** Refetch app-wide data when a sale moves between days (date correction). */
    onSaleChanged?: () => void;
    /** Open on a specific view — /pos/history deep-links Sales History & Refunds. */
    /** 'tabs' = open bills, reached at /pos/bills (the Open bills metric links there). */
    initialView?: 'sell' | 'history' | 'orders' | 'tabs';
    /** Which Orders tab to open on (/pos/orders?tab=online). */
    initialOrdersTab?: 'table' | 'online';
    /** Receipt setup writes store settings; this keeps the app's copy in step
     *  so the next receipt prints the header that was just configured. */
    onSettingsSaved?: (settings: StoreSettings) => void;
    /**
     * Saves a name and number captured at the till straight into Customers.
     * Answers with the saved record, or null when it could only be queued —
     * see CustomerSelect.
     */
    onCreateCustomer?: (details: { name: string; phone: string; isWholesale?: boolean }) => Promise<Customer | null>;
    /** Marks or unmarks a wholesale buyer. Owners and managers only. */
    onSetWholesaleBuyer?: (customer: Customer, isWholesale: boolean) => Promise<Customer | null>;
}
