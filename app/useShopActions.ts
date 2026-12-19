import {
    StoreSettings,
    Product,
    Category,
    Sale,
    Customer,
    Payment,
    Return,
    StockTakeSession,
    JournalEntry,
    SupplierPayment,
    User,
} from '@/types';
import { api } from '@/services/api';
import { rememberBusinessMode } from '@/utils/hospitality';
import { logEvent } from '@/src/utils/analytics';
import { dbService } from '@/services/dbService';
import { isNetworkError } from '@/services/apiErrorMessages';
import { saveUser, changePassword, getCurrentUser } from '@/services/authService';
import { getLastPageKey, getSuperModeKey, PERMISSIONS, DEFAULT_PAGES } from '@/app/access';
import type { ShopData } from '@/app/useShopData';

/** Everything the screens can do to the shop's data: save, delete, sell, refund, receive, count, post. */
export const useShopActions = (
    shop: ShopData,
) => {
    const {
        showToast, products, setProducts, categories, setCategories, customers, setCustomers, suppliers,
        sales, setSales, purchaseOrders, supplierInvoices, setStockTakeSession, accounts, setStoreSettings,
        expenses, recurringExpenses, currentUser, setCurrentUser, confirm, setSuperMode, setPendingSyncCount,
        navigate, location, fetchData,
    } = shop;

    const handleSaveSettings = async (settings: StoreSettings) => {
        try {
            const result = await api.put<StoreSettings>('/settings', settings);
            if ((result as any).offline) {
                showToast('Offline: Settings change queued.', 'info');
            } else {
                setStoreSettings(result);
                // Switching till style takes effect across the app at once,
                // not after the next reload.
                rememberBusinessMode(result, currentUser?.currentStoreId);
                showToast('Store settings updated successfully!', 'success');
                fetchData();
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    /**
     * `quiet` is for a caller that has already said something better.
     *
     * The Menu app's sold-out toggle names the dish — "Grilled Bream is off for
     * now. Nobody can order it." — and a second toast reading "Product updated
     * successfully!" underneath it is worse than no toast at all. Putting a
     * whole sold-out list back on fired one of them per item.
     */
    const handleSaveProduct = async (
        productData: Product | Omit<Product, 'id'>,
        opts?: { quiet?: boolean },
    ): Promise<Product> => {
        // ProductEditForm persists the product itself (image-aware postFormData/
        // putFormData) and hands back the saved record — which always carries a
        // server id. So when we're given a product that already has an id, the
        // write has already happened: re-saving it here was redundant AND, because
        // a freshly created product already has an id, this handler used to mistake
        // the create for an update — setProducts(map) found no match, so the new
        // product never entered the list until a manual page refresh. In that case
        // we simply reconcile local state (upsert). Only id-less payloads (e.g. the
        // Order Checklist importer in PurchaseOrdersApp) still need a create call.
        const alreadySaved = 'id' in productData && !!(productData as Product).id;

        if (alreadySaved) {
            const saved = productData as Product;
            const isNew = !products.some(p => p.id === saved.id);
            setProducts(prev => isNew
                ? [saved, ...prev]
                : prev.map(p => (p.id === saved.id ? saved : p)));
            if (!opts?.quiet) showToast(`Product ${isNew ? 'added' : 'updated'} successfully!`, 'success');
            logEvent('Inventory', isNew ? 'Create Product' : 'Update Product');
            try { await dbService.put('products', saved); } catch (_) { /* cache best-effort */ }
            return saved;
        }

        try {
            const savedProduct = await api.post<Product & { offline?: boolean }>('/products', productData);

            if ((savedProduct as any).offline) {
                showToast(`Offline: New product "${(productData as any).name}" queued.`, 'info');
                const tempProduct = { ...(productData as any), id: `offline_${Date.now()}`, imageUrls: [] } as Product;
                setProducts(prev => [tempProduct, ...prev]);
                // Persist to IndexedDB so details remain available after reload while offline
                try { await dbService.put('products', tempProduct); } catch (_) { }
                return tempProduct;
            }

            showToast('Product added successfully!', 'success');
            logEvent('Inventory', 'Create Product');
            setProducts(prev => [savedProduct as Product, ...prev]);
            return savedProduct as Product;
        } catch (err: any) {
            // The error message from the backend is more user-friendly
            const message = err.response?.data?.message || err.message;
            showToast(message, 'error');
            throw err;
        }
    };

    const handleDeleteProduct = async (productId: string) => {
        try {
            const result = await api.delete(`/products/${productId}`);
            if ((result as any).offline) {
                showToast('Offline: Product deletion queued.', 'info');
            } else {
                showToast('Product permanently deleted.', 'success');
                fetchData();
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    const handleArchiveProduct = async (productId: string) => {
        try {
            const result = await api.patch<Product & { offline?: boolean }>(`/products/${productId}/archive`, {});
            if ((result as any).offline) {
                showToast('Offline: Product status change queued.', 'info');
            } else {
                showToast(`Product ${result.status === 'archived' ? 'archived' : 'restored'}.`, 'info');
                fetchData();
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    const handleStockChange = async (productId: string, newStock: number) => {
        try {
            // Optimistic UI update
            // Optimistic UI update
            setProducts(prev => prev.map(p => p.id === productId ? { ...p, stock: newStock } : p));

            const result = await api.patch(`/products/${productId}/stock`, { newQuantity: newStock, reason: 'Quick adjustment' });

            if ((result as any).offline) {
                showToast('Offline: Stock change queued.', 'info');
            } else {
                fetchData(); // Sync with server state
            }
        } catch (err: any) {
            showToast(err.message, 'error');
            setProducts(await api.get('/products')); // Revert on error
        }
    };

    /**
     * Re-pull the catalogue from the server. Used after a bulk CSV import, which
     * writes many products (and possibly new categories) straight to the
     * database — too much to patch into local state row by row.
     */
    const refreshCatalog = async () => {
        try {
            const [nextProducts, nextCategories] = await Promise.all([
                api.get<Product[]>('/products'),
                api.get<Category[]>('/categories'),
            ]);
            setProducts(nextProducts);
            setCategories(nextCategories);
        } catch (err: any) {
            showToast(err?.message || 'Could not refresh the catalogue.', 'error');
        }
    };

    const handleStockAdjustment = async (productId: string, newQuantity: number, reason: string) => {
        try {
            const result = await api.patch(`/products/${productId}/stock`, { newQuantity, reason });
            if ((result as any).offline) {
                showToast('Offline: Stock adjustment queued.', 'info');
            } else {
                setProducts(await api.get('/products'));
                showToast('Stock adjusted successfully.', 'success');
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    const handleProcessSale = async (sale: Sale): Promise<Sale | null> => {
        try {
            // Ensure sale has a transactionId before sending to API. The random
            // suffix avoids collisions when two sales land in the same millisecond.
            const saleWithId: Sale = {
                ...sale,
                transactionId: sale.transactionId || `temp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                timestamp: sale.timestamp || new Date().toISOString()
            };

            const result = await api.post<Sale>('/sales', saleWithId);
            if ((result as any).offline) {
                showToast('Offline: sale saved on this device and queued for sync.', 'info');

                const currentStoreId = currentUser?.currentStoreId;

                // Keep the UI row, the IndexedDB cache, and the queued mutation all
                // keyed by the SAME transactionId, so the optimistic record is
                // cleaned up — not duplicated — once it replays online.
                const pendingSale = { ...saleWithId, _pending: true } as Sale;
                setSales(prev => [pendingSale, ...prev]);

                // Optimistic stock decrement, mirrored to IndexedDB (with storeId
                // preserved) so a reload while still offline shows the same figures.
                const changedProducts: Product[] = [];
                setProducts(prev => prev.map(p => {
                    const line = pendingSale.cart.find(i => i.productId === p.id);
                    if (!line) return p;
                    // Made-to-order menu items hold no stock, and the server
                    // will not decrement them when this replays — so neither
                    // does the optimistic copy, or the two would disagree until
                    // the next full refetch.
                    if (p.trackStock === false) return p;
                    const updated = { ...p, stock: p.stock - line.quantity };
                    changedProducts.push({ ...updated, storeId: currentStoreId ?? (p as any).storeId } as Product);
                    return updated;
                }));
                if (changedProducts.length) {
                    try { await dbService.bulkPut('products', changedProducts); } catch { /* cache best-effort */ }
                }

                if (pendingSale.customerId) {
                    let changedCustomer: Customer | undefined;
                    setCustomers(prev => prev.map(c => {
                        if (c.id !== pendingSale.customerId) return c;
                        const updated: Customer = {
                            ...c,
                            storeCredit: c.storeCredit - (pendingSale.storeCreditUsed || 0),
                            accountBalance: c.accountBalance + (pendingSale.paymentStatus !== 'paid' ? pendingSale.total : 0)
                        };
                        changedCustomer = { ...updated, storeId: currentStoreId ?? (c as any).storeId } as Customer;
                        return updated;
                    }));
                    if (changedCustomer) {
                        try { await dbService.bulkPut('customers', [changedCustomer]); } catch { /* best-effort */ }
                    }
                }

                setPendingSyncCount(c => c + 1);
                return pendingSale;
            } else {
                // No toast here: the till announces the sale itself, with the
                // change due and a Receipt button.
                logEvent('Sales', 'Process Sale', `Total: ${sale.total}`);
                fetchData();
                return result;
            }
        } catch (err: any) {
            showToast(err.message, 'error');
            return null;
        }
    };

    const handleRecordPayment = async (saleId: string, payment: Omit<Payment, 'id'>) => {
        // Optimistic UI update before awaiting API to ensure immediate UI feedback
        const previousSales = sales;
        const previousCustomers = customers;

        const currentSale = sales.find(s => s.transactionId === saleId);
        if (currentSale) {
            const newAmountPaid = (currentSale.amountPaid || 0) + payment.amount;
            const newStatus: Sale['paymentStatus'] = newAmountPaid >= currentSale.total ? 'paid' : 'partially_paid';
            setSales(prev => prev.map(s => s.transactionId === saleId ? {
                ...s,
                amountPaid: newAmountPaid,
                paymentStatus: newStatus,
                payments: [...(s.payments || []), { id: `temp_${Date.now()}`, ...payment }]
            } : s));
            if (currentSale.customerId) {
                setCustomers(prev => prev.map(c => c.id === currentSale.customerId ? {
                    ...c,
                    accountBalance: Math.max(0, c.accountBalance - payment.amount)
                } : c));
            }
        }

        try {
            const result = await api.post<Sale>(`/sales/${saleId}/payments`, payment);
            if ((result as any).offline) {
                showToast('Offline: Payment record queued.', 'info');
            } else {
                showToast('Payment recorded.', 'success');
                // Re-sync to ensure amounts and payments list are consistent with server (IDs, timestamps)
                fetchData();
            }
        } catch (err: any) {
            // Rollback optimistic update on error
            setSales(previousSales);
            setCustomers(previousCustomers);
            showToast(err.message, 'error');
        }
    };

    /**
     * Record a return. Resolves to the saved return — whose refundAmount is the
     * server's figure — or null when it was refused, so the refund screen can
     * confirm the real amount, or keep the form open. The screen shows the
     * success message itself.
     */
    const handleProcessReturn = async (returnInfo: Return): Promise<Return | null> => {
        try {
            const result = await api.post<Return>('/returns', returnInfo);
            if ((result as any).offline) {
                showToast('Offline: return saved on this device and queued — the refund amount is confirmed when it syncs.', 'info');
                return { ...returnInfo, offline: true } as Return;
            }
            fetchData();
            return result as Return;
        } catch (err: any) {
            showToast(err?.body?.message || err.message, 'error');
            return null;
        }
    };

    // Generic save handler to reduce boilerplate for simple entities
    const createSaveHandler = <T extends { id?: any, name?: string }>(
        entityName: string,
        endpoint: string,
        currentState: T[]
    ) => async (item: T): Promise<boolean> => {
        // Resolves true once saved (or queued offline) and false when refused,
        // so a form can stay open with what was typed instead of closing on a
        // save that then fails.
        try {
            const isUpdating = currentState.some(e => e.id === item.id);
            const result = await (isUpdating ? api.put(`${endpoint}/${item.id}`, item) : api.post(endpoint, item));
            if ((result as any).offline) {
                showToast(`Offline: ${entityName} changes queued.`, 'info');
            } else {
                showToast(`${entityName} ${isUpdating ? 'updated' : 'saved'}!`, 'success');
                fetchData();
            }
            return true;
        } catch (err: any) {
            showToast(err?.body?.message || err.message, 'error');
            return false;
        }
    };

    const handleSaveCategory = createSaveHandler('Category', '/categories', categories);

    const handleSaveCustomer = createSaveHandler('Customer', '/customers', customers);

    const handleSaveSupplier = createSaveHandler('Supplier', '/suppliers', suppliers);

    const handleSavePurchaseOrder = createSaveHandler('Purchase Order', '/purchase-orders', purchaseOrders);

    const handleSaveAccount = createSaveHandler('Account', '/accounting/accounts', accounts);

    const handleSaveSupplierInvoice = createSaveHandler('Supplier Invoice', '/accounting/supplier-invoices', supplierInvoices);

    const handleSaveExpense = createSaveHandler('Expense', '/expenses', expenses);

    const handleSaveRecurringExpense = createSaveHandler('Recurring Expense', '/recurring-expenses', recurringExpenses);

    const handleDeleteExpense = async (expenseId: string) => {
        if (await confirm({
            title: 'Delete expense?',
            message: 'This also reverses the journal entry it posted.',
            confirmLabel: 'Delete',
            danger: true,
        })) {
            try {
                const result = await api.delete(`/expenses/${expenseId}`);
                if ((result as any).offline) {
                    showToast('Offline: Expense deletion queued.', 'info');
                } else {
                    showToast('Expense deleted successfully.', 'success');
                    fetchData();
                }
            } catch (err: any) {
                showToast(err.message, 'error');
            }
        }
    };

    const handleDeleteRecurringExpense = async (expenseId: string) => {
        if (await confirm({
            title: 'Delete recurring expense?',
            message: 'Expenses already recorded are kept; no new ones will be generated.',
            confirmLabel: 'Delete',
            danger: true,
        })) {
            try {
                const result = await api.delete(`/recurring-expenses/${expenseId}`);
                if ((result as any).offline) {
                    showToast('Offline: Deletion queued.', 'info');
                } else {
                    showToast('Recurring expense deleted.', 'success');
                    fetchData();
                }
            } catch (err: any) {
                showToast(err.message, 'error');
            }
        }
    };

    // CategoryList already confirms, and its dialog spells out the subtree and
    // the products about to be unfiled — so this asks the server to cascade
    // rather than putting a second, vaguer window.confirm in front of it.
    const handleDeleteCategory = async (categoryId: string) => {
        try {
            const result = await api.delete(`/categories/${categoryId}?cascade=true`) as any;
            if (result?.offline) {
                showToast('Offline: Deletion queued.', 'info');
                return;
            }
            const subs = result?.subCategories ?? 0;
            const unfiled = result?.affectedProducts ?? 0;
            showToast(
                'Category deleted'
                    + (subs > 0 ? ` with ${subs} sub-categor${subs === 1 ? 'y' : 'ies'}` : '')
                    + (unfiled > 0 ? `. ${unfiled} product${unfiled === 1 ? '' : 's'} left uncategorised` : ''),
                'success'
            );
            fetchData();
        } catch (err: any) { showToast(err.message, 'error'); }
    };

    /**
     * Save a name and number captured at the till straight into Customers.
     *
     * Deliberately not the generic save handler: the till needs the saved
     * record back to attach to the sale in the same tap, and it must not
     * trigger a full app refetch in the middle of serving someone. Offline it
     * answers null rather than queueing a POST — the sale already carries the
     * name and number, and the server find-or-creates the customer by phone
     * when the sale lands, so queueing one too would make two records for the
     * same person.
     */
    const handleCreateCustomerAtTill = async (details: { name: string; phone: string; isWholesale?: boolean }): Promise<Customer | null> => {
        if (!navigator.onLine) return null;
        let result: any;
        try {
            result = await api.post<Customer>('/customers', {
                name: details.name,
                phone: details.phone || undefined,
                ...(details.isWholesale ? { isWholesale: true } : {}),
            }, { skipQueue: true });
        } catch (err: any) {
            // A dead connection is not a refusal — the sale carries the details
            // and the server writes the customer when it lands. Anything the
            // server actually said (a 403, a validation error) reaches the till.
            if (isNetworkError(err)) return null;
            throw err;
        }
        if ((result as any)?.offline || !(result as any)?.id) return null;
        const created = result as Customer;
        setCustomers(prev => [...prev, created]);
        try {
            await dbService.bulkPut('customers', [{ ...created, storeId: currentUser?.currentStoreId } as Customer]);
        } catch { /* cache is best-effort */ }
        return created;
    };

    /** Mark (or unmark) a wholesale buyer from the till. The server allows owners and managers only. */
    const handleSetWholesaleBuyer = async (customer: Customer, isWholesale: boolean): Promise<Customer | null> => {
        try {
            const result: any = await api.put<Customer>(`/customers/${customer.id}`, { isWholesale });
            const saved: Customer = result?.offline ? { ...customer, isWholesale } : result;
            setCustomers(prev => prev.map(c => (c.id === saved.id ? saved : c)));
            try {
                await dbService.bulkPut('customers', [{ ...saved, storeId: currentUser?.currentStoreId } as Customer]);
            } catch { /* cache is best-effort */ }
            return saved;
        } catch (err: any) {
            showToast(err.message, 'error');
            return null;
        }
    };

    const handleDeleteCustomer = async (customerId: string) => {
        try {
            const result = await api.delete(`/customers/${customerId}`);
            if ((result as any).offline) { showToast('Offline: Deletion queued.', 'info'); } else { fetchData(); }
        } catch (err: any) { showToast(err.message, 'error'); }
    };

    const handleDeleteSupplier = async (supplierId: string) => {
        try {
            const result = await api.delete(`/suppliers/${supplierId}`);
            if ((result as any).offline) { showToast('Offline: Deletion queued.', 'info'); } else { fetchData(); }
        } catch (err: any) { showToast(err.message, 'error'); }
    };

    const handleDeletePurchaseOrder = async (poId: string) => {
        try {
            const result = await api.delete(`/purchase-orders/${poId}`);
            if ((result as any).offline) { showToast('Offline: Deletion queued.', 'info'); } else { fetchData(); }
        } catch (err: any) {
            showToast(err.message, 'error');
            throw err;
        }
    };

    /**
     * Receive goods against a PO. Resolves once the server has answered AND
     * the screen has the refreshed order, so callers can keep their Receive
     * button disabled for the whole round trip — releasing it earlier left a
     * stale "open" order on screen that could be received a second time.
     * Returns true when stock was booked.
     */
    const handleReceivePOItems = async (poId: string, receivedItems: { productId: string, quantity: number }[]): Promise<boolean> => {
        try {
            // The dedicated receive endpoint updates the PO's received quantities,
            // increments stock with weighted-average costing and posts the correct
            // journal entry (Dr Inventory / Cr Goods Received Not Invoiced) in one
            // transaction — never adjust stock separately here, that double-posts.
            const result = await api.post<any>(`/purchase-orders/${poId}/receive`, receivedItems);

            if ((result as any).offline) {
                showToast('Offline: Stock reception queued.', 'info');
                return true;
            }
            showToast(
                (result as any)?.capped
                    ? 'Stock received. Only what was still outstanding on the order was added.'
                    : 'Stock received into inventory.',
                'success',
            );
            await fetchData();
            return true;
        } catch (err: any) {
            showToast(err?.body?.message || err.message, 'error');
            // A 409 means it was already received — refresh so the screen shows that.
            if (err?.status === 409) await fetchData();
            return false;
        }
    };

    const handleStartStockTake = async () => {
        try {
            const result = await api.post<StockTakeSession>('/stock-takes', {});
            if ((result as any)?.offline) {
                // Create a local offline session using current products as baseline
                const offlineSession: StockTakeSession = {
                    id: `local-${Date.now()}`,
                    startTime: new Date().toISOString(),
                    status: 'active',
                    items: products
                        .filter(p => p.status !== 'archived')
                        .map(p => ({
                            productId: p.id,
                            name: p.name,
                            sku: p.sku,
                            expected: p.stock,
                            counted: null,
                        }))
                };
                setStockTakeSession(offlineSession);
                await dbService.put('settings', offlineSession, 'activeStockTake');
                navigate('/inv/stock-takes');
                showToast('Offline: Stock take started. Changes will sync when back online.', 'info');
            } else {
                setStockTakeSession(result as StockTakeSession);
                navigate('/inv/stock-takes');
                showToast('New stock take session started.', 'info');
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    const handleUpdateStockTakeItem = async (productId: string, count: number | null) => {
        try {
            const result = await api.put<StockTakeSession>(`/stock-takes/active/items/${productId}`, { count });
            if ((result as any)?.offline) {
                // Update local session
                setStockTakeSession(prev => {
                    if (!prev) return prev;
                    const updated: StockTakeSession = {
                        ...prev,
                        items: prev.items.map(i => i.productId === productId ? { ...i, counted: count } : i)
                    };
                    dbService.put('settings', updated, 'activeStockTake');
                    return updated;
                });
            } else {
                setStockTakeSession(result as StockTakeSession);
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    const handleCancelStockTake = async () => {
        try {
            const result = await api.delete('/stock-takes/active');
            setStockTakeSession(null);
            // Clear local offline session if any
            await dbService.put('settings', null as any, 'activeStockTake');
            if ((result as any)?.offline) {
                showToast('Offline: Cancellation queued.', 'info');
            } else {
                showToast('Stock take cancelled.', 'info');
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    const handleFinalizeStockTake = async () => {
        try {
            const result = await api.post('/stock-takes/active/finalize', {});
            setStockTakeSession(null);
            await dbService.put('settings', null as any, 'activeStockTake');
            if ((result as any)?.offline) {
                showToast('Offline: Finalization queued. Inventory will update once online.', 'info');
            } else {
                showToast('Stock take complete and inventory updated.', 'success');
                fetchData();
            }
        } catch (err: any) {
            showToast(err.message, 'error');
        }
    };

    const handleUpdateProfile = async (userData: { name: string; email: string }) => {
        if (!currentUser) throw new Error("No user logged in");
        try {
            const payload = { ...userData, role: currentUser.role }; // Preserve role
            await saveUser(payload, currentUser.id);
            const updatedUser = { ...currentUser, ...userData };
            setCurrentUser(updatedUser);
            showToast('Profile updated successfully!', 'success');
        } catch (err: any) {
            showToast(err.message, 'error');
            throw err; // Propagate error to modal
        }
    };

    const handleChangePassword = async (passwordData: { currentPassword: string, newPassword: string }) => {
        try {
            await changePassword(passwordData);
            showToast('Password changed successfully!', 'success');
        } catch (err: any) {
            showToast(err.message, 'error');
            throw err; // Propagate error to modal
        }
    };

    // --- Accounting Handlers ---
    const handleDeleteAccount = async (accountId: string) => {
        if (await confirm({
            title: 'Delete this account?',
            message: 'Postings already made to it are kept in the journal.',
            confirmLabel: 'Delete',
            danger: true,
        })) {
            try {
                const result = await api.delete(`/accounting/accounts/${accountId}`);
                if ((result as any).offline) { showToast('Offline: Deletion queued.', 'info'); } else { fetchData(); }
            } catch (err: any) { showToast(err.message, 'error'); }
        }
    };

    const handleAddManualJournalEntry = async (entry: Omit<JournalEntry, 'id'>) => {
        try {
            const result = await api.post('/accounting/journal-entries', entry);
            if ((result as any).offline) { showToast('Offline: Journal entry queued.', 'info'); } else { fetchData(); }
        } catch (err: any) { showToast(err.message, 'error'); }
    };

    const handleRecordSupplierPayment = async (invoiceId: string, payment: Omit<SupplierPayment, 'id'>) => {
        try {
            const result = await api.post(`/accounting/supplier-invoices/${invoiceId}/payments`, payment);
            if ((result as any).offline) { showToast('Offline: Supplier payment queued.', 'info'); } else { fetchData(); }
        } catch (err: any) { showToast(err.message, 'error'); }
    };

    // Superadmin mode switch + active-store selection — formerly housed in the
    // Sidebar, now surfaced in the universal top bar and the store-picker gate
    // below (defined before the early returns so both can use them).
    const changeSuperMode = (mode: 'superadmin' | 'store') => {
        if (!currentUser) return;
        setSuperMode(mode);
        try { localStorage.setItem(getSuperModeKey(currentUser.id), mode); } catch { }
        const effectiveRole: User['role'] = (currentUser.role === 'superadmin' && mode === 'store') ? 'admin' : currentUser.role;
        const allowed = (currentUser.role === 'superadmin' && mode === 'superadmin')
            ? ['superadmin', 'superadmin/stores', 'superadmin/notifications', 'superadmin/subscriptions', 'superadmin/catalog', 'superadmin/feedback', 'superadmin/settings', 'whatsapp/conversations', 'whatsapp/settings', 'profile']
            : PERMISSIONS[effectiveRole];
        const page = location.pathname.split('/')[1] || DEFAULT_PAGES[effectiveRole];
        if (!allowed.includes(page)) {
            const next = (currentUser.role === 'superadmin' && mode === 'superadmin') ? 'superadmin' : DEFAULT_PAGES[effectiveRole];
            navigate(`/${next}`);
            try { localStorage.setItem(getLastPageKey(currentUser.id), next); } catch { }
        }
    };

    const selectStore = async (storeId: string) => {
        if (!storeId) return;
        try {
            await api.patch('/users/me/current-store', { storeId });
            const stored = getCurrentUser();
            if (stored) {
                const merged = { ...stored, currentStoreId: storeId } as User;
                localStorage.setItem('salePilotUser', JSON.stringify(merged));
                setCurrentUser(merged);
                showToast('Store context updated.', 'success');
            }
        } catch (err: any) {
            showToast(err.message || 'Failed to set current store', 'error');
        }
    };

    return {
        handleSaveSettings, handleSaveProduct, handleDeleteProduct, handleArchiveProduct, handleStockChange,
        refreshCatalog, handleStockAdjustment, handleProcessSale, handleRecordPayment, handleProcessReturn,
        handleSaveCategory, handleSaveCustomer, handleSaveSupplier, handleSavePurchaseOrder,
        handleSaveAccount, handleSaveSupplierInvoice, handleSaveExpense, handleSaveRecurringExpense,
        handleDeleteExpense, handleDeleteRecurringExpense, handleDeleteCategory, handleCreateCustomerAtTill, handleSetWholesaleBuyer,
        handleDeleteCustomer, handleDeleteSupplier, handleDeletePurchaseOrder, handleReceivePOItems,
        handleStartStockTake, handleUpdateStockTakeItem, handleCancelStockTake, handleFinalizeStockTake,
        handleUpdateProfile, handleChangePassword, handleDeleteAccount, handleAddManualJournalEntry,
        handleRecordSupplierPayment, changeSuperMode, selectStore,
    };
};

export type ShopActions = ReturnType<typeof useShopActions>;
