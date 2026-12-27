import React, { useCallback, useState, useRef, useEffect, useMemo } from 'react';
import { Product, OpenTab, CartItem } from '@/types';
import { restoreAt } from '@/utils/listRestore';
import { addToTab, openTab, tabErrorMessage, voidTab } from '@/services/tabs';
import { printBytes, getPaperWidth } from '@/services/thermalPrinter';
import { buildBillBytes } from '@/utils/billEscPos';
import { sellsAtTill } from '@/utils/itemKind';
import { sortSections } from '@/components/menu-app/menuModel';
import { MEMBER_SCAN_PREFIX } from '@/utils/memberCardImage';
import { api } from '@/services/api';
import { setPendingNewProduct } from '@/utils/pendingProduct';
import { UNCOUNTED_CAP, SalesPageProps } from '@/components/sales/till/tillTypes';
import { packForCode } from '@/components/sales/till/priceCart';
import { activeBillOf, lineIdOf, newForBill } from '@/components/sales/till/billModel';
import type { TillScreen } from '@/components/sales/till/useTillScreen';
import type { TillOrders } from '@/components/sales/till/useTillOrders';
import type { TillDesk } from '@/components/sales/till/useTillDesk';

/**
 * Ceiling on how many product cards the register grid renders at once.
 * Comfortably more than fills a till screen, far short of a large catalog.
 */
const POS_GRID_LIMIT = 100;

