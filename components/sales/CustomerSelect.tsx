import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Customer } from '../../types';
import { phoneKey, phoneSearchNeedle, samePhone } from '../../utils/phone';
import {
    UserCircleIcon,
    XMarkIcon,
} from '../icons';

interface CustomerSelectProps {
    customers: Customer[];
    selectedCustomer: Customer | null;
    onSelectCustomer: (customer: Customer | null) => void;
    /** Phone number collected for this sale — auto-saved to the customer on checkout. */
    customerPhone?: string;
    onCustomerPhoneChange?: (phone: string) => void;
    /** Name collected for this sale, alongside the number. */
    customerName?: string;
    onCustomerNameChange?: (name: string) => void;
    /**
     * Saves the typed name and number to Customers there and then, and answers
     * with the saved record so the till can attach it to the sale. Absent (or
     * resolving null) leaves the details riding on the sale instead, which the
     * server turns into a customer when the sale lands.
     */
    onCreateCustomer?: (details: { name: string; phone: string; isWholesale?: boolean }) => Promise<Customer | null>;
    /** The shop sells wholesale: offer its wholesale buyers in one tap. */
    wholesale?: boolean;
    /** Present only for someone allowed to say who pays wholesale. */
    onSetWholesaleBuyer?: (customer: Customer, isWholesale: boolean) => Promise<Customer | null>;
}

const QUICK_BUYERS = 6;
const RECENT_KEY = 'sp_recent_wholesale_buyers';
const recentBuyers = (): string[] => {
    try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};

const digitsOnly = (v: string) => v.replace(/\D/g, '');

/** The placeholder the server itself uses for a number with no name on it. */
const nameForPhone = (phone: string) => `Customer ${phone.trim()}`;

/**
 * Who this sale is for, captured at the till.
 *
 * Two fields and one button: a number, a name, and Save — because the moment
 * to get a customer's details is while they are standing at the counter, not
 * later from a notebook. Saving puts them straight into Customers and attaches
 * them to the sale in the same tap. Typing a number that the shop already has
 * attaches that customer instead of making a second one.
 */
