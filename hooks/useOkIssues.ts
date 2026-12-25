import { useCallback, useEffect, useState } from 'react';

const read = (key: string): Set<string> => {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); }
};

/**
 * What somebody has looked at and said is right, per shop and on this device.
 * The keys carry the figures, so a price that changes later is flagged afresh.
 */
export const useOkIssues = (storeId: string | undefined, list: 'okIssues' | 'skippedIssues' = 'okIssues') => {
    const key = `salepilot.${list}.${storeId || 'none'}`;
    const [ok, setOk] = useState<ReadonlySet<string>>(() => read(key));
    useEffect(() => { setOk(read(key)); }, [key]);
    const accept = useCallback((issueKey: string) => setOk(prev => {
        const next = new Set(prev).add(issueKey);
        try { localStorage.setItem(key, JSON.stringify([...next].slice(-500))); } catch { /* full or blocked: it lasts until reload */ }
        return next;
    }), [key]);
    return { ok, accept };
};
