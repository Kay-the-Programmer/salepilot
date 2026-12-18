import React, { useEffect, useMemo, useState } from 'react';
import MetricStrip from '../ui/MetricStrip';
import { Category, Product, StoreSettings, User } from '../../types';
import { MenuShell, MenuSection } from './MenuShell';
import MenuImport from './MenuImport';
import TableCodes from './TableCodes';
import { buildMenu, makeSkuMinter, menuSections } from './menuModel';
import { api } from '../../services/api';
import { getSettings as getQrSettings } from '../../services/qrOrdering';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../ui/useConfirm';
import { Icon } from '../crm/CrmBits';
import { formatCurrency } from '../../utils/currency';
import {
    Chip, EmptyState, Field, Figures, Fold, MoneyInput, SearchBox, Sheet, Toolbar,
} from '../standalone/AppKit';
import '../crm/crm.css';
import '../standalone/appkit.css';
import './menu.css';

interface MenuAppProps {
    section: MenuSection;
    user: User;
    products: Product[];
    categories: Category[];
    storeSettings: StoreSettings | null;
    /**
     * Reconciles local state for an already-saved product. `quiet` suppresses
     * its generic "Product updated" toast, for the callers here that say
     * something more useful themselves.
     */
    onSaveProduct: (
        product: Product | Omit<Product, 'id'>,
        opts?: { quiet?: boolean },
    ) => Promise<Product>;
    /** Resolves false when the save was refused. */
    onSaveCategory: (category: Category | Omit<Category, 'id'>) => Promise<boolean> | void;
    onRefresh?: () => void;
    onNavigate: (section: MenuSection) => void;
    onExit: () => void;
    onLogout: () => void;
}

/**
 * The Menu app: sections and the dishes and drinks in them.
 *
 * It is a restaurant-shaped view of the ordinary catalog, not a second one.
 * Sections ARE categories and items ARE products, which is why every report,
 * every revenue account mapping and the whole stock system keep working
 * untouched — a menu that lived in its own tables would have needed all of that
 * rebuilt, and would have drifted from it within a month.
 *
 * What a venue actually needs that a shop does not is here: a deliberate order
 * (Starters before Desserts), prices editable in one tap on the row, and items
 * that do not count stock.
 *
 * It is now drawn with the same app kit as Rooms and Quotes & Invoices. It was
 * the one standalone app that never joined: its own `.menu-btn`, its own empty
 * state, its own card, and forty inline Tailwind strings against `brand-*`
 * utilities — so it had none of the kit's keyboard handling, none of its
 * sheets, and a different idea of what a button looks like from the two apps
 * beside it in the switcher.
 *
 * Three things a venue could not do before: find a dish (ninety items, no
 * search), work on one section without scrolling past ten others (nothing
 * collapsed), and see a price as money rather than a bare number.
 */
