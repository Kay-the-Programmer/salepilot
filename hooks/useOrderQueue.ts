/**
 * The QR order pipeline, in one place.
 *
 * Every button that moves a customer's order along — Accept, Decline, Hand
 * back, and the "sold against this sale" stamp the till applies after payment —
 * lives here, with the queue state it reads and writes. The till page used to
 * carry all of it inline, which meant the rules for what Accept does were
 * spread over two hundred lines of a two-thousand-line screen and no two
 * callers guarded a double tap the same way.
 *
 * The pipeline itself is four moves and no more:
 *
 *   placed ──accept──> taken ──paid──> sold
 *      │                  └──hand back──> placed
 *      └──decline──> turned down
 *
 * Accept does one of two things depending on the till, and the hook decides
 * which so no screen has to: a venue running bills gets the lines on the
 * table's bill (where a second round from the same phone joins it); a shop
 * without bills gets them in the cart to ring up now, and the sale that
 * follows marks them sold.
 *
 * What makes it quick on a busy floor:
 *   - the server's answer is used as the new truth, so Accept moves the screen
 *     at once instead of waiting out a second round trip for a refresh;
 *   - one action per order at a time, so a double tap cannot fire two accepts
 *     and have the second come back "another till took this";
 *   - polling stops while the tab is hidden and catches up the moment it is
 *     looked at again, so a till parked on another screen is not asking ten
 *     times a minute for a queue nobody can see;
 *   - a background poll never shows a spinner, so the screen does not flicker
 *     "Loading…" at a waiter every ten seconds.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CustomerOrder } from '../types';
import {
    acceptOrder,
    fulfillOrder,
    getSettings as getQrSettings,
    isOrderConflict,
    listOrders as listQrOrders,
    qrErrorMessage,
    rejectOrder,
    releaseOrder,
} from '../services/qrOrdering';

/** How often the queue is asked for, while somebody can actually see it. */
const POLL_MS = 10000;

type Toast = (message: string, kind?: any, opts?: any) => void;

interface Options {
    /** Does accepting put the lines on the table's bill? (a venue running bills) */
    ontoBill: boolean;
    /** Re-read the bills, after an order lands on one. */
    refreshTabs: () => void;
    /** Take the order into the cart to ring up now (the no-bills path). */
    loadIntoCart: (order: CustomerOrder) => boolean | void;
    /** Show the bills screen, once an order is on one. */
    showBills: () => void;
    /** The store, so the "are we taking orders at all?" question is re-asked on a switch. */
    storeId?: string | null;
    /** True while the queue is the screen the user is looking at. */
    onScreen: boolean;
    showToast: Toast;
}

export interface OrderQueue {
    orders: CustomerOrder[];
    /** Still waiting for somebody. Kept as the orders, not a count: the alarm names the table. */
    waiting: CustomerOrder[];
    pendingCount: number;
    loading: boolean;
    error: string | null;
    /** Is this shop taking table orders at all? */
    enabled: boolean;
    /** The order an action is running on, so its buttons can go quiet. */
    busyId: string | null;
    refresh: () => Promise<void>;
    accept: (order: CustomerOrder) => Promise<void>;
    decline: (order: CustomerOrder, reason: string) => Promise<void>;
    handBack: (order: CustomerOrder) => Promise<void>;
    /** Orders sitting in the cart, waiting on a sale to settle them. */
    cartOrderIds: string[];
    /** Mark everything in the cart sold against this sale. Call it after the sale exists. */
    markSold: (saleId: string) => Promise<void>;
    /** Forget the cart's orders without settling them (the cart was cleared). */
    dropFromCart: () => void;
}