/** What is being sold: the cart, held sales and bills it comes from, and finding products to add. */
export const useTillCart = (
    { products, customers, storeSettings, categories }: SalesPageProps,
    till: TillScreen & TillOrders & TillDesk,
) => {
    const {
        navigate, showToast, cart, setCart, searchTerm, setSearchTerm, activeCategory, setActiveCategory,
        hospitality, discount, setDiscount, discountType, setDiscountType, heldSales, setHeldSales,
        selectedCustomer, setSelectedCustomer, customerPhone, setCustomerPhone, customerNameInput,
        setCustomerNameInput, setCartView, setPosView, activeTab, setActiveTab, setSavingToTab,
        setBillLabelPrompt, refreshTabs, dropOrdersRef, attachMember, setRewardCode, setRewardLabel,
        applyOfferDiscount, setAppliedStoreCredit, setCashReceived, setMobileMoneyNumber,
        setMobileMoneyTxnId, setShowOutOfStockModal, setOutOfStockProduct, handleContinuousScanRef,
    } = till;

    const roundQty = useCallback((q: number) => Math.round(q * 1000) / 1000, []);

    const getStepFor = useCallback((uom?: 'unit' | 'kg') => (uom === 'kg' ? 0.1 : 1), []);

    // Feedback for an add, without a toast: the cart line flashes, and a
    // screen reader hears it. A toast on every tap covered the header and
    // queued up behind fast scanning.
    const [lastAdded, setLastAdded] = useState<{ productId: string; tick: number; text: string } | null>(null);

    const markAdded = useCallback((productId: string, text: string) => {
        setLastAdded(prev => ({ productId, text, tick: (prev?.tick || 0) + 1 }));
        try { navigator.vibrate?.(8); } catch { /* not supported */ }
    }, []);

    const wholesale = storeSettings?.wholesaleEnabled === true;

    /** Add one of a product, or `units` of it at once (a scanned carton). */
    const addToCart = useCallback((product: Product, units?: number) => {
        // Adding a product returns us to the cart-building view (hides held list / payment step).
        setCartView('cart');
        const existingItem = cart.find(item => item.productId === product.id);
        const step = units && units > 0 ? units : getStepFor(product.unitOfMeasure);
        const stockInCart = existingItem ? existingItem.quantity : 0;
        const realStock = typeof (product as any).stock === 'number'
            ? (product as any).stock
            : (parseFloat(String((product as any).stock)) || 0);
        // A made-to-order item has no stock to run out of. The kitchen keeps
        // cooking as long as there are ingredients, and nobody counts steaks
        // between tables — so treating it as a counted good would mean the till
        // refusing to sell food that is plainly available.
        //
        // The cap is a large finite number rather than Infinity because the
        // cart is written to localStorage: JSON turns Infinity into null, and
        // the clamp on reload would then read it as zero and silently empty the
        // line. `stock` keeps the product's real figure either way.
        const unlimited = product.trackStock === false;
        const availableStock = unlimited ? UNCOUNTED_CAP : realStock;

        if (stockInCart + step <= availableStock + 1e-9) {
            // The first thing into an empty till is a new sale. A bill or a
            // table order whose lines were all taken out must not be closed by it.
            if (cart.length === 0) {
                setActiveTab(null);
                dropOrdersRef.current();
            }
            if (existingItem) {
                const newQty = Math.min(availableStock, roundQty(existingItem.quantity + step));
                // Option B: Move to top and update quantity
                setCart(prev => [
                    { ...existingItem, quantity: newQty },
                    // Only that line: a bill can hold this product at another price too.
                    ...prev.filter(item => lineIdOf(item) !== lineIdOf(existingItem))
                ]);
                markAdded(product.id, `${product.name}, ${newQty} in the sale`);
            } else {
                // Prepend new item to the top
                setCart(prev => [
                    {
                        productId: product.id,
                        name: product.name,
                        sku: product.sku,
                        price: product.price,
                        listPrice: product.price,
                        quantity: step,
                        stock: availableStock,
                        // Carried on the line so the clamp survives a reload:
                        // the cart is restored from localStorage without the
                        // product beside it.
                        trackStock: !unlimited,
                        unitOfMeasure: product.unitOfMeasure,
                        costPrice: product.costPrice,
                        taxClass: product.taxClass,
                    },
                    ...prev
                ]);
                markAdded(product.id, `${product.name} added`);
            }
        } else if (units && availableStock - stockInCart > 0) {
            // Some left, only not a whole carton: "out of stock" would be wrong.
            showToast(`Only ${roundQty(availableStock - stockInCart)} more of ${product.name} in stock.`, 'warning');
        } else {
            // Show out-of-stock modal instead of just snackbar
            setOutOfStockProduct(product);
            setShowOutOfStockModal(true);
        }
    }, [cart, getStepFor, roundQty, markAdded, showToast]);

    /**
     * Take a line off the sale, with a way back.
     *
     * A wrong tap on a busy till used to mean re-finding the product and
     * re-entering the quantity in front of the customer. The line is restored
     * to the position it held, not appended, so a cart the cashier is reading
     * off does not reshuffle under them.
     */
    const removeFromCart = useCallback((lineId: string) => {
        const index = cart.findIndex(item => lineIdOf(item) === lineId);
        if (index === -1) return;
        const item = cart[index];

        setCart(prev => prev.filter(p => lineIdOf(p) !== lineId));
        showToast(`Removed "${item.name}"`, 'info', {
            action: {
                label: 'Undo',
                onClick: () => setCart(prev =>
                    restoreAt(prev, item, index, p => lineIdOf(p) === lineId)),
            },
        });
    }, [cart, showToast]);

    const updateQuantity = useCallback((lineId: string, newQuantity: number) => {
        const itemToUpdate = cart.find(item => lineIdOf(item) === lineId);
        if (!itemToUpdate) return;

        // A made-to-order line has no ceiling to hit.
        const ceiling = itemToUpdate.trackStock === false ? UNCOUNTED_CAP : itemToUpdate.stock;
        const clamped = Math.max(0, Math.min(ceiling, roundQty(newQuantity)));

        // Counting a line down to zero is a removal, so it goes through the same
        // path — and gets the same Undo.
        if (clamped <= 0) {
            removeFromCart(lineId);
            return;
        }
        if (newQuantity > ceiling + 1e-9) {
            showToast(`Only ${ceiling} of ${itemToUpdate.name} in stock.`, 'warning');
        }
        setCart(prev => prev.map(item => lineIdOf(item) === lineId
            ? { ...item, quantity: clamped }
            : item));
    }, [cart, roundQty, removeFromCart, showToast]);

    /** Empty the till for the next customer, without announcing it. */
    const resetSale = useCallback(() => {
        setCart([]);
        setDiscount('0');
        setDiscountType('amount');
        setRewardCode(null);
        setRewardLabel(null);
        setSelectedCustomer(null);
        setCustomerPhone('');
        setCustomerNameInput('');
        setAppliedStoreCredit(0);
        setCashReceived('');
        setMobileMoneyNumber('');
        setMobileMoneyTxnId('');
        setActiveTab(null);
        // The orders stay accepted on the server: a cleared till is not a
        // decision about them, and the queue offers "Hand back" for that. Read
        // through a ref because the queue is declared further down the file.
        dropOrdersRef.current();
    }, []);

    // --- Open bills ------------------------------------------------------

    /**
     * Put what's in the cart onto a bill and clear the till.
     *
     * This is the move a restaurant makes constantly: the order is taken, it
     * goes on the table's bill, and the waiter walks away to the next table.
     * Adding to the bill the cart came from needs no name; a fresh bill asks
     * for one.
     */
    const saveCartToBill = async (label?: string) => {
        if (cart.length === 0) {
            showToast('Nothing to put on a bill yet.', 'warning');
            return;
        }
        // A cart that came off this bill is mostly on it already. Sent whole,
        // the table was charged for everything twice.
        const lines = activeTab
            ? newForBill(activeTab, cart)
            : cart.map(i => ({ productId: i.productId, quantity: i.quantity }));
        if (!lines) {
            showToast(`Something from ${activeTab?.label} was taken out of the cart. Clear the cart, then add the new items on their own.`, 'warning', { duration: 6000 });
            return;
        }
        if (lines.length === 0) {
            showToast(`Everything here is already on ${activeTab?.label}.`, 'info');
            return;
        }
        setSavingToTab(true);
        try {
            const tab = activeTab
                ? await addToTab(activeTab.id, lines)
                : await openTab({ label: (label || '').trim(), items: lines });
            setBillLabelPrompt(null);
            resetSale();
            await refreshTabs();
            showToast(`Saved to ${tab.label}.`, 'success');
        } catch (err: any) {
            showToast(tabErrorMessage(err, 'Could not save to the bill.'), 'error');
        } finally {
            setSavingToTab(false);
        }
    };

    /**
     * Bring a bill back to the till to add to it or settle it.
     *
     * Prices come off the BILL, not the catalog: the line was frozen when it
     * was ordered, so a menu reprice since then doesn't change what this table
     * is charged. Only the stock figure is read fresh, since that is the one
     * thing that genuinely moved.
     */
    const recallBill = (tab: OpenTab) => {
        if (cart.length > 0) {
            showToast('Finish or clear the current sale first.', 'warning');
            return;
        }
        if (tab.status !== 'open') {
            showToast('Another till is taking payment for this bill.', 'warning');
            return;
        }
        setCart(tab.items.map(line => {
            const product = products.find(p => p.id === line.productId);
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
        setActiveTab(activeBillOf(tab));
        // A bill opened from a table order knows whose it is. Carrying the
        // member onto the sale is what earns them the points they signed up
        // for, and carrying the reward means the cashier does not have to be
        // told about it by the customer.
        attachMember(tab.customerId);
        applyOfferDiscount(tab.offerDiscountPercent, tab.offerLabel);
        setPosView('sell');
        setCartView('cart');
        showToast(`${tab.label} is on the till.`, 'success');
    };

    /**
     * Print the bill — what is owed, before any money changes hands.
     *
     * A restaurant's two-step: the table asks for the bill, reads it, then
     * pays. Printing the paid receipt at that point would be a receipt for a
     * payment that hasn't happened.
     */
    const printBill = async (tab: OpenTab) => {
        try {
            await printBytes(buildBillBytes(tab, storeSettings, { paperWidth: getPaperWidth() }));
            showToast(`Bill printed for ${tab.label}.`, 'success');
        } catch (err: any) {
            showToast(err?.message || 'Could not print the bill.', 'error');
        }
    };

    const voidBill = async (tab: OpenTab, reason: string) => {
        try {
            await voidTab(tab.id, reason);
            if (activeTab?.id === tab.id) setActiveTab(null);
            await refreshTabs();
            showToast(`${tab.label} written off.`, 'info');
        } catch (err: any) {
            showToast(tabErrorMessage(err, 'Could not write that bill off.'), 'error');
        }
    };

    /**
     * Keep the cart and held sales on this device, per shop, so a refresh, a
     * crash or a flat battery doesn't lose a customer's basket.
     */
    const posKey = `salepilot.pos.${storeSettings?.storeId || 'store'}`;

    const posLoadedRef = useRef<string | null>(null);

    useEffect(() => {
        if (posLoadedRef.current === posKey) return;
        posLoadedRef.current = posKey;
        try {
            const saved = JSON.parse(localStorage.getItem(posKey) || 'null');
            if (!saved) return;
            if (Array.isArray(saved.held)) setHeldSales(saved.held.filter((h: any) => Array.isArray(h?.cart)));
            if (Array.isArray(saved.cart) && saved.cart.length) {
                setCart(saved.cart);
                setDiscount(saved.discount || '0');
                setDiscountType(saved.discountType || 'amount');
                setSelectedCustomer(saved.customer || null);
                setCustomerPhone(saved.phone || '');
                setCustomerNameInput(saved.name || '');
                // Without its bill the cart was sold as an ordinary sale, and
                // the table still showed as unpaid.
                setActiveTab(saved.bill || null);
            }
        } catch { /* storage off or corrupt: start empty */ }
    }, [posKey]);

    useEffect(() => {
        if (posLoadedRef.current !== posKey) return;
        try {
            localStorage.setItem(posKey, JSON.stringify({ cart, discount, discountType, customer: selectedCustomer, phone: customerPhone, name: customerNameInput, held: heldSales, bill: cart.length ? activeTab : null }));
        } catch { /* storage full or off */ }
    }, [posKey, cart, discount, discountType, selectedCustomer, customerPhone, customerNameInput, heldSales, activeTab]);

    const clearCart = useCallback(() => {
        if (cart.length === 0) return;
        resetSale();
        showToast('Cart cleared', 'info');
    }, [cart.length, resetSale]);

    const handleHoldSale = () => {
        if (cart.length === 0) return;
        setHeldSales([...heldSales, { cart, discount, discountType, customer: selectedCustomer, phone: customerPhone, name: customerNameInput, bill: activeTab, heldAt: new Date().toISOString() }]);
        resetSale();
        showToast('Sale held for later', 'info');
    };

    const handleRecallSale = (index: number) => {
        if (cart.length > 0) {
            showToast("Please complete or hold current sale first", 'error');
            return;
        }
        const h = heldSales[index];
        setCart(h.cart);
        setDiscount(h.discount || '0');
        setDiscountType(h.discountType || 'amount');
        setSelectedCustomer(h.customer);
        setCustomerPhone(h.phone || '');
        setCustomerNameInput(h.name || '');
        dropOrdersRef.current();
        setActiveTab(h.bill || null);
        setHeldSales(heldSales.filter((_, i) => i !== index));
        showToast(h.customer ? `${h.customer.name}'s sale is back` : `Held sale #${index + 1} recalled`, 'success');
    };

    /**
     * The menu sections shown as tabs, in the order the owner arranged them.
     *
     * Only sections that actually have something sellable in them: a tab that
     * opens onto an empty grid is a dead end, and a menu accumulates sections
     * for things that are off today.
     */
    const menuSections = useMemo(() => {
        if (!hospitality) return [];
        const sellable = new Set(
            products
                .filter(p => p.status === 'active' && Number(p.price) > 0 && p.categoryId && sellsAtTill(p))
                .map(p => p.categoryId as string),
        );
        return sortSections(categories).filter(c => !c.isHidden && sellable.has(c.id));
    }, [hospitality, products, categories]);

    // A section the owner hid, or deleted, must not keep filtering the grid.
    useEffect(() => {
        if (!hospitality || activeCategory === 'All Items') return;
        if (!menuSections.some(c => c.name === activeCategory)) setActiveCategory('All Items');
    }, [hospitality, activeCategory, menuSections]);

    const filteredProducts = useMemo(() => {
        const term = searchTerm.toLowerCase();
        const catObj = activeCategory !== 'All Items'
            ? categories.find(c => c.name === activeCategory)
            : undefined;
        // Sections the owner has taken off the till (a seasonal menu, a kitchen
        // that is closed). Searching still finds the item, so a regular's
        // "the usual" can be rung up — it is just not browsable.
        const hiddenSectionIds = hospitality
            ? new Set(categories.filter(c => c.isHidden).map(c => c.id))
            : null;

        return products.filter(p => {
            if (p.status !== 'active') return false;
            // Only what may be rung up on its own: not kitchen ingredients
            // (cooked, not sold) and not room nights (sold from a booking in
            // the Rooms app). The server refuses both; the grid never offers them.
            if (!sellsAtTill(p)) return false;
            if (hiddenSectionIds && !term && p.categoryId && hiddenSectionIds.has(p.categoryId)) return false;
            // Products recorded but not yet priced are catalogue entries, not
            // sellable goods — keep them off the register until they're priced,
            // so nothing can be rung up for nothing.
            if (!(Number(p.price) > 0)) return false;
            if (activeCategory !== 'All Items' && (!catObj || (p as any).categoryId !== catObj.id)) return false;
            if (!term) return true;
            return (
                p.name.toLowerCase().includes(term) ||
                (p.sku && p.sku.toLowerCase().includes(term)) ||
                (p.barcode && p.barcode.toLowerCase().includes(term)) ||
                (wholesale && !!p.sellPacks?.some(k => k.barcode?.toLowerCase() === term.trim()))
            );
        });
    }, [products, searchTerm, activeCategory, categories, hospitality, wholesale]);

    /**
     * How many product cards the grid will actually build.
     *
     * The catalog is fetched whole and every match becomes a real card, so a
     * store on the Unlimited Products add-on can ask the register to lay out
     * thousands of them on each keystroke. Nobody shops a grid that long — past
     * a screenful or two the answer is a narrower search — so the render stops
     * at a sane number and says how many were left out.
     */
    const visibleProducts = useMemo(
        () => filteredProducts.slice(0, POS_GRID_LIMIT),
        [filteredProducts],
    );

    const hiddenProductCount = filteredProducts.length - visibleProducts.length;

    /**
     * What Enter in the search box rings up: an exact barcode or SKU first
     * (a typed code is meant precisely), else the only product left.
     * Null when Enter would be a guess — two or more matches.
     */
    const searchPick = useMemo<Product | null>(() => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return null;
        const exact = products.find(p => p.status === 'active' && Number(p.price) > 0 && sellsAtTill(p) && (
            (p.barcode && p.barcode.toLowerCase() === term) || (p.sku && p.sku.toLowerCase() === term)));
        if (exact) return exact;
        return filteredProducts.length === 1 ? filteredProducts[0] : null;
    }, [searchTerm, products, filteredProducts]);

    const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && !e.ctrlKey) {
            if (!searchPick) return;
            e.preventDefault();
            addToCart(searchPick, wholesale ? packForCode([searchPick], searchTerm)?.pack.units : undefined);
            setSearchTerm('');     // ready for the next item at once
        } else if (e.key === 'Escape' && searchTerm) {
            e.preventDefault();
            setSearchTerm('');
        }
    };

    const handleContinuousScan = useCallback(async (decodedText: string) => {
        const trimmed = decodedText.trim();

        /*
         * A membership card, not a bottle of beer.
         *
         * The card a member downloads from the table menu carries a prefixed
         * payload so the till can tell the two apart on sight, before it goes
         * looking for a product that was never going to be there. All it holds
         * is the number the till already matches people on — scanning it is
         * the same as a cashier typing it, only right first time.
         */
        if (trimmed.startsWith(MEMBER_SCAN_PREFIX)) {
            const digits = trimmed.slice(MEMBER_SCAN_PREFIX.length).replace(/\D/g, '');
            if (digits.length < 7) {
                showToast('That card could not be read. Key the number in instead.', 'warning');
                return;
            }
            // By the last nine digits, exactly as the server matches: a number
            // saved as 0977… and one saved as +260977… are one person.
            const tail = digits.slice(-9);
            const known = customers.find(c => (c.phone || '').replace(/\D/g, '').slice(-9) === tail);
            attachMember(known?.id ?? null, known?.name ?? null, known?.phone || digits);
            showToast(
                known ? `${known.name} is on this sale.` : 'Member added to this sale.',
                'success',
            );
            return;
        }

        const single = products.find(p =>
            p.status === 'active' &&
            (p.barcode === trimmed || p.sku === trimmed)
        );
        // A carton carries its own barcode: scanning it rings up the whole carton.
        const carton = !single && wholesale ? packForCode(products, trimmed) : null;
        const product = single ?? carton?.product;
        if (product && !sellsAtTill(product)) {
            showToast(product.itemKind === 'ingredient'
                ? `${product.name} is an ingredient — it is cooked, not sold. Sell the dish it goes into.`
                : `${product.name} is a room night. Sell it from the booking in Rooms.`, 'info');
            return;
        }
        if (product && !(Number(product.price) > 0)) {
            // Scanned something we already know about but haven't priced. Say so
            // rather than falling through to an external lookup that would offer
            // to add it a second time.
            showToast(`${product.name} has no selling price yet. Set a price in Inventory before selling it.`, 'info');
            return;
        }
        if (product) {
            addToCart(product, carton?.pack.units);
            // Modal popup removed for seamless continuous scanning
        } else {
            // Try external lookup
            try {
                // Check if we already have this product in local state to avoid re-fetching if just added (though products prop should update)
                const response = await api.get<any>(`/products/external-lookup/${trimmed}`);
                if (response) {
                    // Hand the looked-up details to the single Add Product form
                    // (/inv/items) instead of a POS-local duplicate form.
                    setPendingNewProduct({
                        ...response,
                        stock: 0,
                        price: 0,
                        costPrice: 0,
                        categoryId: undefined
                    });
                    showToast('Product found online! Confirm details to add it.', 'success');
                    navigate('/inv/items');
                } else {
                    showToast('No product found for scanned code', 'error');
                }
            } catch (err: any) {
                // 404 from backend means not found externally either
                if (err.message && err.message.includes('404')) {
                    showToast('No product found locally or online', 'error');
                } else {
                    showToast('No product found for scanned code', 'error');
                }
            }
        }
    }, [products, addToCart, showToast, customers, wholesale]);

    // Keep ref current so stableScanCallback always delegates to latest handleContinuousScan
    useEffect(() => {
        handleContinuousScanRef.current = handleContinuousScan;
    }, [handleContinuousScan]);

    return {
        lastAdded, addToCart, removeFromCart, updateQuantity, resetSale, saveCartToBill, recallBill,
        printBill, voidBill, clearCart, handleHoldSale, handleRecallSale, menuSections, filteredProducts,
        visibleProducts, hiddenProductCount, searchPick, onSearchKeyDown, handleContinuousScan,
    };
};

export type TillCart = ReturnType<typeof useTillCart>;
