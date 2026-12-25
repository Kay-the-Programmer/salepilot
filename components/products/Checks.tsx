import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Check, CheckAction } from '../../utils/productChecks';

/**
 * Holds a save back until every question has an answer.
 *
 * A check appears once the typing pauses, so "1" on the way to "100" is not
 * called a loss, and goes the moment it stops being true. "It's right" is
 * remembered for those exact numbers only: change one and it asks again.
 */
export const useCheckGate = (checks: Check[]) => {
    const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
    const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
    const latest = useRef(checks);
    latest.current = checks;
    const box = useRef<HTMLElement | null>(null);

    const signature = checks.map(c => c.key).join('|');
    useEffect(() => {
        const t = setTimeout(() => setSettled(new Set(latest.current.map(c => c.key))), 600);
        return () => clearTimeout(t);
    }, [signature]);

    const waiting = checks.filter(c => c.level !== 'tip' && !accepted.has(c.key));
    const accept = useCallback((key: string) => setAccepted(prev => new Set(prev).add(key)), []);
    /** Call on Save. False means something is still open, and it is now on screen. */
    const pass = (): boolean => {
        if (!waiting.length) return true;
        setSettled(new Set(checks.map(c => c.key)));
        setTimeout(() => {
            const card = box.current?.querySelector<HTMLElement>('[data-check="open"]');
            card?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            card?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
        }, 30);
        return false;
    };
    return {
        visible: checks.filter(c => settled.has(c.key) && !accepted.has(c.key)),
        waiting: waiting.filter(c => settled.has(c.key)).length,
        accept,
        pass,
        /** Put on the element holding every CheckList, so `pass` can find the first open one. */
        box: useCallback((el: HTMLElement | null) => { box.current = el; }, []),
    };
};

const TONE = {
    stop: { card: 'border-danger/40 bg-danger-muted/60', icon: 'text-danger', path: 'M12 9v4m0 3.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z' },
    ask: { card: 'border-warning/50 bg-warning-muted', icon: 'text-warning', path: 'M12 9v3.75m0 3h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z' },
    tip: { card: 'border-brand-border bg-surface-variant/60', icon: 'text-brand-text-muted', path: 'M12 11.5v5m0-8.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z' },
};

const btn = 'min-h-[40px] px-3 py-2 rounded-lg text-sm font-bold text-left transition active:scale-95';

/** The checks for one part of a screen, each with the button that puts it right. */
export const CheckList: React.FC<{
    checks: Check[];
    onFix: (action: CheckAction) => void;
    onAccept: (key: string) => void;
    className?: string;
}> = ({ checks, onFix, onAccept, className = '' }) => (
    <div aria-live="polite" className={checks.length ? `space-y-2 ${className}` : ''}>
        {checks.map(c => (
            <div key={c.id} data-check={c.level === 'tip' ? 'tip' : 'open'} className={`rounded-lg border p-3 ${TONE[c.level].card}`}>
                <div className="flex gap-2.5">
                    <svg aria-hidden className={`w-5 h-5 shrink-0 ${TONE[c.level].icon}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={TONE[c.level].path} /></svg>
                    <p className="text-sm font-medium text-brand-text leading-snug">{c.text}</p>
                </div>
                {(c.level === 'ask' || !!c.fixes?.length) && (
                    <div className="mt-2.5 flex flex-wrap gap-2 pl-[30px]">
                        {c.fixes?.map(f => (
                            <button key={f.label} type="button" onClick={() => onFix(f.action)}
                                className={`${btn} ${c.level === 'tip' ? 'border border-brand-border bg-surface text-primary' : 'bg-primary text-on-primary'}`}>
                                {f.label}
                            </button>
                        ))}
                        {c.level === 'ask' && (
                            <button type="button" onClick={() => onAccept(c.key)} className={`${btn} border border-brand-border bg-surface text-brand-text`}>
                                It&rsquo;s right
                            </button>
                        )}
                    </div>
                )}
            </div>
        ))}
    </div>
);

/** What a save button says while something is open. */
export const saveLabel = (waiting: number, normal: string): string =>
    waiting === 0 ? normal : waiting === 1 ? 'Check 1 thing first' : `Check ${waiting} things first`;
