import type { ActiveBill } from '@/components/sales/till/billModel';
import { useState, useCallback, useEffect, useRef } from 'react';
import { OpenTab, CustomerOrder, CartItem } from '@/types';
import { listTabs, tabErrorMessage } from '@/services/tabs';
import { useOrderQueue } from '@/hooks/useOrderQueue';
import { checkMemberPhone, confirmMemberPhone, lookupReward } from '@/services/qrOrdering';
import { useConfirm } from '@/components/ui/useConfirm';
import { UNCOUNTED_CAP, SalesPageProps } from '@/components/sales/till/tillTypes';
import type { TillScreen } from '@/components/sales/till/useTillScreen';

/** Open bills, orders arriving from QR codes, and the rewards customers bring to the counter. */
export const useTillOrders = (
    { products, customers, storeSettings }: SalesPageProps,
    till: TillScreen,
) => {
    const {
        showToast, cart, setCart, hospitality, discount, setDiscount, setDiscountType, setSelectedCustomer,
        setCustomerPhone, setCustomerNameInput, setCartView, posView, setPosView,
    } = till;

    /**
     * Open bills.
     *
     * The bill a table is drinking against lives on the SERVER, not in this
     * browser, which is the whole point: the waiter who opened Table 4 is not
     * the only person who will add to it or take its money. Held sales (below)
     * stay device-local and stay as they are — they are a different thing, for
     * a shop whose customer has gone back for a forgotten item.
     */
    const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);

    const [tabsLoading, setTabsLoading] = useState(false);

    const [tabsError, setTabsError] = useState<string | null>(null);

    /** The bill this cart belongs to, if it came off one. */
    const [activeTab, setActiveTab] = useState<ActiveBill | null>(null);

    const [savingToTab, setSavingToTab] = useState(false);

    const [billLabelPrompt, setBillLabelPrompt] = useState<string | null>(null);

    const refreshTabs = useCallback(async () => {
        if (!hospitality) return;
        setTabsLoading(true);
        try {
            setOpenTabs(await listTabs('live'));
            setTabsError(null);
        } catch (err: any) {
            // Bills are deliberately online-only (services/tabs.ts explains
            // why), so say so plainly instead of showing an empty floor.
            setTabsError(tabErrorMessage(err, 'Could not load the open bills.'));
        } finally {
            setTabsLoading(false);
        }
    }, [hospitality]);

    // Loaded on arrival and whenever the bills view is opened, so the count on
    // the menu button is honest.
    useEffect(() => { refreshTabs(); }, [refreshTabs]);

    /**
     * Let the till forget the orders it was ringing up, without deciding
     * anything about them on the server. A ref so `resetSale` stays stable.
     */
    const dropOrdersRef = useRef<() => void>(() => { });

    // --- Table orders (QR codes) -----------------------------------------
    //
    // Orders customers send from their phones. Like bills, they are SHARED
    // state that lives on the server, so they are polled rather than cached:
    // a queue showing what was true five minutes ago is a table nobody served.
    //
    // The queue, and every action that moves an order along, belong to one
    // hook. The till page only says what "take it into the cart" means here;
    // what Accept, Decline and Hand back DO is decided in one place, so the
    // alarm, the queue screen and the sale cannot drift apart.
    const queue = useOrderQueue({
        ontoBill: hospitality,
        refreshTabs,
        loadIntoCart: order => loadOrderIntoCart(order),
        showBills: () => setPosView('tabs'),
        storeId: storeSettings?.storeId,
        onScreen: posView === 'orders',
        showToast,
    });

    dropOrdersRef.current = queue.dropFromCart;

    /**
     * Put an accepted order into the cart, with the member attached and their
     * reward already applied.
     *
     * Attaching the customer is what earns them the points they were promised
     * when they signed up: the sale is only attributed if it carries their id.
     * Prices come off the ORDER, not the catalog — they were frozen when the
     * customer tapped send, and that is the figure they agreed to.
     */
    const loadOrderIntoCart = (order: CustomerOrder): boolean => {
        if (cart.length > 0) {
            // The order stays taken: Hand back, on the queue, is the way out.
            showToast('Finish or clear the current sale first.', 'warning');
            return false;
        }
        setActiveTab(null);
        setCart(order.items.map(line => {
            const product = products.find(pr => pr.id === line.productId);
            const tracks = line.trackStock !== false;
            return {
                productId: line.productId || '',
                name: line.name,
                sku: line.sku || product?.sku || '',
                price: line.price,
                quantity: line.quantity,
                stock: tracks ? (product?.stock ?? line.quantity) : UNCOUNTED_CAP,
                trackStock: tracks,
                unitOfMeasure: (line.unitOfMeasure as 'unit' | 'kg') || product?.unitOfMeasure,
                costPrice: line.costPrice ?? product?.costPrice,
                taxClass: (line.taxClass as CartItem['taxClass']) ?? product?.taxClass,
            } as CartItem;
        }));
        attachMember(order.customerId, order.customerName, order.customerPhone);
        applyOfferDiscount(order.offerDiscountPercent, order.offerLabel);
        setPosView('sell');
        setCartView('cart');
        showToast(`${order.tableLabel} is on the till.`, 'success');
        return true;
    };

    /**
     * Put the member on the sale.
     *
     * By id where the CRM record is already loaded; otherwise by name and
     * number, which the server matches on the last nine digits exactly as the
     * till does — so a customer is never silently given a second record.
     */
    const attachMember = (
        customerId?: string | null,
        name?: string | null,
        phone?: string | null,
    ) => {
        const known = customerId ? customers.find(c => c.id === customerId) : undefined;
        if (known) setSelectedCustomer(known);
        else if (name) setCustomerNameInput(name);
        if (phone) setCustomerPhone(phone);
    };

    /**
     * A reward code the customer is holding.
     *
     * Looked up first, applied as a discount, and only SPENT once the sale
     * exists — so a cashier who checks a code and then abandons the sale has
     * not burnt the customer's code. `rewardCode` carries it to that moment.
     */
    const [rewardCode, setRewardCode] = useState<string | null>(null);

    const [rewardLabel, setRewardLabel] = useState<string | null>(null);

    const [rewardBusy, setRewardBusy] = useState(false);

    const { confirm } = useConfirm();

    /** Six digits is a guest's phone asking to see points on a number already on file. */
    const confirmGuest = async (code: string) => {
        const guest = await checkMemberPhone(code);
        const yes = await confirm({
            title: `Is this ${guest.name}?`,
            message: `This phone wants to see the points and rewards for ${guest.phone}. They typed the name “${guest.typedName}”. Say yes only if you know it is them.`,
            confirmLabel: 'Yes, it is them',
        });
        if (!yes) return;
        await confirmMemberPhone(code);
        showToast(`${guest.name}'s points now show on their phone.`, 'success');
    };

    const useRewardCode = async (typed: string) => {
        const code = typed.trim();
        if (!code) return;
        setRewardBusy(true);
        try {
            if (/^\d{6}$/.test(code)) { await confirmGuest(code); return; }
            const found = await lookupReward(code);
            if (!found.ok || !found.reward) {
                showToast(found.reason || 'That code cannot be used.', 'warning');
                return;
            }
            // A discount the cashier keyed themselves wins: they are looking at
            // the customer and we are not.
            const keyed = parseFloat(discount) || 0;
            if (keyed > 0) {
                showToast(
                    `${found.reward.code} is good for ${found.reward.discountPercent}% off, `
                    + 'but there is already a discount on this sale. Clear it first.',
                    'warning',
                );
                return;
            }
            setDiscountType('percentage');
            setDiscount(String(found.reward.discountPercent));
            setRewardCode(found.reward.code);
            setRewardLabel(found.reward.label);
            showToast(`${found.reward.discountPercent}% off — ${found.reward.label}.`, 'success');
        } catch (err: any) {
            showToast(err?.message || 'Could not check that code.', 'error');
        } finally {
            setRewardBusy(false);
        }
    };

    const clearRewardCode = () => {
        setRewardCode(null);
        setRewardLabel(null);
        setDiscount('0');
        setDiscountType('amount');
    };

    /** Apply the reward the customer was already shown on their phone. */
    const applyOfferDiscount = (percent?: number | null, label?: string | null) => {
        const pct = Number(percent) || 0;
        if (pct <= 0) return;
        setDiscountType('percentage');
        setDiscount(String(pct));
        showToast(label || `${pct}% off applied.`, 'info');
    };

    useEffect(() => { if (posView === 'tabs') refreshTabs(); }, [posView, refreshTabs]);

    return {
        openTabs, tabsLoading, tabsError, activeTab, setActiveTab, savingToTab, setSavingToTab,
        billLabelPrompt, setBillLabelPrompt, refreshTabs, dropOrdersRef, queue, attachMember, rewardCode,
        setRewardCode, rewardLabel, setRewardLabel, rewardBusy, useRewardCode, clearRewardCode,
        applyOfferDiscount,
    };
};

export type TillOrders = ReturnType<typeof useTillOrders>;
