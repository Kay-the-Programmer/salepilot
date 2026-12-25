import React from 'react';

interface PaginationProps {
    total: number;
    page: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
    label?: string;
    className?: string;
}

export const PAGE_SIZES = [10, 20, 50, 100];

const Arrow: React.FC<{ label: string; d: string; disabled: boolean; onClick: () => void }> = ({ label, d, disabled, onClick }) => (
    <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
        className="w-11 h-11 md:w-10 md:h-10 grid place-items-center rounded-lg border border-brand-border bg-surface text-brand-text hover:bg-surface-variant active:scale-95 transition disabled:opacity-40 disabled:pointer-events-none"
    >
        <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
    </button>
);

/**
 * Which part of a long list this is, how much of it to show, and the way to
 * the rest. Fits a 320px column. Gone when the whole list is already in view.
 */
const Pagination: React.FC<PaginationProps> = ({
    total, page, pageSize, onPageChange, onPageSizeChange, label = 'items', className = '',
}) => {
    if (total <= Math.min(pageSize, PAGE_SIZES[0])) return null;

    const pages = Math.max(1, Math.ceil(total / pageSize));
    const first = (page - 1) * pageSize + 1;
    const last = Math.min(page * pageSize, total);
    // A size that is not on the list would show as another one.
    const sizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);

    return (
        <nav aria-label={`Pages of ${label}`} className={`flex items-center justify-between gap-x-2 gap-y-2 flex-wrap px-4 py-2.5 bg-surface text-sm text-brand-text-muted ${className}`}>
            <div className="flex items-center gap-2">
                <span className="tabular-nums whitespace-nowrap" aria-live="polite">
                    <strong className="font-semibold text-brand-text">{first}–{last}</strong> of <strong className="font-semibold text-brand-text">{total}</strong>
                </span>
                <span className="relative">
                    <select
                        aria-label={`How many ${label} on a page`}
                        value={pageSize}
                        onChange={e => { onPageSizeChange(Number(e.target.value)); onPageChange(1); }}
                        className="appearance-none h-11 md:h-9 pl-3 pr-7 rounded-lg border border-brand-border bg-surface text-[16px] md:text-sm font-semibold text-brand-text cursor-pointer outline-none"
                    >
                        {sizes.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <svg aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                </span>
            </div>
            {pages > 1 && (
                <div className="flex items-center gap-1 ml-auto">
                    <Arrow label="Previous page" d="m15 18-6-6 6-6" disabled={page <= 1} onClick={() => onPageChange(page - 1)} />
                    <span className="min-w-[40px] text-center tabular-nums whitespace-nowrap" aria-label={`Page ${page} of ${pages}`}>
                        <strong className="font-semibold text-brand-text">{page}</strong> / {pages}
                    </span>
                    <Arrow label="Next page" d="m9 18 6-6-6-6" disabled={page >= pages} onClick={() => onPageChange(page + 1)} />
                </div>
            )}
        </nav>
    );
};

export default Pagination;