export const useOrderQueue = (opts: Options): OrderQueue => {
    const { ontoBill, refreshTabs, loadIntoCart, showBills, storeId, onScreen, showToast } = opts;

    const [orders, setOrders] = useState<CustomerOrder[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [enabled, setEnabled] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [cartOrderIds, setCartOrderIds] = useState<string[]>([]);

    /** A poll already in flight. A slow answer must not let the next one stack on it. */
    const polling = useRef(false);

    /**
     * Fetch the queue. `quiet` is every background poll: it still replaces the
     * list, it just does not claim the screen is loading.
     */
    const load = useCallback(async (quiet = false) => {
        if (polling.current) return;
        polling.current = true;
        if (!quiet) setLoading(true);
        try {
            setOrders(await listQrOrders('live'));
            setError(null);
        } catch (err: any) {
            // Table orders are deliberately online-only, for the same reason
            // bills are — see services/qrOrdering.ts.
            setError(qrErrorMessage(err, 'Could not load the table orders.'));
        } finally {
            polling.current = false;
            if (!quiet) setLoading(false);
        }
    }, []);

    const refresh = useCallback(() => load(false), [load]);

    /** Fold the server's own answer into the list, so the screen moves now. */
    const apply = useCallback((order: CustomerOrder) => {
        setOrders(prev => {
            const live = order.status === 'pending' || order.status === 'accepted';
            const without = prev.filter(o => o.id !== order.id);
            if (!live) return without;
            return [...without, order].sort((a, b) => (a.placedAt || '').localeCompare(b.placedAt || ''));
        });
    }, []);

    /**
     * One action per order at a time.
     *
     * A waiter taps Accept, nothing visibly happens for 300ms, and they tap
     * again — without this the second tap is a second accept, and the till
     * tells them a colleague took the order they are holding.
     */
    const run = useCallback(async (order: CustomerOrder, what: () => Promise<void>) => {
        if (busyId) return;
        setBusyId(order.id);
        try {
            await what();
        } finally {
            setBusyId(null);
        }
    }, [busyId]);

    // Is this shop taking table orders at all? Drives whether the queue is
    // offered in the till's menu, so a shop that has never heard of QR codes
    // sees nothing new.
    useEffect(() => {
        let cancelled = false;
        getQrSettings()
            .then(res => { if (!cancelled) setEnabled(res.settings?.enabled === true); })
            .catch(() => { /* an older server, or no permission: leave it hidden */ });
        return () => { cancelled = true; };
    }, [storeId]);

    /**
     * Poll while the shop is taking orders AND somebody could see the result.
     *
     * An order arriving rings a bell and puts a bar across the till, so the
     * wait between placing it and being heard is the thing to keep short. A
     * hidden tab, though, is a till in the corner of a bar: it catches up the
     * instant it is looked at, and asks nothing in the meantime.
     */
    useEffect(() => {
        if (!enabled && !onScreen) return;

        let timer = 0;
        const start = () => {
            if (timer) return;
            void load(true);
            timer = window.setInterval(() => load(true), POLL_MS);
        };
        const stop = () => {
            if (!timer) return;
            window.clearInterval(timer);
            timer = 0;
        };
        const onVisibility = () => (document.hidden ? stop() : start());

        if (!document.hidden) start();
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            stop();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [enabled, onScreen, load]);

    const waiting = useMemo(() => orders.filter(o => o.status === 'pending'), [orders]);

    /**
     * Take an order.
     *
     * The tap is the same tap on every till; what it does differs, and that
     * choice is made here once rather than in each screen that draws a button.
     */
    const accept = useCallback((order: CustomerOrder) => run(order, async () => {
        try {
            const res = await acceptOrder(order.id, ontoBill);
            apply(res.order);
            if (ontoBill) {
                refreshTabs();
                showToast(`On ${order.tableLabel}’s bill.`, 'success');
                showBills();
                return;
            }
            // The cart may already hold a sale; the page says so and the order
            // stays taken, where Hand back is the way out.
            if (loadIntoCart(res.order) === false) return;
            setCartOrderIds(prev => (prev.includes(res.order.id) ? prev : [...prev, res.order.id]));
        } catch (err: any) {
            // Somebody else got there first: that is news about the floor, not
            // a fault, so say who has it and show the queue as it really is.
            showToast(
                qrErrorMessage(err, 'Could not take that order.'),
                isOrderConflict(err) ? 'warning' : 'error',
            );
            void load(true);
        }
    }), [run, ontoBill, apply, refreshTabs, showToast, showBills, loadIntoCart, load]);

    const decline = useCallback((order: CustomerOrder, reason: string) => run(order, async () => {
        try {
            const res = await rejectOrder(order.id, reason);
            apply(res.order);
            showToast(`${order.tableLabel} declined.`, 'info');
        } catch (err: any) {
            showToast(qrErrorMessage(err, 'Could not decline that order.'), isOrderConflict(err) ? 'warning' : 'error');
            void load(true);
        }
    }), [run, apply, showToast, load]);

    const handBack = useCallback((order: CustomerOrder) => run(order, async () => {
        try {
            const res = await releaseOrder(order.id);
            apply(res.order);
            setCartOrderIds(prev => prev.filter(id => id !== order.id));
            showToast(`${order.tableLabel} is back in the queue.`, 'info');
        } catch (err: any) {
            showToast(qrErrorMessage(err, 'Could not hand that order back.'), isOrderConflict(err) ? 'warning' : 'error');
            void load(true);
        }
    }), [run, apply, showToast, load]);

    /**
     * The last move: the money is in, so the customer's phone should say sold.
     *
     * Cleared from the cart first and stamped in parallel — a table that
     * ordered four rounds should not wait on four round trips in a row while
     * the cashier is holding their change. A failure here costs the record,
     * not the money, so it is named rather than retried silently.
     */
    const markSold = useCallback(async (saleId: string) => {
        const ids = cartOrderIds;
        if (ids.length === 0) return;
        setCartOrderIds([]);
        const results = await Promise.allSettled(ids.map(id => fulfillOrder(id, saleId)));
        if (results.some(r => r.status === 'rejected')) {
            showToast(
                `Paid, but a table order is still showing as open. Mark it sold against ${saleId}.`,
                'warning',
            );
        }
        void load(true);
    }, [cartOrderIds, showToast, load]);

    const dropFromCart = useCallback(() => setCartOrderIds([]), []);

    return {
        orders, waiting, pendingCount: waiting.length, loading, error, enabled, busyId,
        refresh, accept, decline, handBack,
        cartOrderIds, markSold, dropFromCart,
    };
};

export default useOrderQueue;
