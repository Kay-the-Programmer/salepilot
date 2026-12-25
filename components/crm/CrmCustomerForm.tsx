import React, { useState, useEffect } from 'react';
import { Customer, StoreSettings } from '../../types';
import LocationPickerModal from '../ui/LocationPickerModal';
import { Icon } from './CrmBits';
import { Banner, Disclosure, Field, Sheet } from '../standalone/AppKit';
import { getCurrentUser } from '../../services/authService';
import { formatMoney } from './crmModel';
import '../contacts/contacts.css';

interface CrmCustomerFormProps {
    isOpen: boolean;
    onClose: () => void;
    /** May return a promise; the form shows Saving and blocks a second tap until it settles. */
    onSave: (customer: Customer) => void | Promise<unknown>;
    customerToEdit?: Customer | null;
    storeSettings?: StoreSettings | null;
}

/**
 * Add / edit a customer. A name and a number is enough, so those come first
 * and the rest waits behind "Address, store credit and notes".
 */
const getInitialState = (): Omit<Customer, 'id' | 'createdAt'> => ({
    name: '',
    email: '',
    phone: '',
    address: { street: '', city: '', state: '', zip: '' },
    notes: '',
    storeCredit: 0,
    accountBalance: 0,
});

export const CrmCustomerForm: React.FC<CrmCustomerFormProps> = ({ isOpen, onClose, onSave, customerToEdit, storeSettings }) => {
    const [customer, setCustomer] = useState(getInitialState());
    const [error, setError] = useState('');
    const [isMapOpen, setIsMapOpen] = useState(false);
    const [more, setMore] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setError('');
            setMore(!!(customerToEdit?.notes || customerToEdit?.address?.street || customerToEdit?.address?.city));
            if (customerToEdit) {
                const initialData = { ...getInitialState(), ...customerToEdit };
                if (!initialData.address) {
                    initialData.address = getInitialState().address;
                }
                setCustomer(initialData);
            } else {
                setCustomer(getInitialState());
            }
        }
    }, [customerToEdit, isOpen]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        if (name === 'storeCredit') {
            setCustomer(prev => ({ ...prev, storeCredit: parseFloat(value) || 0 }));
        } else {
            setCustomer(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setCustomer(prev => ({ ...prev, address: { ...prev.address!, [name]: value } }));
    };

    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        if (!customer.name.trim()) {
            setError('Customer name is required.');
            return;
        }
        const finalCustomer: Customer = {
            ...customer,
            id: customerToEdit?.id || `cust_${new Date().toISOString()}`,
            createdAt: customerToEdit?.createdAt || new Date().toISOString(),
        };
        // Sent only when changed here: a customer may have replied STOP while
        // this form was open, and saving a new address must not undo that.
        if (customerToEdit && !!customer.marketingOptIn === !!customerToEdit.marketingOptIn) delete finalCustomer.marketingOptIn;
        setSaving(true);
        try { await onSave(finalCustomer); } finally { setSaving(false); }
    };

    if (!isOpen) return null;

    // Who pays wholesale is a pricing decision; the server refuses it from a cashier too.
    const mayPrice = ['admin', 'superadmin'].includes(getCurrentUser()?.role ?? '');
    const currency = storeSettings?.currency?.symbol ?? '$';

    return (
        <>
            <Sheet
                title={customerToEdit ? 'Edit customer' : 'Add customer'}
                subtitle={customerToEdit
                    ? `Store credit ${formatMoney(customerToEdit.storeCredit || 0, storeSettings)} · Owes ${formatMoney(customerToEdit.accountBalance || 0, storeSettings)}`
                    : undefined}
                // Escape on the map closes nothing behind it.
                onClose={() => { if (!isMapOpen) onClose(); }}
                footerRow
                footer={<>
                    <button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button>
                    <button type="submit" form="crm-customer-form" className="ak-btn" disabled={saving}>{saving ? 'Saving…' : 'Save customer'}</button>
                </>}
            >
                <form id="crm-customer-form" className="ct-form" onSubmit={handleSubmit} noValidate>
                    {error && <Banner tone="bad" icon="error">{error}</Banner>}
                    <Field label="Full name">
                        <input className="ak-input" name="name" value={customer.name} onChange={handleChange} placeholder="e.g. Mary Banda" autoFocus />
                    </Field>
                    <Field label="Phone number">
                        <input className="ak-input" name="phone" type="tel" value={customer.phone || ''} onChange={handleChange} placeholder="0977 123456" />
                    </Field>
                    <Field label="Email">
                        <input className="ak-input" name="email" type="email" value={customer.email || ''} onChange={handleChange} placeholder="Optional" />
                    </Field>

                    <div>
                        <label className="ct-check">
                            <input
                                type="checkbox"
                                checked={customer.marketingOptIn === true}
                                onChange={e => setCustomer(prev => ({ ...prev, marketingOptIn: e.target.checked }))}
                            />
                            Agreed to hear about offers
                        </label>
                        <p className="ak-note" style={{ margin: 0 }}>Tick this only if they said yes. If they reply STOP on WhatsApp it is turned off.</p>
                    </div>

                    {storeSettings?.wholesaleEnabled && (
                        <div>
                            <label className="ct-check">
                                <input
                                    type="checkbox"
                                    checked={customer.isWholesale === true}
                                    disabled={!mayPrice}
                                    onChange={e => setCustomer(prev => ({ ...prev, isWholesale: e.target.checked }))}
                                />
                                Wholesale buyer
                            </label>
                            <p className="ak-note" style={{ margin: 0 }}>
                                {mayPrice ? 'The till charges them your wholesale prices.' : 'Only an owner or manager can change this.'}
                            </p>
                        </div>
                    )}

                    <Disclosure label="Address, store credit and notes" open={more} onToggle={() => setMore(v => !v)}>
                        <Field label="Street">
                            <input className="ak-input" name="street" value={customer.address?.street || ''} onChange={handleAddressChange} placeholder="12 Cairo Road" />
                        </Field>
                        <button type="button" className="ak-btn-ghost" onClick={() => setIsMapOpen(true)}>
                            <Icon name="location_on" size={18} /> Pick on map
                        </button>
                        <div className="ak-form" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
                            <Field label="Town or city">
                                <input className="ak-input" name="city" value={customer.address?.city || ''} onChange={handleAddressChange} placeholder="Lusaka" />
                            </Field>
                            <Field label="Province">
                                <input className="ak-input" name="state" value={customer.address?.state || ''} onChange={handleAddressChange} />
                            </Field>
                            <Field label="Postal code">
                                <input className="ak-input" name="zip" value={customer.address?.zip || ''} onChange={handleAddressChange} />
                            </Field>
                        </div>
                        <Field label={`Store credit (${currency})`} hint="Prepaid balance the customer can spend in store.">
                            <input
                                className="ak-input" name="storeCredit" type="number" inputMode="decimal" min="0" step="0.01"
                                value={customer.storeCredit?.toString() || '0'} onChange={handleChange}
                            />
                        </Field>
                        <Field label="Notes">
                            <textarea className="ak-input" name="notes" rows={3} value={customer.notes || ''} onChange={handleChange} placeholder="What they like, who they are" />
                        </Field>
                    </Disclosure>
                </form>
            </Sheet>

            {isMapOpen && (
                // Above the sheet, whose layer is higher than the map's own.
                <div style={{ position: 'relative', zIndex: 2100 }}>
                    <LocationPickerModal
                        isOpen={isMapOpen}
                        onClose={() => setIsMapOpen(false)}
                        onSelect={(loc: any) => {
                            setCustomer(prev => ({
                                ...prev,
                                address: {
                                    street: loc.details?.street || loc.address.split(',')[0] || '',
                                    city: loc.details?.city || '',
                                    state: loc.details?.state || '',
                                    zip: loc.details?.zip || '',
                                },
                            }));
                            setIsMapOpen(false);
                        }}
                        title="Set Customer Location"
                    />
                </div>
            )}
        </>
    );
};

export default CrmCustomerForm;