export const MenuApp: React.FC<MenuAppProps> = ({
    section, user, products, categories, storeSettings,
    onSaveProduct, onSaveCategory, onRefresh,
    onNavigate, onExit, onLogout,
}) => {
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    const [newSectionName, setNewSectionName] = useState('');
    const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
    const [draft, setDraft] = useState<Record<string, { name: string; price: string }>>({});
    const [busy, setBusy] = useState<string | null>(null);

    /** The "add a section" sheet — off the page, where it was two bare boxes. */
    const [addingSection, setAddingSection] = useState(false);

    /** Finding a dish on a long menu. */
    const [search, setSearch] = useState('');

    /*
     * Is this shop serving its built menu, or its whole shelf?
     *
     * The screen has to know, because the sentence "your menu is its own list,
     * so nothing is on it until you add it" is a LIE to a bar that chose
     * "Everything in stock" — there, the customer is already being offered two
     * hundred lines while this screen says the menu is empty.
     */
    const [servesStock, setServesStock] = useState(false);
    useEffect(() => {
        let cancelled = false;
        getQrSettings()
            .then(res => { if (!cancelled) setServesStock(res.settings?.menuSource === 'stock'); })
            .catch(() => { /* an older server, or no permission: assume the built menu */ });
        return () => { cancelled = true; };
    }, []);

    /**
     * Which sections are SHUT, rather than which are open.
     *
     * Open is the default, so a venue with two sections sees them both without
     * touching anything; the set only grows as somebody folds things away.
     * Keyed by category id, so adding a section cannot silently close another
     * one the way an index-keyed list would.
     */
    const [shut, setShut] = useState<Set<string>>(() => new Set());
    const toggle = (id: string) => setShut(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const money = (n: number | string | undefined) => formatCurrency(n, storeSettings);
    const unit = storeSettings?.currency?.symbol || '';

    const menu = useMemo(() => buildMenu(products, categories), [products, categories]);
    const ordered = useMemo(() => menuSections(categories), [categories]);

    /**
     * Categories the business has that are NOT on the menu.
     *
     * Offered as a picker rather than put on automatically: a shop that turned
     * on hospitality already has Cleaning, Airtime and Gas refills filed, and
     * the owner picking three of them is two taps against a menu they would
     * otherwise have to prune.
     */
    const offMenu = useMemo(
        () => categories.filter(c => !c.onMenu).sort((a, b) => a.name.localeCompare(b.name)),
        [categories],
    );

    // What is on the MENU, not what is in the catalogue.
    const itemTotal = menu.reduce((n, s) => n + s.items.length, 0);

    const fail = (err: any, fallback: string) =>
        showToast(err?.body?.message || err?.message || fallback, 'error');

    // --- sections ---------------------------------------------------------

    const addSection = async () => {
        const name = newSectionName.trim();
        if (!name) return;
        if (categories.some(c => c.name.trim().toLowerCase() === name.toLowerCase())) {
            showToast(`You already have a “${name}” section.`, 'warning');
            return;
        }
        setBusy('new-section');
        try {
            // Appended, not inserted at the top: a menu grows at the end. The
            // server works the position out, so two people adding at once
            // can't land on the same one.
            //
            // `onMenu` is what makes this a menu section rather than one more
            // stock category: added here, it is on the customer's phone.
            await onSaveCategory({ name, parentId: null, attributes: [], onMenu: true } as Omit<Category, 'id'>);
            setNewSectionName('');
            setAddingSection(false);
        } catch (err) {
            fail(err, 'Could not add that section.');
        } finally {
            setBusy(null);
        }
    };

    const saveRename = async () => {
        if (!renaming) return;
        const target = categories.find(c => c.id === renaming.id);
        const name = renaming.name.trim();
        if (!target || !name || name === target.name) { setRenaming(null); return; }
        setBusy(target.id);
        try {
            await onSaveCategory({ ...target, name });
            setRenaming(null);
        } catch (err) {
            fail(err, 'Could not rename that section.');
        } finally {
            setBusy(null);
        }
    };

    /**
     * Move a section one place. Buttons rather than drag-and-drop: this screen
     * is used on a tablet behind a bar, where a long-press drag competes with
     * scrolling and loses.
     *
     * The whole new order is sent in one call, so a reorder is never left
     * half-applied by a dropped connection.
     */
    const move = async (categoryId: string, delta: -1 | 1) => {
        const index = ordered.findIndex(c => c.id === categoryId);
        const to = index + delta;
        if (index < 0 || to < 0 || to >= ordered.length) return;

        const next = [...ordered];
        [next[index], next[to]] = [next[to], next[index]];
        setBusy(categoryId);
        try {
            await api.patch('/categories/reorder', { ids: next.map(c => c.id) }, { skipQueue: true });
            onRefresh?.();
        } catch (err) {
            fail(err, 'Could not save the new order.');
        } finally {
            setBusy(null);
        }
    };

    /** Put a category the business already has onto the menu. */
    const putOnMenu = async (categoryId: string) => {
        const target = categories.find(c => c.id === categoryId);
        if (!target) return;
        setBusy('reuse');
        try {
            await onSaveCategory({ ...target, onMenu: true });
            setAddingSection(false);
            onRefresh?.();
        } catch (err) {
            fail(err, 'Could not add that section.');
        } finally {
            setBusy(null);
        }
    };

    const toggleHidden = async (category: Category) => {
        setBusy(category.id);
        try {
            await onSaveCategory({ ...category, isHidden: !category.isHidden });
        } catch (err) {
            fail(err, 'Could not change that section.');
        } finally {
            setBusy(null);
        }
    };

    /**
     * Take a section OFF the menu without deleting it.
     *
     * Deleting is the Stock app's job and it is a bigger thing than it looks:
     * the category carries revenue and cost accounts, old sales are reported
     * through it, and a venue taking Desserts off for the winter does not want
     * any of that touched. So this only stops it reaching the customer.
     */
    const takeOffMenu = async (category: Category, itemCount: number) => {
        const ok = await confirm({
            title: `Take “${category.name}” off the menu?`,
            message: itemCount > 0
                ? `Its ${itemCount} item${itemCount === 1 ? '' : 's'} stay in your catalogue and on the till — only the menu customers scan changes. You can put it back any time.`
                : 'This section is empty, so nothing else changes.',
            confirmLabel: 'Take it off',
            danger: true,
        });
        if (!ok) return;
        setBusy(category.id);
        try {
            await onSaveCategory({ ...category, onMenu: false });
            onRefresh?.();
        } catch (err) {
            fail(err, 'Could not take that section off the menu.');
        } finally {
            setBusy(null);
        }
    };

    // --- items ------------------------------------------------------------

    /**
     * A picture for a dish.
     *
     * Straight through the product endpoint that already takes images, so a
     * menu photo and a product photo are one thing: the same file, the same
     * storage, the same first-one-is-the-cover rule the public page reads.
     *
     * One picture per tap and it replaces what was there. A menu row is not
     * the place for a gallery — the owner wants to see the plate, change it
     * when the plate changes, and move on.
     */
    const [uploading, setUploading] = useState<string | null>(null);
    const pickPicture = async (item: Product, file: File | null | undefined) => {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            showToast('Pick a picture — a photo of the dish.', 'warning');
            return;
        }
        setUploading(item.id);
        try {
            const form = new FormData();
            // The endpoint rebuilds the product from these, so the fields it
            // would otherwise blank have to come along.
            form.append('name', item.name);
            form.append('price', String(item.price));
            form.append('sku', item.sku || '');
            form.append('categoryId', item.categoryId || '');
            form.append('images', file);
            await api.putFormData(`/products/${item.id}`, form);
            await onRefresh?.();
            showToast('Picture added. Customers see it the next time they scan.', 'success');
        } catch (err: any) {
            fail(err, 'Could not add that picture.');
        } finally {
            setUploading(null);
        }
    };

    const draftFor = (key: string) => draft[key] || { name: '', price: '' };
    const setDraftFor = (key: string, patch: Partial<{ name: string; price: string }>) =>
        setDraft(prev => ({ ...prev, [key]: { ...draftFor(key), ...patch } }));

    /**
     * Add an item from the row at the bottom of a section.
     *
     * New items do NOT count stock. Most of a menu is made to order, and a
     * kitchen that has to stock-count the steaks before it can sell one is a
     * kitchen that stops selling mid-service. Bottled drinks get counting
     * switched on per item.
     */
    const addItem = async (categoryId: string) => {
        const key = categoryId;
        const { name, price } = draftFor(key);
        const trimmed = name.trim();
        const amount = Number.parseFloat(price);
        if (!trimmed) { showToast('Give the item a name.', 'warning'); return; }
        if (!Number.isFinite(amount) || amount <= 0) { showToast('Give the item a price.', 'warning'); return; }

        setBusy(`add-${key}`);
        try {
            const nextSku = makeSkuMinter(storeSettings?.skuPrefix || 'SKU-', products.map(p => p.sku));
            await onSaveProduct({
                name: trimmed,
                description: '',
                sku: nextSku(),
                categoryId,
                price: amount,
                stock: 0,
                trackStock: false,
                itemKind: 'made_to_order',
                imageUrls: [],
                status: 'active',
                unitOfMeasure: 'unit',
            } as Omit<Product, 'id'>);
            setDraftFor(key, { name: '', price: '' });
            onRefresh?.();
        } catch (err) {
            fail(err, 'Could not add that item.');
        } finally {
            setBusy(null);
        }
    };

    /**
     * Write a few fields of an item and sync the screen.
     *
     * The server's PUT keeps every column the body leaves out, so sending just
     * `{ price }` is safe — the same approach the Stock app's inline edits use.
     */
    const patchItem = async (product: Product, patch: Partial<Product>) => {
        setBusy(product.id);
        try {
            const res = await api.put<Product>(`/products/${product.id}`, patch);
            const saved: Product = (res as any)?.offline || !(res as any)?.id
                ? { ...product, ...patch }
                : { ...product, ...(res as Product) };
            await onSaveProduct(saved);
        } catch (err) {
            fail(err, 'Could not save that change.');
        } finally {
            setBusy(null);
        }
    };

    /**
     * "86 the fish" — the most frequent thing anybody does to a menu.
     *
     * Stock cannot say it. A dish is made to order, so it holds no stock, and
     * before this the only way to stop a phone ordering something the kitchen
     * had run out of was to take the dish off the menu altogether and build it
     * again in the morning. This is a flag for tonight: the dish keeps its
     * section, its price and its photograph, and one tap puts it back.
     */
    const toggleSoldOut = async (product: Product) => {
        const out = !product.soldOut;
        setBusy(product.id);
        try {
            await api.put(`/products/${product.id}`, { soldOut: out });
            await onSaveProduct({ ...product, soldOut: out }, { quiet: true });
            showToast(
                out
                    ? `${product.name} is off for now. Nobody can order it.`
                    : `${product.name} is back on.`,
                'success',
            );
        } catch (err) {
            fail(err, out ? 'Could not mark that sold out.' : 'Could not put that back on.');
        } finally {
            setBusy(null);
        }
    };

    /** Start of service: last night's sold-out list goes back on in one tap. */
    const [restoring, setRestoring] = useState(false);
    const putEverythingBack = async () => {
        const out = menu.flatMap(s => s.items).filter(i => i.soldOut);
        if (out.length === 0) return;
        setRestoring(true);
        try {
            for (const item of out) {
                await api.put(`/products/${item.id}`, { soldOut: false });
                await onSaveProduct({ ...item, soldOut: false }, { quiet: true });
            }
            showToast(
                out.length === 1
                    ? `${out[0].name} is back on.`
                    : `${out.length} items are back on the menu.`,
                'success',
            );
        } catch (err) {
            fail(err, 'Could not put everything back on.');
        } finally {
            setRestoring(false);
        }
    };

    const removeItem = async (product: Product) => {
        const ok = await confirm({
            title: `Take “${product.name}” off the menu?`,
            message: 'Past sales of it are kept, so your reports don’t change.',
            confirmLabel: 'Take it off',
            danger: true,
        });
        if (!ok) return;
        setBusy(product.id);
        try {
            // Archived, not deleted: a dish that has been sold is referenced by
            // every sale line that sold it, and deleting the row would mean
            // losing the name off old receipts.
            await api.put(`/products/${product.id}`, { status: 'archived' });
            onRefresh?.();
        } catch (err) {
            fail(err, 'Could not remove that item.');
        } finally {
            setBusy(null);
        }
    };

    // --- what the menu screen is showing ----------------------------------

    /*
     * Worked out HERE, above the two sections that return early.
     *
     * React counts the hooks a component runs and insists the count never
     * changes between renders, so a `useMemo` that sits below `if (section ===
     * 'codes') return …` runs on the menu screen and not on the other two.
     * Walking from Your menu to Table codes then threw "rendered fewer hooks
     * than expected" and took the app down with it. Nothing below this point
     * may call a hook.
     */

    /**
     * The menu as it is being looked at.
     *
     * A search keeps a section only if something in it matches — and matching
     * the SECTION's own name keeps all of it, because somebody typing "dessert"
     * wants the desserts, not nothing. A section that has been folded away
     * opens itself while a search is running: hiding a match behind a closed
     * fold is the one thing a search must never do.
     */
    const query = search.trim().toLowerCase();
    const shown = useMemo(() => {
        if (!query) return menu;
        return menu
            .map(({ category, items }) => {
                if (category.name.toLowerCase().includes(query)) return { category, items };
                return {
                    category,
                    items: items.filter(i =>
                        i.name.toLowerCase().includes(query)
                        || (i.sku || '').toLowerCase().includes(query)),
                };
            })
            .filter(s => s.items.length > 0);
    }, [menu, query]);

    /** The cheapest and dearest things on the menu — a sanity check on pricing. */
    const prices = useMemo(
        () => menu.flatMap(s => s.items.map(i => Number(i.price) || 0)).filter(p => p > 0),
        [menu],
    );

    /** What the kitchen has run out of tonight. */
    const soldOut = useMemo(() => menu.flatMap(s => s.items).filter(i => i.soldOut), [menu]);

    const isOpen = (id: string) => (query ? true : !shut.has(id));
    const allShut = ordered.length > 0 && ordered.every(c => shut.has(c.id));
    const hiddenCount = ordered.filter(c => c.isHidden).length;

    // --- render -----------------------------------------------------------

    // The printed codes, the offers behind them and the members they bring in.
    // Its own section rather than a card on the menu screen: setting it up is a
    // one-off job, and the menu is edited every week.
    if (section === 'codes') {
        return (
            <MenuShell active="codes" user={user} onNavigate={onNavigate} onExit={onExit} onLogout={onLogout}>
                <TableCodes
                    storeSettings={storeSettings}
                    canManage={user.role === 'admin' || user.role === 'superadmin'}
                />
            </MenuShell>
        );
    }
    if (section === 'import') {
        return (
            <MenuShell active="import" user={user} onNavigate={onNavigate} onExit={onExit} onLogout={onLogout}>
                <MenuImport
                    products={products}
                    categories={categories}
                    storeSettings={storeSettings}
                    onDone={() => { onRefresh?.(); onNavigate('menu'); }}
                />
            </MenuShell>
        );
    }

    return (
        <MenuShell active="menu" user={user} onNavigate={onNavigate} onExit={onExit} onLogout={onLogout}>
            <div className="ak-page menu-app">
                {/* The floor right now — open bills, QR orders waiting, what is
                    selling — from GET /metrics. Each opens the till's list. */}
                <MetricStrip scope="bar" storeSettings={storeSettings} compact />
                <header className="ak-head">
                    <div className="ak-head__text">
                        <h1 className="ak-head__title">Your menu</h1>
                        <p className="ak-head__sub">
                            Sections run top to bottom in the order below — that is the order a customer
                            reads them in, on the till and on their own phone.
                        </p>
                    </div>
                    <div className="ak-head__actions">
                        <button type="button" className="ak-btn-ghost" onClick={() => onNavigate('import')}>
                            <Icon name="upload_file" size={18} /> Upload a menu
                        </button>
                        <button type="button" className="ak-btn" onClick={() => setAddingSection(true)}>
                            <Icon name="add" size={18} /> Add a section
                        </button>
                    </div>
                </header>

                {menu.length > 0 && (
                    <Figures
                        items={[
                            { label: 'Sections', value: ordered.length, note: 'In menu order' },
                            { label: 'Items', value: itemTotal, note: 'On the menu' },
                            ...(prices.length > 0
                                ? [{
                                    label: 'Cheapest',
                                    value: money(Math.min(...prices)),
                                    note: `Dearest ${money(Math.max(...prices))}`,
                                }]
                                : []),
                            // What the kitchen has run out of tonight. Up here
                            // because it is the figure that changes during
                            // service, and the one a customer feels.
                            ...(soldOut.length > 0
                                ? [{
                                    label: 'Sold out',
                                    value: soldOut.length,
                                    note: soldOut.length === 1 ? soldOut[0].name : 'Nobody can order these',
                                    tone: 'bad' as const,
                                }]
                                : []),
                            // Only when something is hidden: a venue showing
                            // everything does not need to be told "Hidden 0".
                            ...(hiddenCount > 0
                                ? [{
                                    label: 'Hidden',
                                    value: hiddenCount,
                                    note: 'Not on the till',
                                    tone: 'bad' as const,
                                }]
                                : []),
                        ]}
                    />
                )}

                {/* A search box earns its place once the menu is past a glance,
                    and the fold-everything button once there is more than one
                    section to fold. */}
                {(itemTotal >= 12 || ordered.length > 1 || soldOut.length > 0) && (
                    <Toolbar stick>
                        {itemTotal >= 12 && (
                            <SearchBox
                                value={search}
                                onChange={setSearch}
                                placeholder="Find a dish or a drink"
                                className="ak-search--grow"
                            />
                        )}
                        {ordered.length > 1 && (
                            <button
                                type="button"
                                className="ak-seg"
                                onClick={() => setShut(allShut ? new Set() : new Set(ordered.map(c => c.id)))}
                            >
                                <Icon name={allShut ? 'unfold_more' : 'unfold_less'} size={16} />
                                {allShut ? ' Open all' : ' Fold all'}
                            </button>
                        )}
                        {/* The first thing a kitchen does when it opens: put
                            back everything it ran out of last night. One tap
                            beats hunting for them down the menu. */}
                        {soldOut.length > 0 && (
                            <button
                                type="button"
                                className="ak-seg"
                                disabled={restoring}
                                onClick={() => { void putEverythingBack(); }}
                                title="Put every sold-out item back on sale"
                            >
                                <Icon name="restart_alt" size={16} />
                                {restoring ? ' Putting back…' : ` Everything back on (${soldOut.length})`}
                            </button>
                        )}
                    </Toolbar>
                )}

                {/* A shop serving its shelf is told so HERE as well, because
                    this screen otherwise reads as the list customers see. */}
                {servesStock && menu.length > 0 && (
                    <p className="menu-note">
                        <Icon name="inventory_2" size={16} />
                        Customers see everything in stock, not just these sections. Change that under
                        Table codes, or hide a section to keep it off.
                    </p>
                )}

                {menu.length === 0 && (
                    <EmptyState
                        icon="restaurant_menu"
                        title={servesStock ? 'Customers see your whole shelf' : 'No menu yet'}
                        body={servesStock
                            ? 'Your codes are set to show everything in stock, so customers can already '
                            + 'order it — you do not have to build anything here. Add sections only if you '
                            + 'want a shorter, deliberate menu instead, or hide a section to keep it off.'
                            : 'Your menu is its own list, so the categories you file stock under are not on '
                            + 'it until you add them. Name a section, add one you already have, or upload '
                            + 'the menu you already have as a spreadsheet.'}
                        action={(
                            <div className="ak-wrap" style={{ justifyContent: 'center' }}>
                                <button type="button" className="ak-btn" onClick={() => setAddingSection(true)}>
                                    <Icon name="add" size={18} /> Add a section
                                </button>
                                <button type="button" className="ak-btn-ghost" onClick={() => onNavigate('import')}>
                                    Upload a menu
                                </button>
                            </div>
                        )}
                    />
                )}

                {menu.length > 0 && shown.length === 0 && (
                    <EmptyState
                        icon="search_off"
                        title="Nothing matches"
                        body={`No section or item matches “${search.trim()}”.`}
                        action={(
                            <button type="button" className="ak-btn-ghost" onClick={() => setSearch('')}>
                                Clear the search
                            </button>
                        )}
                    />
                )}

                <div className="ak-stack ak-stack--sm">
                    {shown.map(({ category, items }) => {
                        const key = category.id;
                        const d = draftFor(key);
                        // Position in the WHOLE menu, not in what the search
                        // left — otherwise "move up" on a filtered list moves a
                        // section past one that is not on screen.
                        const index = ordered.findIndex(c => c.id === key);
                        const working = busy === key;

                        return (
                            <Fold
                                key={key}
                                className={category.isHidden ? 'is-hidden' : undefined}
                                open={isOpen(key)}
                                onToggle={() => toggle(key)}
                                title={
                                    renaming?.id === key ? (
                                        <input
                                            className="ak-input"
                                            autoFocus
                                            aria-label={`Rename ${category.name}`}
                                            value={renaming.name}
                                            // The head is a toggle; a click in
                                            // the box must not fold the section.
                                            onClick={e => e.stopPropagation()}
                                            onChange={e => setRenaming({ id: key, name: e.target.value })}
                                            onBlur={saveRename}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') saveRename();
                                                if (e.key === 'Escape') setRenaming(null);
                                            }}
                                        />
                                    ) : (
                                        <span className="menu-section-name">
                                            {category.name}
                                            {category.isHidden && <Chip>Hidden from the till</Chip>}
                                        </span>
                                    )
                                }
                                aside={<span className="menu-count">{items.length}</span>}
                                actions={(
                                    <div className="menu-section-actions">
                                        {/* Renaming is its own button now. It
                                            used to be hidden on the section's
                                            title, which nothing said and which
                                            the fold now needs for itself. */}
                                        <button
                                            type="button"
                                            title="Rename this section"
                                            aria-label={`Rename ${category.name}`}
                                            disabled={working}
                                            onClick={() => setRenaming({ id: key, name: category.name })}
                                        >
                                            <Icon name="edit" size={18} />
                                        </button>
                                        <button
                                            type="button"
                                            title="Move up"
                                            aria-label={`Move ${category.name} up`}
                                            disabled={index <= 0 || working}
                                            onClick={() => move(key, -1)}
                                        >
                                            <Icon name="arrow_upward" size={18} />
                                        </button>
                                        <button
                                            type="button"
                                            title="Move down"
                                            aria-label={`Move ${category.name} down`}
                                            disabled={index < 0 || index >= ordered.length - 1 || working}
                                            onClick={() => move(key, 1)}
                                        >
                                            <Icon name="arrow_downward" size={18} />
                                        </button>
                                        <button
                                            type="button"
                                            title={category.isHidden ? 'Show on the till' : 'Hide from the till'}
                                            aria-label={category.isHidden ? 'Show on the till' : 'Hide from the till'}
                                            disabled={working}
                                            onClick={() => toggleHidden(category)}
                                        >
                                            <Icon name={category.isHidden ? 'visibility_off' : 'visibility'} size={18} />
                                        </button>
                                        <button
                                            type="button"
                                            title="Take off the menu"
                                            aria-label={`Take ${category.name} off the menu`}
                                            className="is-danger"
                                            disabled={working}
                                            onClick={() => takeOffMenu(category, items.length)}
                                        >
                                            <Icon name="remove_circle_outline" size={18} />
                                        </button>
                                    </div>
                                )}
                            >
                                <ul className="menu-items">
                                    {items.map(item => (
                                        <li key={item.id} className={`menu-item${item.soldOut ? ' is-out' : ''}`}>
                                            {/* The plate. A menu read on a phone
                                                sells what the customer can see. */}
                                            <label
                                                className="menu-item-pic"
                                                title={item.imageUrls?.[0] ? 'Change the picture' : 'Add a picture'}
                                            >
                                                {item.imageUrls?.[0]
                                                    ? <img src={item.imageUrls[0]} alt="" />
                                                    : <Icon name="add_a_photo" size={18} />}
                                                {uploading === item.id && <span className="menu-item-pic__busy" aria-hidden="true" />}
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="sr-only"
                                                    disabled={uploading === item.id}
                                                    aria-label={`Picture of ${item.name}`}
                                                    onChange={e => {
                                                        const file = e.target.files?.[0];
                                                        e.target.value = '';
                                                        pickPicture(item, file);
                                                    }}
                                                />
                                            </label>

                                            <input
                                                className="menu-item-name"
                                                defaultValue={item.name}
                                                aria-label={`Name of ${item.name}`}
                                                onBlur={e => {
                                                    const name = e.target.value.trim();
                                                    if (name && name !== item.name) patchItem(item, { name });
                                                    else e.target.value = item.name;
                                                }}
                                            />

                                            {/* The currency in front of the box,
                                                because "45" on a menu row says
                                                nothing about what it is. */}
                                            <span className="menu-item-money">
                                                {unit && <span className="menu-item-money__unit">{unit}</span>}
                                                <input
                                                    className="menu-item-price"
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    inputMode="decimal"
                                                    defaultValue={item.price}
                                                    aria-label={`Price of ${item.name}`}
                                                    onBlur={e => {
                                                        const price = Number.parseFloat(e.target.value);
                                                        if (Number.isFinite(price) && price >= 0 && price !== item.price) {
                                                            patchItem(item, { price });
                                                        } else {
                                                            e.target.value = String(item.price);
                                                        }
                                                    }}
                                                />
                                            </span>

                                            {/* Counting is off for food and on for bottled drinks. Off
                                                means the till never refuses the sale and the sale never
                                                moves a stock figure. */}
                                            <button
                                                type="button"
                                                className={`menu-track ${item.trackStock !== false ? 'is-on' : ''}`}
                                                disabled={busy === item.id}
                                                onClick={() => patchItem(item, { trackStock: item.trackStock === false })}
                                                title={item.trackStock !== false
                                                    ? `Counts stock — ${item.stock} left. Tap to stop counting.`
                                                    : 'Made to order, never runs out. Tap to count stock.'}
                                            >
                                                <Icon name={item.trackStock !== false ? 'inventory_2' : 'restaurant'} size={16} />
                                                {item.trackStock !== false ? `${item.stock} in stock` : 'Made to order'}
                                            </button>

                                            {/* Tonight's supply, which is not
                                                the same question as stock: a
                                                dish that counts nothing still
                                                runs out. */}
                                            <button
                                                type="button"
                                                className={`menu-out${item.soldOut ? ' is-out' : ''}`}
                                                disabled={busy === item.id || restoring}
                                                aria-pressed={!!item.soldOut}
                                                onClick={() => { void toggleSoldOut(item); }}
                                                title={item.soldOut
                                                    ? `${item.name} is off the menu for now. Tap to put it back on.`
                                                    : `Mark ${item.name} sold out — nobody can order it until you put it back.`}
                                            >
                                                <Icon name={item.soldOut ? 'block' : 'check_circle'} size={16} />
                                                {item.soldOut ? 'Sold out' : 'On'}
                                            </button>

                                            <button
                                                type="button"
                                                className="menu-item-remove"
                                                aria-label={`Take ${item.name} off the menu`}
                                                disabled={busy === item.id}
                                                onClick={() => removeItem(item)}
                                            >
                                                <Icon name="close" size={18} />
                                            </button>
                                        </li>
                                    ))}

                                    {items.length === 0 && (
                                        <li className="menu-items__none">
                                            Nothing in this section yet — add the first dish below.
                                        </li>
                                    )}
                                </ul>

                                {/* Adding is the thing this screen is for, so it
                                    is a row at the end of the section rather
                                    than a button that opens a form. */}
                                <div className="menu-item-add">
                                    <input
                                        className="ak-input"
                                        placeholder={`New item in ${category.name}`}
                                        value={d.name}
                                        onChange={e => setDraftFor(key, { name: e.target.value })}
                                        onKeyDown={e => { if (e.key === 'Enter') addItem(key); }}
                                    />
                                    <MoneyInput
                                        unit={unit}
                                        ariaLabel={`Price of the new item in ${category.name}`}
                                        className="menu-item-add__money"
                                        value={d.price}
                                        onChange={v => setDraftFor(key, { price: v })}
                                        onKeyDown={e => { if (e.key === 'Enter') addItem(key); }}
                                    />
                                    <button
                                        type="button"
                                        className="ak-btn"
                                        disabled={busy === `add-${key}`}
                                        onClick={() => addItem(key)}
                                    >
                                        {busy === `add-${key}` ? 'Adding…' : 'Add'}
                                    </button>
                                </div>
                            </Fold>
                        );
                    })}
                </div>

                {menu.length > 0 && (
                    <p className="ak-note" style={{ marginTop: 18 }}>
                        These prices are what the till charges. Items marked “Made to order” never run out;
                        switch counting on for bottled drinks so you can see what’s left.
                    </p>
                )}
            </div>

            {/* --- add a section --- */}
            {addingSection && (
                <Sheet
                    title="Add a section"
                    subtitle="A section is a heading on the menu — Starters, Mains, Drinks."
                    onClose={() => { setAddingSection(false); setNewSectionName(''); }}
                    footer={(
                        <button
                            type="button"
                            className="ak-btn"
                            disabled={!newSectionName.trim() || busy === 'new-section'}
                            onClick={addSection}
                        >
                            {busy === 'new-section' ? 'Adding…' : 'Add section'}
                        </button>
                    )}
                >
                    <Field label="Name" wide htmlFor="menu-new-section">
                        <input
                            id="menu-new-section"
                            className="ak-input"
                            autoFocus
                            placeholder="Starters"
                            value={newSectionName}
                            onChange={e => setNewSectionName(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') addSection(); }}
                        />
                    </Field>

                    {/* Your own categories are not on the menu until you say so.
                        A bar's catalogue has Airtime and Cleaning in it, and a
                        menu that opened with those would have to be pruned every
                        time somebody filed something in the Stock app. */}
                    {offMenu.length > 0 && (
                        <>
                            <hr className="ak-rule" />
                            <Field
                                label="Or put one you already have on the menu"
                                wide
                                htmlFor="menu-reuse"
                                hint="Its items come with it, and nothing in your stock records changes."
                            >
                                <select
                                    id="menu-reuse"
                                    className="ak-input"
                                    value=""
                                    disabled={busy === 'reuse'}
                                    onChange={e => {
                                        const id = e.target.value;
                                        e.target.value = '';
                                        if (id) putOnMenu(id);
                                    }}
                                >
                                    <option value="">Choose a category…</option>
                                    {offMenu.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </Field>
                        </>
                    )}
                </Sheet>
            )}
        </MenuShell>
    );
};

export default MenuApp;
