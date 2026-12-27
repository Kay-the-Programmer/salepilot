import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CartItem, OpenTab, Product } from '../../../types';

const http = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), patch: vi.fn() }));
// The real one opens the browser's database, which is not here.
vi.mock('@/services/api', () => ({ api: http }));
vi.mock('../../../services/api', () => ({ api: http }));

import { activeBillOf, billLines, lineIdOf, type ActiveBill } from './billModel';
import { useTillCart } from './useTillCart';
import { claimUnchangedTab } from '../../../services/tabs';

const line = (productId: string, price: number, quantity: number) => ({ id: `${productId}${price}`, tabId: 't4', productId, name: productId, price, quantity });
const bill = (items = [line('beer', 25, 4), line('beer', 30, 2), line('stew', 95, 1)]) =>
    ({ id: 't4', label: 'Table 4', status: 'open', openedAt: '', items, itemCount: 0, subtotal: 0 } as unknown as OpenTab);
const inCart = (productId: string, price: number, quantity: number, listPrice?: number) =>
    ({ productId, name: productId, sku: productId, price, quantity, stock: 50, listPrice } as CartItem);
const onTill = [inCart('beer', 25, 4), inCart('beer', 30, 2), inCart('stew', 95, 1)];
const beer = { id: 'beer', name: 'beer', sku: 'beer', price: 30, stock: 50, status: 'active' } as unknown as Product;

/** The till's cart code as it stands with this cart and this bill. */
const till = (cart: CartItem[], activeTab: ActiveBill | null, over: Record<string, unknown> = {}) => {
    const state = { cart, activeTab, toasts: [] as string[], held: [] as any[] };
    const base: Record<string, unknown> = {
        cart, activeTab, heldSales: [], searchTerm: '', activeCategory: 'All Items', hospitality: true, discount: '0', discountType: 'amount',
        setCart: (v: any) => { state.cart = typeof v === 'function' ? v(state.cart) : v; },
        setActiveTab: (v: any) => { state.activeTab = v; },
        setHeldSales: (v: any) => { state.held = v; },
        showToast: (m: string) => { state.toasts.push(m); },
        refreshTabs: async () => {}, dropOrdersRef: { current: vi.fn() }, handleContinuousScanRef: { current: null }, ...over,
    };
    const screen = new Proxy(base, { get: (t, k: string) => (k in t ? t[k] : () => {}) });
    let hook!: ReturnType<typeof useTillCart>;
    const Till = () => { hook = useTillCart({ products: [beer], customers: [], storeSettings: {}, categories: [] } as any, screen as any); return null; };
    renderToStaticMarkup(<Till />);
    return { hook, state, dropped: base.dropOrdersRef as { current: ReturnType<typeof vi.fn> } };
};

beforeEach(() => { http.post.mockReset(); http.post.mockResolvedValue(bill()); });

describe('putting a cart back on its bill', () => {
    it('sends only what is new', async () => {
        const { hook } = till([...onTill.slice(1), inCart('beer', 25, 6), inCart('soda', 10, 1, 10)], activeBillOf(bill()));
        await hook.saveCartToBill();
        expect(http.post).toHaveBeenCalledTimes(1);
        expect(http.post.mock.calls[0][0]).toBe('/hospitality/tabs/t4/items');
        expect(http.post.mock.calls[0][1]).toEqual({ items: [{ productId: 'beer', quantity: 2 }, { productId: 'soda', quantity: 1 }] });
    });

    it('sends nothing when nothing was added, or something was taken out', async () => {
        const same = till(onTill, activeBillOf(bill()));
        await same.hook.saveCartToBill();
        expect(same.state.toasts[0]).toContain('already on Table 4');
        const less = till(onTill.slice(1), activeBillOf(bill()));
        await less.hook.saveCartToBill();
        expect(less.state.toasts[0]).toContain('taken out');
        expect(http.post).not.toHaveBeenCalled();
    });
});

describe('claiming a bill', () => {
    it('goes ahead when it is as it was', async () => {
        await claimUnchangedTab(activeBillOf(bill()));
        expect(http.post.mock.calls.map(c => c[0])).toEqual(['/hospitality/tabs/t4/claim']);
    });

    it('stops and hands it back when another till added a round', async () => {
        const mine = activeBillOf(bill());
        http.post.mockResolvedValue(bill([line('beer', 25, 5), line('beer', 30, 2), line('stew', 95, 1)]));
        await expect(claimUnchangedTab(mine)).rejects.toThrow('has changed');
        expect(http.post.mock.calls.map(c => c[0])).toEqual(['/hospitality/tabs/t4/claim', '/hospitality/tabs/t4/release']);
    });
});

describe('the cart and its bill', () => {
    it('a new sale in an emptied till drops the bill', () => {
        const { hook, state, dropped } = till([], activeBillOf(bill()));
        hook.addToCart(beer);
        expect(state.activeTab).toBeNull();
        expect(dropped.current).toHaveBeenCalled();
        expect(state.cart).toHaveLength(1);
    });

    it('one product at two prices is two lines, each its own', () => {
        const add = till(onTill, activeBillOf(bill()));
        add.hook.addToCart(beer);
        expect(add.state.cart.reduce((n, i) => n + i.quantity, 0)).toBe(8);
        const edit = till(onTill, activeBillOf(bill()));
        edit.hook.updateQuantity(lineIdOf(onTill[1]), 3);
        expect(edit.state.cart.map(i => i.quantity)).toEqual([4, 3, 1]);
        const drop = till(onTill, activeBillOf(bill()));
        drop.hook.removeFromCart(lineIdOf(onTill[0]));
        expect(drop.state.cart.map(i => i.price)).toEqual([30, 95]);
    });

    it('a held sale keeps its bill and brings it back', () => {
        const mine = activeBillOf(bill());
        const { hook, state } = till(onTill, mine);
        hook.handleHoldSale();
        expect(state.held[0].bill).toEqual(mine);
        const back = till([], null, { heldSales: state.held });
        back.hook.handleRecallSale(0);
        expect(back.state.activeTab?.lines).toEqual(billLines(bill()));
    });
});
