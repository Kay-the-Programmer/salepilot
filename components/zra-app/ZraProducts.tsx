import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banner, Chip, EmptyState, Field, SearchBox, Segmented, SkeletonRows } from '../standalone/AppKit';
import { useToast } from '../../contexts/ToastContext';
import {
    ITEM_CLASS_RE, classifyZraProducts, listZraProducts, zraErrorMessage, type ZraProduct,
} from '../../services/zra';

/** UNGM's public UNSPSC browser — the code list ZRA's item codes come from. */
const UNSPSC_LOOKUP = 'https://www.ungm.org/Public/UNSPSC';

type Filter = 'missing' | 'all';

interface Props {
    taxTypes: Record<string, string>;
    /** Inside the wizard: no page header of its own. */
    compact?: boolean;
    onChanged?: () => void;
    onMissingChange?: (n: number) => void;
}

/**
 * Give products their ZRA item code, many at a time.
 *
 * The products come grouped by category because that is usually how codes
 * fall — one code per shelf — so "tick the whole category" is one tap.
 */
export const ZraProducts: React.FC<Props> = ({ taxTypes, compact, onChanged, onMissingChange }) => {
    const { showToast } = useToast();
    const [filter, setFilter] = useState<Filter>('missing');
    const [q, setQ] = useState('');
    const [query, setQuery] = useState('');
    const [rows, setRows] = useState<ZraProduct[]>([]);
    const [counts, setCounts] = useState({ total: 0, missing: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [code, setCode] = useState('');
    const [taxType, setTaxType] = useState<string>('');
    const [saving, setSaving] = useState(false);
    const [codeError, setCodeError] = useState<string | null>(null);

    // Debounce the search so typing does not fire a request per key.
    useEffect(() => {
        const t = setTimeout(() => setQuery(q.trim()), 250);
        return () => clearTimeout(t);
    }, [q]);

    const load = useCallback(async () => {
        setError(null);
        try {
            const res = await listZraProducts({ missing: filter === 'missing', q: query || undefined });
            setRows(res.products);
            setCounts({ total: res.total, missing: res.missing });
            onMissingChange?.(res.missing);
        } catch (err) {
            setError(zraErrorMessage(err, 'Could not load your products.'));
        } finally {
            setLoading(false);
        }
    }, [filter, query, onMissingChange]);

    useEffect(() => { setLoading(true); load(); }, [load]);

    const groups = useMemo(() => {
        const m = new Map<string, ZraProduct[]>();
        for (const r of rows) {
            const k = r.category || 'No category';
            if (!m.has(k)) m.set(k, []);
            m.get(k)!.push(r);
        }
        return [...m.entries()];
    }, [rows]);

    const toggle = (id: string) => setPicked(p => {
        const n = new Set(p);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
    });
    const toggleMany = (ids: string[]) => setPicked(p => {
        const n = new Set(p);
        const allOn = ids.every(id => n.has(id));
        ids.forEach(id => (allOn ? n.delete(id) : n.add(id)));
        return n;
    });

    const apply = async () => {
        const clean = code.replace(/\s+/g, '');
        if (!ITEM_CLASS_RE.test(clean)) {
            setCodeError('An item code is 8 to 10 digits, like 50202306.');
            return;
        }
        setCodeError(null);
        setSaving(true);
        try {
            const res = await classifyZraProducts([...picked], clean, taxType || undefined);
            showToast(res.message, 'success');
            setPicked(new Set());
            setCode('');
            await load();
            onChanged?.();
        } catch (err) {
            setCodeError(zraErrorMessage(err, 'Could not save the code.'));
        } finally {
            setSaving(false);
        }
    };

    const allVisible = rows.map(r => r.id);
    const allPicked = allVisible.length > 0 && allVisible.every(id => picked.has(id));

    return (
        <div className="ak-stack">
            {!compact && (
                <header className="ak-head">
                    <div className="ak-head__text">
                        <h1 className="ak-head__title">Product codes for ZRA</h1>
                        <p className="ak-head__sub">
                            {counts.missing === 0
                                ? `All ${counts.total} products have a ZRA item code.`
                                : `${counts.missing} of ${counts.total} products still need a ZRA item code.`}
                        </p>
                    </div>
                </header>
            )}

            <Banner tone="info" icon="help">
                Not sure of a code? ZRA uses the UNSPSC list.{' '}
                <a href={UNSPSC_LOOKUP} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, textDecoration: 'underline' }}>
                    Search it here
                </a>{' '}
                by product name and use the 8-digit commodity code. Your accountant or ZRA can confirm the right one.
            </Banner>

            <div className="ak-toolbar">
                <Segmented
                    ariaLabel="Which products"
                    value={filter}
                    onChange={(f) => { setFilter(f); setPicked(new Set()); }}
                    options={[
                        { id: 'missing', label: 'Needs a code', count: counts.missing },
                        { id: 'all', label: 'All products', count: counts.total },
                    ]}
                />
                <SearchBox value={q} onChange={setQ} placeholder="Search products or categories" />
            </div>

            {error && <Banner tone="bad" icon="error">{error}</Banner>}

            {loading ? <SkeletonRows count={6} /> : rows.length === 0 ? (
                <div className="ak-card">
                    <EmptyState
                        icon={filter === 'missing' ? 'task_alt' : 'inventory_2'}
                        title={filter === 'missing' ? (query ? 'Nothing matches that search' : 'Every product has a code') : 'No products found'}
                        body={filter === 'missing' && !query ? 'Sales of all your products can be sent to ZRA.' : undefined}
                    />
                </div>
            ) : (
                <div className="ak-card" style={{ overflow: 'hidden' }}>
                    <label className="zra-group" style={{ cursor: 'pointer' }}>
                        <input type="checkbox" className="zra-check" checked={allPicked} onChange={() => toggleMany(allVisible)} />
                        <span className="ak-grow">Select all {rows.length} shown</span>
                    </label>
                    {groups.map(([cat, items]) => {
                        const ids = items.map(i => i.id);
                        const on = ids.every(id => picked.has(id));
                        return (
                            <div key={cat}>
                                <label className="zra-group" style={{ cursor: 'pointer', background: 'transparent', borderTop: '1px solid var(--c-outline-variant)' }}>
                                    <input type="checkbox" className="zra-check" checked={on} onChange={() => toggleMany(ids)} />
                                    <span className="ak-grow">{cat}</span>
                                    <span>{items.length}</span>
                                </label>
                                <div className="ak-rows">
                                    {items.map(p => (
                                        <label key={p.id} className="ak-row" style={{ cursor: 'pointer' }}>
                                            <input type="checkbox" className="zra-check" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                                            <span className="ak-row__main">
                                                <span className="ak-row__name">{p.name}</span>
                                                {p.taxType && <span className="ak-row__meta"> · {taxTypes[p.taxType] || p.taxType}</span>}
                                            </span>
                                            {p.itemClassCode
                                                ? <Chip tone="good">{p.itemClassCode}</Chip>
                                                : <Chip tone="warn">No code</Chip>}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {picked.size > 0 && (
                <div className="zra-applybar" role="region" aria-label="Set a code on the selected products">
                    <Field label={`ZRA item code for ${picked.size} product${picked.size === 1 ? '' : 's'}`}>
                        <input
                            className={`ak-input${codeError ? ' is-bad' : ''}`}
                            value={code}
                            onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 10)); setCodeError(null); }}
                            onKeyDown={e => { if (e.key === 'Enter') apply(); }}
                            inputMode="numeric"
                            placeholder="e.g. 50202306"
                            autoFocus
                        />
                        {codeError && <span className="zra-err">{codeError}</span>}
                    </Field>
                    <Field label="ZRA tax type">
                        <select className="ak-input" value={taxType} onChange={e => setTaxType(e.target.value)}>
                            <option value="">Follow the product’s tax setting</option>
                            {Object.entries(taxTypes).map(([k, name]) => <option key={k} value={k}>{k} — {name}</option>)}
                        </select>
                    </Field>
                    <div className="ak-wrap">
                        <button type="button" className="ak-btn ak-btn-ghost" onClick={() => setPicked(new Set())} disabled={saving}>Clear</button>
                        <button type="button" className="ak-btn" onClick={apply} disabled={saving || !code}>
                            {saving ? 'Saving…' : 'Set code'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ZraProducts;
