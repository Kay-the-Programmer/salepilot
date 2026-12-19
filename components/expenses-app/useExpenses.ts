import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import type { DayRange, ExpenseRow } from './expenseReport';

/** Every expense between two days, newest first. Staff only ever get their own. */
export const fetchExpenses = async ({ from, to }: DayRange, unpaidOnly = false): Promise<ExpenseRow[]> => {
    const params = new URLSearchParams();
    if (from) params.set('startDate', from);
    if (to) params.set('endDate', to);
    if (unpaidOnly) params.set('unpaid', 'true');
    const query = params.toString();
    const data = await api.get<{ items: ExpenseRow[] } | ExpenseRow[]>(`/expenses${query ? `?${query}` : ''}`);
    const items = Array.isArray(data) ? data : data?.items || [];
    return items
        .map(r => ({ ...r, amount: Number(r.amount) || 0 }))
        .sort((a, b) => b.date.localeCompare(a.date)
            || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
};

/**
 * The expenses for a range, refetched when it changes. A null range loads
 * nothing. Rows stay on screen during a reload, and a slow answer for a range
 * that has since been changed is dropped rather than shown under the new one.
 */
export const useExpenses = (range: DayRange | null, unpaidOnly = false) => {
    const [rows, setRows] = useState<ExpenseRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const turn = useRef(0);
    const from = range?.from ?? '', to = range?.to ?? '';
    // Two dates the wrong way round are a half-finished choice, not a request.
    const valid = !!range && !(from && to && from > to);

    const reload = useCallback(async () => {
        const mine = ++turn.current;
        setError(null);
        if (!valid) { setRows([]); return; }
        try {
            const next = await fetchExpenses({ from, to }, unpaidOnly);
            if (mine === turn.current) setRows(next);
        } catch (e: any) {
            if (mine !== turn.current) return;
            setRows([]);
            setError(e?.message || 'Could not load the expenses.');
        }
    }, [valid, from, to, unpaidOnly]);

    useEffect(() => {
        setRows(null);
        reload();
        return () => { turn.current += 1; };
    }, [reload]);

    return { rows: rows ?? [], ready: rows !== null, error, reload };
};
