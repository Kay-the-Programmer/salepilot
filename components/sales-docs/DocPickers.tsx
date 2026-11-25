import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Customer, Product, StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import { formatCurrency, formatMoney } from '../../utils/currency';

/**
 * The two type-aheads a document is built from.
 *
 * They replace two `<select>` elements that between them were the slowest part
 * of writing a quotation: one listing every customer in the shop, and one
 * repeated on every single line listing every product. A shop with four hundred
 * products cannot use a dropdown, so the lines were typed by hand and the
 * document ended up with no product behind them — which is how a quotation that
 * becomes a sale takes nothing off stock.
 *
 * Both are keyboard-complete (arrows, Enter, Escape) because this is also used
 * at a desk with a keyboard and a printed order in hand.
 */

/** Money that survives the first frames, before settings have arrived. */
const money = (amount: number | string | undefined, settings: StoreSettings | null) =>
    (settings?.currency ? formatCurrency(amount, settings) : formatMoney(amount));

/* ------------------------------------------------------------------ shared */

/** Shared list behaviour: which option is highlighted, and the keys. */
function useTypeahead<T>(options: T[], onPick: (item: T) => void, onDismiss?: () => void) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => { setActive(0); }, [options.length]);

    // A click anywhere else closes the menu. Without this the list stays over
    // the fields beneath it and swallows the next tap.
    useEffect(() => {
        if (!open) return;
        const away = (e: MouseEvent) => {
            if (box.current && !box.current.contains(e.target as Node)) {
                setOpen(false);
                onDismiss?.();
            }
        };
        document.addEventListener('mousedown', away);
        return () => document.removeEventListener('mousedown', away);
    }, [open, onDismiss]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) { setOpen(true); return; }
            setActive(i => {
                const n = options.length;
                if (n === 0) return 0;
                return e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n;
            });
            return;
        }
        if (e.key === 'Enter' && open && options[active]) {
            e.preventDefault();
            onPick(options[active]);
            return;
        }
        if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
        }
    };

    return { open, setOpen, active, setActive, box, onKeyDown };
}

/* --------------------------------------------------------------- customers */

export interface CustomerPickerProps {
    customers: Customer[];
    /** The name on the document — a saved customer's, or a typed walk-in. */
    value: string;
    /** Set when the name belongs to a saved customer. */
    customerId: string;
    onChange: (patch: { customerId: string; name: string; phone?: string; email?: string }) => void;
    inputId?: string;
}

/**
 * Who the document is for: one field.
 *
 * It used to be four — a dropdown of every saved customer, then name, phone and
 * email, three of which the dropdown had just filled in. Now you type a name:
 * if the shop knows them you pick them and their details come with them; if not,
 * the name you typed is the name on the document and nothing else is asked.
 */