const CustomerSelect: React.FC<CustomerSelectProps> = ({
    customers,
    selectedCustomer,
    onSelectCustomer,
    customerPhone = '',
    onCustomerPhoneChange,
    customerName = '',
    onCustomerNameChange,
    onCreateCustomer,
    wholesale = false,
    onSetWholesaleBuyer,
}) => {
    const [newIsWholesale, setNewIsWholesale] = useState(false);
    const [marking, setMarking] = useState(false);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [savedNote, setSavedNote] = useState<string | null>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);

    const phoneDigits = digitsOnly(customerPhone);
    const typedName = customerName.trim();

    // Both fields search the shop's customers, so a regular is found by
    // whichever of the two the cashier happens to have.
    const matches = useMemo(() => {
        const nameTerm = typedName.toLowerCase();
        if (phoneDigits.length < 3 && nameTerm.length < 2) return [];
        const needle = phoneSearchNeedle(customerPhone);
        return customers.filter(c => {
            // Found by however the number was written: the shop's copy may be
            // in local form and the one being typed international, or the
            // other way round.
            const byPhone = phoneDigits.length >= 3 && !!c.phone && (
                digitsOnly(c.phone).includes(phoneDigits) ||
                (needle.length >= 3 && phoneKey(c.phone).includes(needle))
            );
            const byName = nameTerm.length >= 2 && (
                c.name.toLowerCase().includes(nameTerm) ||
                (!!c.email && c.email.toLowerCase().includes(nameTerm))
            );
            return byPhone || byName;
        }).slice(0, 5);
    }, [customers, customerPhone, phoneDigits, typedName]);

    // Auto-match: when the typed phone number belongs to an existing customer,
    // attach them to the sale automatically.
    useEffect(() => {
        if (selectedCustomer || phoneDigits.length < 7) return;
        const match = customers.find(c => samePhone(c.phone, customerPhone));
        if (match) onSelectCustomer(match);
    }, [customerPhone, phoneDigits, customers, selectedCustomer, onSelectCustomer]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [wrapperRef]);

    // The shop's wholesale buyers, the ones served last on this till first.
    const quickBuyers = useMemo(() => {
        if (!wholesale || selectedCustomer) return [];
        const recent = recentBuyers();
        const rank = (c: Customer) => { const i = recent.indexOf(c.id); return i < 0 ? Infinity : i; };
        return customers.filter(c => c.isWholesale)
            .sort((a, b) => (rank(a) === rank(b) ? a.name.localeCompare(b.name) : rank(a) - rank(b)))
            .slice(0, QUICK_BUYERS);
    }, [wholesale, customers, selectedCustomer]);

    // However they were attached, they are the most recent one now.
    const selectedBuyerId = wholesale && selectedCustomer?.isWholesale ? selectedCustomer.id : null;
    useEffect(() => {
        if (!selectedBuyerId) return;
        try {
            localStorage.setItem(RECENT_KEY, JSON.stringify([selectedBuyerId, ...recentBuyers().filter(id => id !== selectedBuyerId)].slice(0, 20)));
        } catch { /* only the order of the shortcuts */ }
    }, [selectedBuyerId]);

    const markWholesale = async (isWholesale: boolean) => {
        if (!selectedCustomer || !onSetWholesaleBuyer || marking) return;
        setMarking(true);
        const saved = await onSetWholesaleBuyer(selectedCustomer, isWholesale);
        setMarking(false);
        if (saved) onSelectCustomer(saved);
    };

    const handleSelect = (customer: Customer) => {
        onSelectCustomer(customer);
        onCustomerNameChange?.('');
        setIsDropdownOpen(false);
        setSaveError(null);
        setSavedNote(null);
    };

    const handleClear = () => {
        onSelectCustomer(null);
        onCustomerPhoneChange?.('');
        onCustomerNameChange?.('');
        setSaveError(null);
        setSavedNote(null);
    };

    // A number is enough on its own (the name then matches what the server
    // would have called them); so is a name, for a regular paying cash whose
    // number the shop already has written down somewhere else.
    const canSave = !saving && (phoneDigits.length >= 7 || typedName.length >= 2);

    const handleSave = async () => {
        if (!canSave) return;
        setSaveError(null);
        setSavedNote(null);

        const name = typedName || nameForPhone(customerPhone);
        const phone = customerPhone.trim();

        // Already on the books under this number: attach them rather than
        // making a second record for the same person.
        const existing = phoneDigits.length >= 7
            ? customers.find(c => samePhone(c.phone, customerPhone))
            : undefined;
        if (existing) {
            handleSelect(existing);
            setSavedNote(`${existing.name} is already a customer — attached to this sale.`);
            return;
        }

        if (!onCreateCustomer) {
            setSavedNote('Saved with this sale.');
            return;
        }

        setSaving(true);
        try {
            const created = await onCreateCustomer({ name, phone, isWholesale: (wholesale && !!onSetWholesaleBuyer && newIsWholesale) || undefined });
            if (created) {
                setNewIsWholesale(false);
                onSelectCustomer(created);
                onCustomerNameChange?.('');
                setSavedNote(`${created.name} saved to Customers.`);
            } else {
                // Offline, or the save was refused: the name and number stay on
                // the sale, and the server writes the customer when it lands.
                setSavedNote('Saved with this sale — the customer record follows when it syncs.');
            }
        } catch (err: any) {
            setSaveError(err?.body?.message || err?.message || 'Could not save this customer.');
        } finally {
            setSaving(false);
        }
    };

    const selectedNeedsPhone = !!selectedCustomer && !selectedCustomer.phone;
    const phoneFieldVisible = !!onCustomerPhoneChange && (!selectedCustomer || selectedNeedsPhone);
    const captureVisible = !selectedCustomer && !!onCustomerPhoneChange;

    return (
        <div className="relative" ref={wrapperRef}>
            <label htmlFor="customer-phone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                {selectedCustomer ? 'Customer on this sale' : 'Add customer to sale'}
            </label>

            {selectedCustomer && (
                <div className="flex items-center justify-between p-3 bg-success-muted dark:bg-primary/10 border border-primary/20 dark:border-primary/30 rounded-2xl shadow-sm transition-all duration-300">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center">
                            <UserCircleIcon className="w-6 h-6 text-primary dark:text-primary" />
                        </div>
                        <div>
                            <p className="font-semibold text-sm text-slate-900 dark:text-primary">{selectedCustomer.name}</p>
                            <p className="text-xs text-primary dark:text-primary">{selectedCustomer.phone || selectedCustomer.email}</p>
                        </div>
                    </div>
                    <button
                        onClick={handleClear}
                        className="p-1.5 text-primary hover:text-on-primary rounded-full hover:bg-primary active:scale-95 transition-all duration-300"
                        aria-label="Remove customer"
                    >
                        <XMarkIcon className="w-4 h-4" />
                    </button>
                </div>
            )}

            {selectedCustomer && wholesale && onSetWholesaleBuyer && (
                <label className="flex items-center gap-2.5 min-h-[44px] px-1 mt-1 text-sm font-medium text-slate-900 dark:text-white">
                    <input type="checkbox" className="w-5 h-5" checked={selectedCustomer.isWholesale === true} disabled={marking}
                        onChange={e => markWholesale(e.target.checked)} />
                    Wholesale buyer
                </label>
            )}

            {quickBuyers.length > 0 && phoneDigits.length === 0 && !typedName && (
                <div className="mb-3" role="group" aria-label="Wholesale buyers">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Wholesale buyers</p>
                    <div className="flex flex-wrap gap-2">
                        {quickBuyers.map(c => (
                            <button key={c.id} type="button" className="cart__pack" onClick={() => handleSelect(c)}>{c.name}</button>
                        ))}
                    </div>
                </div>
            )}

            {phoneFieldVisible && (
                <div className={selectedCustomer ? 'mt-2' : ''}>
                    <input
                        id="customer-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="off"
                        placeholder={selectedNeedsPhone ? `Add ${selectedCustomer!.name}'s phone number...` : 'Phone number'}
                        value={customerPhone}
                        onChange={e => {
                            onCustomerPhoneChange!(e.target.value);
                            setIsDropdownOpen(true);
                            setSavedNote(null);
                        }}
                        onFocus={() => setIsDropdownOpen(true)}
                        className="w-full px-4 py-3 border border-slate-200 dark:border-white/10 rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all shadow-sm"
                    />
                    {selectedNeedsPhone && phoneDigits.length >= 7 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 px-1">
                            Number will be saved to this customer on checkout.
                        </p>
                    )}
                </div>
            )}

            {captureVisible && (
                <div className="mt-2">
                    <input
                        id="customer-name"
                        type="text"
                        autoComplete="off"
                        placeholder="Customer name (optional)"
                        value={customerName}
                        onChange={e => {
                            onCustomerNameChange?.(e.target.value);
                            setIsDropdownOpen(true);
                            setSavedNote(null);
                        }}
                        onFocus={() => setIsDropdownOpen(true)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSave(); } }}
                        className="w-full px-4 py-3 border border-slate-200 dark:border-white/10 rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all shadow-sm"
                    />

                    {wholesale && onSetWholesaleBuyer && (
                        <label className="flex items-center gap-2.5 min-h-[44px] px-1 mt-1 text-sm font-medium text-slate-900 dark:text-white">
                            <input type="checkbox" className="w-5 h-5" checked={newIsWholesale} onChange={e => setNewIsWholesale(e.target.checked)} />
                            Wholesale buyer
                        </label>
                    )}

                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={!canSave}
                        className="mt-2 w-full px-4 py-3 rounded-2xl bg-primary text-on-primary font-semibold text-sm shadow-sm hover:brightness-110 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                        {saving ? 'Saving...' : 'Save to customers'}
                    </button>

                    {saveError ? (
                        <p className="text-xs text-danger mt-1 px-1">{saveError}</p>
                    ) : savedNote ? (
                        <p className="text-xs text-primary mt-1 px-1">{savedNote}</p>
                    ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 px-1">
                            Saved to Customers straight away and attached to this sale.
                        </p>
                    )}
                </div>
            )}

            {isDropdownOpen && !selectedCustomer && matches.length > 0 && (
                <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl rounded-2xl absolute z-20 w-full mt-2 border border-slate-200/50 dark:border-white/10 max-h-60 overflow-auto shadow-[0_8px_30px_rgb(0,0,0,0.12)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)]">
                    <ul className="py-2">
                        {matches.map(customer => (
                            <li
                                key={customer.id}
                                onClick={() => handleSelect(customer)}
                                className="px-4 py-2.5 mx-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer active:scale-[0.98] transition-all duration-200"
                            >
                                <p className="font-semibold text-sm text-slate-900 dark:text-white">{customer.name}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{customer.phone || customer.email}</p>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};

export default CustomerSelect;
