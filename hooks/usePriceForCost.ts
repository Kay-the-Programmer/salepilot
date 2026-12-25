import { useEffect, useState } from 'react';
import { automationApi, PriceForCost } from '../services/automation';

/** A selling price from the shop's usual margin, once a cost has settled. Null when there is none to offer. */
export const usePriceForCost = (cost: number, categoryId: string | undefined, wanted: boolean): PriceForCost | null => {
    const [hint, setHint] = useState<PriceForCost | null>(null);
    useEffect(() => {
        setHint(null);
        if (!wanted || !(cost > 0)) return;
        let live = true;
        const t = setTimeout(() => {
            automationApi.priceForCost(cost, categoryId)
                .then(h => { if (live) setHint(h); }).catch(() => { /* a suggestion, never an error */ });
        }, 400);
        return () => { live = false; clearTimeout(t); };
    }, [cost, categoryId, wanted]);
    return hint;
};

/** Where the suggested margin comes from, in the owner's words. */
export const marginSource = (h: PriceForCost): string =>
    `${Math.round(h.margin * 100)}% margin, ${h.source === 'category' ? 'usual for this category' : h.source === 'store' ? 'usual for your shop' : 'a common starting point'}`;
