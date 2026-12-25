import React from 'react';
import { ISSUE_LABEL, ISSUE_ORDER, IssueId, ProductIssue } from '../../utils/productChecks';

/**
 * What is wrong with the catalogue, above the catalogue: how many products
 * need a look, what is the matter, and one tap to put them right one by one. Gone when
 * there is nothing to fix.
 */
const NeedsLook: React.FC<{
    issues: ReadonlyMap<string, ProductIssue>;
    showing: boolean;
    onShow: (on: boolean) => void;
    onFix: () => void;
}> = ({ issues, showing, onShow, onFix }) => {
    if (!issues.size) return null;
    const counts = new Map<IssueId, number>();
    issues.forEach(i => counts.set(i.id, (counts.get(i.id) ?? 0) + 1));
    const urgent = !!counts.get('loss') || !!counts.get('extra-zero');
    const n = issues.size;
    return (
        <section aria-label="Products that need a look" className={`flex flex-wrap items-center gap-x-3 gap-y-3 p-3 sm:p-4 md:p-3 rounded-xl border ${urgent ? 'border-danger/30 bg-danger-muted/50' : 'border-warning/40 bg-warning-muted'}`}>
            <svg aria-hidden className={`w-6 h-6 shrink-0 ${urgent ? 'text-danger' : 'text-warning'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v3.75m0 3h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
            <div className="flex-1 min-w-[150px]">
                <p className="text-sm font-bold text-brand-text">{n} product{n === 1 ? ' needs' : 's need'} a look</p>
                <p className="text-sm text-brand-text-muted">
                    {ISSUE_ORDER.filter(id => counts.get(id)).map(id => `${counts.get(id)} ${ISSUE_LABEL[id]}`).join(' · ')}
                </p>
            </div>
            <div className="flex w-full sm:w-auto gap-2">
                <button type="button" onClick={() => onShow(!showing)} aria-pressed={showing}
                    className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-lg text-sm font-bold active:scale-95 transition border border-brand-border bg-surface text-brand-text">
                    {showing ? 'Show all products' : 'Show them'}
                </button>
                <button type="button" onClick={onFix}
                    className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-lg text-sm font-bold active:scale-95 transition bg-primary text-on-primary">
                    {n === 1 ? 'Fix it' : 'Fix them'}
                </button>
            </div>
        </section>
    );
};

export default NeedsLook;
