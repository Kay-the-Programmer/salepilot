import React, { useEffect, useRef, useState } from 'react';
import { useScrollEdges, scrollChildIntoView, rovingKeys } from '../standalone/SubNav';

export type InventoryView = 'products' | 'categories' | 'sizes' | 'expiry';

/** Which optional views this shop actually uses. */
export type ViewsInUse = { sizes: boolean; expiry: boolean };

/** What each optional view is for, said where it is offered. */
const OPTIONAL_HINT: Record<'sizes' | 'expiry', string> = {
    sizes: 'One product in several sizes or colours: clothes, shoes, paint',
    expiry: 'Batches with use-by dates: food, drinks, medicine',
};

const VIEWS: { id: InventoryView; label: string; short: string }[] = [
    { id: 'products', label: 'Products', short: 'Products' },
    { id: 'categories', label: 'Categories', short: 'Categories' },
    { id: 'sizes', label: 'Sizes & colours', short: 'Sizes' },
    { id: 'expiry', label: 'Expiry dates', short: 'Expiry' },
];

/**
 * The four views of the Inventory section. Underlined text tabs rather than a
 * filled segmented control: they sit right under the app's own section tabs,
 * and a second heavy bar there read as a second navigation. Scrolls sideways
 * on a narrow phone instead of wrapping.
 */
const InventoryViewTabs: React.FC<{
    value: InventoryView;
    onChange: (v: InventoryView) => void;
    className?: string;
    /** Sizes and Expiry are tabs only once the shop uses them (or is on one);
     *  until then they wait under "More", each saying who it is for. */
    inUse?: ViewsInUse;
}> = ({ value, onChange, className = '', inUse }) => {
    const shown = (id: InventoryView) =>
        id === 'products' || id === 'categories' || !inUse || inUse[id] || value === id;
    const tabs = VIEWS.filter(v => shown(v.id));
    const extra = VIEWS.filter(v => !shown(v.id)) as { id: 'sizes' | 'expiry'; label: string; short: string }[];
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);

    // Same behaviour as every other tab row: edge fades, the active tab kept
    // in view on a phone, arrow keys between tabs.
    const row = useRef<HTMLDivElement>(null);
    const edges = useScrollEdges(row);
    const activeIndex = Math.max(0, tabs.findIndex(v => v.id === value));
    useEffect(() => {
        scrollChildIntoView(row.current, row.current?.children[activeIndex] as HTMLElement | null);
    }, [activeIndex]);
    const pick = (i: number) => {
        onChange(tabs[i].id);
        (row.current?.children[i] as HTMLElement | undefined)?.focus();
    };

    const tabClass = (on: boolean) =>
        `shrink-0 h-9 border-b-2 text-sm font-bold whitespace-nowrap transition-colors ${on ? 'border-primary text-primary' : 'border-transparent text-brand-text-muted hover:text-brand-text'}`;

    return (
        <div className={`flex items-center gap-5 ${className}`}>
            <div ref={row} role="tablist" aria-label="Inventory view" onKeyDown={rovingKeys(pick, tabs.length, activeIndex)} className={`sp-fade-x flex items-center gap-5 overflow-x-auto scrollbar-hide min-w-0${edges.start ? ' has-start' : ''}${edges.end ? ' has-end' : ''}`}>
                {tabs.map(v => {
                    const on = v.id === value;
                    return (
                        <button key={v.id} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(v.id)} className={tabClass(on)}>
                            <span className="sm:hidden">{v.short}</span>
                            <span className="hidden sm:inline">{v.label}</span>
                        </button>
                    );
                })}
            </div>
            {extra.length > 0 && (
                <div className="relative shrink-0" ref={box}>
                    <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} className={tabClass(false)}>
                        More ▾
                    </button>
                    {open && (
                        <div role="menu" className="absolute left-0 top-full mt-1 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl bg-surface border border-brand-border shadow-xl p-1.5">
                            {extra.map(v => (
                                <button key={v.id} type="button" role="menuitem" onClick={() => { setOpen(false); onChange(v.id); }}
                                    className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-surface-variant">
                                    <span className="block text-sm font-bold text-brand-text">{v.label}</span>
                                    <span className="block text-xs text-brand-text-muted">{OPTIONAL_HINT[v.id]}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default InventoryViewTabs;
