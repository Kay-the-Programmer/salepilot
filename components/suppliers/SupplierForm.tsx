import React, { useEffect, useMemo, useState } from 'react';
import { Supplier } from '../../types';
import { Banner, Disclosure, Field, Sheet } from '../standalone/AppKit';
// The kit's colours come from crm.css; imported here so the form stands up
// wherever it is mounted, not only inside an app that already loaded it.
import '../crm/crm.css';
import '../contacts/contacts.css';

interface SupplierFormProps {
    isOpen: boolean;
    onClose: () => void;
    /** May return a promise; the form shows Saving and blocks a second tap until it settles. */
    onSave: (supplier: Supplier) => void | Promise<unknown>;
    supplierToEdit?: Supplier | null;
}

const getInitialState = (): Omit<Supplier, 'id'> => ({
    name: '', contactPerson: '', phone: '', email: '', address: '', paymentTerms: '', bankingDetails: '', notes: '',
});

const TERM_OPTIONS = ['Net 15', 'Net 30', 'Net 60', 'Due on receipt'];

/**
 * Add / edit a supplier. The one supplier form.
 *
 * There were two: this one, and a 383-line `SupplierFormModal` on the old
 * dark palette that the product editor still opened when you added a
 * supplier mid-product. Same eight fields, same name-required rule, same
 * payload — its own header even said so — but a shop adding a supplier from
 * Procure and a shop adding one from a product saw two different screens,
 * and only this one refuses a second tap while it is saving.
 *
 * It lived under `procure-app/` while the product editor was its other
 * caller, which is why it was easier to copy than to reach for.
 */
export const SupplierForm: React.FC<SupplierFormProps> = ({ isOpen, onClose, onSave, supplierToEdit }) => {
    const [supplier, setSupplier] = useState(getInitialState());
    const [error, setError] = useState('');
    const [more, setMore] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setError('');
            setMore(!!(supplierToEdit?.address || supplierToEdit?.bankingDetails || supplierToEdit?.notes));
            setSupplier(supplierToEdit ? { ...getInitialState(), ...supplierToEdit } : getInitialState());
        }
    }, [supplierToEdit, isOpen]);

    const change = (name: keyof Supplier, value: string) => setSupplier(prev => ({ ...prev, [name]: value }));

    const [saving, setSaving] = useState(false);
    const submit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (saving) return;
        if (!supplier.name.trim()) { setError('Supplier name is required.'); return; }
        const finalSupplier: Supplier = { ...supplier, id: supplierToEdit?.id || `sup_${Date.now()}` } as Supplier;
        setSaving(true);
        try { await onSave(finalSupplier); } finally { setSaving(false); }
    };

    const termOptions = useMemo(() => {
        const opts = [...TERM_OPTIONS];
        if (supplier.paymentTerms && !opts.includes(supplier.paymentTerms)) opts.unshift(supplier.paymentTerms);
        return opts;
    }, [supplier.paymentTerms]);

    if (!isOpen) return null;

    return (
        <Sheet
            title={supplierToEdit ? 'Edit supplier' : 'Add supplier'}
            onClose={onClose}
            footerRow
            footer={<>
                <button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button>
                <button type="button" className="ak-btn" disabled={saving} onClick={() => submit()}>{saving ? 'Saving…' : 'Save supplier'}</button>
            </>}
        >
            {/* Stopped here: the product editor opens this inside its own form. */}
            <form className="ct-form" onSubmit={e => { e.stopPropagation(); submit(e); }}>
                {error && <Banner tone="bad" icon="error">{error}</Banner>}
                <Field label="Business name">
                    <input className="ak-input" value={supplier.name} onChange={e => change('name', e.target.value)} placeholder="Who you buy from" autoFocus />
                </Field>
                <Field label="Phone number">
                    <input className="ak-input" type="tel" value={supplier.phone || ''} onChange={e => change('phone', e.target.value)} placeholder="0977 123456" />
                </Field>
                <Field label="Contact person">
                    <input className="ak-input" value={supplier.contactPerson || ''} onChange={e => change('contactPerson', e.target.value)} placeholder="Who to ask for" />
                </Field>
                <Field label="Email">
                    <input className="ak-input" type="email" value={supplier.email || ''} onChange={e => change('email', e.target.value)} placeholder="Optional" />
                </Field>
                <Field label="Payment terms">
                    <select className="ak-input" value={supplier.paymentTerms || ''} onChange={e => change('paymentTerms', e.target.value)}>
                        <option value="">No specific terms</option>
                        {termOptions.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                </Field>
                <Disclosure label="Address, payment details and notes" open={more} onToggle={() => setMore(v => !v)}>
                    <Field label="Address">
                        <input className="ak-input" value={supplier.address || ''} onChange={e => change('address', e.target.value)} placeholder="Street, town" />
                    </Field>
                    <Field label="Payment details">
                        <textarea className="ak-input" rows={3} value={supplier.bankingDetails || ''} onChange={e => change('bankingDetails', e.target.value)} placeholder="Bank account or mobile money number" />
                    </Field>
                    <Field label="Notes">
                        <textarea className="ak-input" rows={3} value={supplier.notes || ''} onChange={e => change('notes', e.target.value)} placeholder="Delivery days, minimum order" />
                    </Field>
                </Disclosure>
                <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
            </form>
        </Sheet>
    );
};

export default SupplierForm;