export const CustomerPicker: React.FC<CustomerPickerProps> = ({
    customers, value, customerId, onChange, inputId,
}) => {
    const [query, setQuery] = useState('');
    const typing = query !== '';
    const needle = (typing ? query : value).trim().toLowerCase();

    const matches = useMemo(() => {
        if (!needle) return customers.slice(0, 8);
        return customers
            .filter(c => c.name.toLowerCase().includes(needle)
                || (c.phone || '').replace(/\D/g, '').includes(needle.replace(/\D/g, '') || '\u0000'))
            .slice(0, 8);
    }, [customers, needle]);

    const choose = (c: Customer) => {
        onChange({ customerId: c.id, name: c.name, phone: c.phone || '', email: c.email || '' });
        setQuery('');
        ta.setOpen(false);
    };

    const ta = useTypeahead(matches, choose, () => setQuery(''));
    const picked = customerId ? customers.find(c => c.id === customerId) : undefined;

    return (
        <div className="sd-pick" ref={ta.box}>
            <div className="ak-search">
                <Icon name="person_search" size={18} />
                <input
                    id={inputId}
                    className="ak-input"
                    value={typing ? query : value}
                    placeholder="Type a name, or pick a saved customer"
                    autoComplete="off"
                    onFocus={() => ta.setOpen(true)}
                    onKeyDown={ta.onKeyDown}
                    onChange={e => {
                        const next = e.target.value;
                        setQuery(next);
                        ta.setOpen(true);
                        // Typing over a chosen customer detaches the document
                        // from them: the name on the paper and the account it is
                        // filed against must never disagree.
                        onChange({ customerId: '', name: next });
                    }}
                />
            </div>

            {picked && !typing && (
                <p className="ak-note" style={{ marginTop: 5 }}>
                    <Icon name="how_to_reg" size={13} /> Saved customer
                    {picked.phone ? ` · ${picked.phone}` : ''}
                    {Number(picked.accountBalance) > 0 ? ` · already owes you` : ''}
                </p>
            )}

            {ta.open && (
                <div className="sd-pick__menu" role="listbox">
                    {matches.length === 0 ? (
                        <p className="sd-pick__none">
                            No saved customer matches. The name you typed goes on the document as it is.
                        </p>
                    ) : matches.map((c, i) => (
                        <button
                            key={c.id}
                            type="button"
                            role="option"
                            aria-selected={i === ta.active}
                            className={`sd-pick__opt${i === ta.active ? ' is-active' : ''}`}
                            onMouseEnter={() => ta.setActive(i)}
                            onClick={() => choose(c)}
                        >
                            <span className="sd-pick__opt-name">{c.name}</span>
                            {c.phone && <span className="sd-pick__opt-sub">{c.phone}</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

/* ---------------------------------------------------------------- products */

export interface ProductPickerProps {
    products: Product[];
    storeSettings: StoreSettings | null;
    /** Appends the product as a line. The box clears itself for the next one. */
    onPick: (product: Product) => void;
    /** Names already on the document, so it can say what has been added. */
    chosen?: Set<string>;
    priced?: boolean;
}

/**
 * Add a product to the document.
 *
 * One box above the lines rather than a dropdown on each of them: a shop builds
 * a quotation by adding things one after another, so the cursor should stay
 * where it is and each pick should land a line. The box keeps focus after a
 * pick, which means four items is four names and four Enters.
 */
export const ProductPicker: React.FC<ProductPickerProps> = ({
    products, storeSettings, onPick, chosen, priced = true,
}) => {
    const [query, setQuery] = useState('');
    const input = useRef<HTMLInputElement>(null);

    const matches = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return products.slice(0, 8);
        return products
            .filter(p => p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q))
            .slice(0, 8);
    }, [products, query]);

    const take = (p: Product) => {
        onPick(p);
        setQuery('');
        // Stay put: the next item is typed straight after this one.
        input.current?.focus();
    };

    const ta = useTypeahead(matches, take);

    return (
        <div className="sd-pick" ref={ta.box} style={{ marginBottom: 8 }}>
            <div className="ak-search">
                <Icon name="search" size={18} />
                <input
                    ref={input}
                    className="ak-input"
                    value={query}
                    placeholder="Add an item — type a name or scan a code"
                    autoComplete="off"
                    aria-label="Add an item to the document"
                    onFocus={() => ta.setOpen(true)}
                    onKeyDown={ta.onKeyDown}
                    onChange={e => { setQuery(e.target.value); ta.setOpen(true); }}
                />
            </div>

            {ta.open && (
                <div className="sd-pick__menu" role="listbox">
                    {matches.length === 0 ? (
                        <p className="sd-pick__none">
                            Nothing matches “{query.trim()}”. Add it as a custom line instead.
                        </p>
                    ) : matches.map((p, i) => (
                        <button
                            key={p.id}
                            type="button"
                            role="option"
                            aria-selected={i === ta.active}
                            className={`sd-pick__opt${i === ta.active ? ' is-active' : ''}`}
                            onMouseEnter={() => ta.setActive(i)}
                            onClick={() => take(p)}
                        >
                            {chosen?.has(p.id) && <Icon name="check" size={16} />}
                            <span className="sd-pick__opt-name">{p.name}</span>
                            {priced && <span className="sd-pick__opt-sub">{money(p.price, storeSettings)}</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
