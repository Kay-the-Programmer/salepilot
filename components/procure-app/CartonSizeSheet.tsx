import React, { useState } from 'react';
import { Product, StoreSettings } from '../../types';
import { Sheet, Field, MoneyInput, digitsOnly } from '../standalone/AppKit';
import { num, formatMoney } from '../crm/crmModel';

/**
 * "How does this come from the supplier?" — set a product's carton size and
 * carton price right where you are buying it.
 *
 * The carton price used to live only behind the "Receive by Carton / Box?"
 * toggle deep in the product form, so nobody found it while ordering. Saving
 * here writes the same three fields that form does: units per carton, the
 * carton price, and the unit cost worked out from them.
 */
export interface CartonSize { unitsPerCarton: number; cartonPrice: number }

/** Units in a carton, or 0 when the product isn't bought by the carton. */
export const cartonSizeOf = (p?: Pick<Product, 'unitsPerCarton' | 'unitOfMeasure'> | null): number =>
    p && p.unitOfMeasure !== 'kg' && num(p.unitsPerCarton) > 1 ? num(p.unitsPerCarton) : 0;

export const CartonSizeSheet: React.FC<{
    product: Product;
    storeSettings: StoreSettings;
    onClose: () => void;
    /** Resolves when saved; the sheet closes itself afterwards. */
    onSave: (size: CartonSize) => Promise<unknown> | void;
}> = ({ product, storeSettings, onClose, onSave }) => {
    const [units, setUnits] = useState(num(product.unitsPerCarton) > 1 ? String(product.unitsPerCarton) : '');
    const [price, setPrice] = useState(() => {
        if (num(product.cartonPrice) > 0) return String(product.cartonPrice);
        const u = num(product.unitsPerCarton);
        return u > 1 && num(product.costPrice) > 0 ? String(Math.round(num(product.costPrice) * u * 100) / 100) : '';
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const u = parseInt(units, 10) || 0;
    const pr = parseFloat(price) || 0;
    const valid = u > 1 && pr > 0;
    const unitCost = valid ? pr / u : 0;

    const save = async () => {
        if (!valid || saving) return;
        setSaving(true);
        setError(null);
        try {
            await onSave({ unitsPerCarton: u, cartonPrice: pr });
            onClose();
        } catch (err: any) {
            setError(err?.body?.message || err?.message || 'Could not save. Check your connection and try again.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Sheet
            title="Carton size & price"
            subtitle={product.name}
            onClose={onClose}
            footerRow
            footer={<>
                <button type="button" className="ak-btn-ghost" onClick={onClose}>Cancel</button>
                <button type="button" className="ak-btn" disabled={!valid || saving} onClick={save}>
                    {saving ? 'Saving…' : 'Save'}
                </button>
            </>}
        >
            <Field label="Units in one carton" hint="How many you sell one at a time from each carton.">
                <input
                    className="ak-input"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    placeholder="e.g. 24"
                    value={units}
                    onChange={e => setUnits(digitsOnly(e.target.value))}
                />
            </Field>
            <Field label="Price of one carton" hint="What the supplier charges you for a full carton.">
                <MoneyInput value={price} onChange={setPrice} ariaLabel="Carton price" />
            </Field>
            <p className="ak-hint" style={{ margin: '4px 0 0', fontSize: 'var(--fs-sm)', color: 'var(--c-on-surface-variant)' }}>
                {valid
                    ? <>That's <b>{formatMoney(unitCost, storeSettings)}</b> a unit — saved as this product's cost price.</>
                    : 'Enter both to see the cost of one unit.'}
            </p>
            {error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 'var(--fs-sm)', color: 'var(--c-error)' }}>{error}</p>}
        </Sheet>
    );
};

export default CartonSizeSheet;
