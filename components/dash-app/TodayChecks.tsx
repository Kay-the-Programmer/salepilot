import React, { useEffect, useState } from 'react';
import { getAgentMonitor, SEVERITY_STYLE, type Finding } from '../../services/agentService';

/**
 * "Things to look at" on Today — the server-side monitor sweep (low stock,
 * unpaid bills, margin slips…). It used to live on its own Insights app at
 * /assistant; it now sits where the owner already looks every morning.
 * Rendered only when the store has the AI assistant module (same gate as before).
 */
const ruleLabel = (rule: string): string =>
    rule.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

/** The shared severity classes are assistant-theme only; the dashboard wears the CRM palette. */
const TONE: Record<Finding['severity'], string> = {
    critical: 'var(--c-error)',
    warning: 'var(--c-secondary)',
    info: 'var(--c-on-surface-variant)',
};

const SHOWN = 6;

export const TodayChecks: React.FC = () => {
    const [findings, setFindings] = useState<Finding[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        getAgentMonitor()
            .then(r => { if (active) setFindings(r?.findings ?? []); })
            .catch(e => { console.error('[today] checks failed', e); if (active) setFailed(true); });
        return () => { active = false; };
    }, []);

    if (failed) return null;

    return (
        <section className="dash-card" style={{ marginTop: 16 }}>
            <div className="dash-card__head">
                <div>
                    <h3 className="dash-card__title">Things to look at</h3>
                    <p className="dash-card__sub">
                        {findings === null ? 'Checking your records…'
                            : findings.length === 0 ? 'All checks passed — nothing needs you right now.'
                            : `${findings.length} thing${findings.length === 1 ? '' : 's'} the checks found.`}
                    </p>
                </div>
            </div>
            {findings && findings.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {findings.slice(0, SHOWN).map(f => {
                        const style = SEVERITY_STYLE[f.severity];
                        return (
                            <div key={f.key} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                                <span className="material-symbols-outlined" role="img" aria-label={style.label} style={{ fontSize: 20, flexShrink: 0, color: TONE[f.severity] }}>{style.icon}</span>
                                <div style={{ minWidth: 0 }}>
                                    <p style={{ margin: 0, fontSize: 'var(--fs-sm)', fontWeight: 500 }}>{f.title}</p>
                                    <p style={{ margin: '2px 0 0', fontSize: 'var(--fs-xs)', opacity: 0.7 }}>{ruleLabel(f.rule)}</p>
                                </div>
                            </div>
                        );
                    })}
                    {findings.length > SHOWN && (
                        <p style={{ margin: 0, fontSize: 'var(--fs-xs)', opacity: 0.7 }}>
                            and {findings.length - SHOWN} more — ask the assistant for the full list.
                        </p>
                    )}
                </div>
            )}
        </section>
    );
};

export default TodayChecks;
