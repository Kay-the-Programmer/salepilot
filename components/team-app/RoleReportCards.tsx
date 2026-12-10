import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Icon } from '../crm/CrmBits';
import { RoleCardSetting, RoleReportConfig } from '../../utils/reportCards';

/**
 * "Choose what your staff can see" — the shop owner's switches.
 *
 * This is the answer to the objection that keeps an owner-operator from ever
 * creating a second login: *I don't want my girl seeing my profit.* Before
 * this, the honest reply was that staff see no reports at all, which is why
 * real shops hand out admin accounts instead — a production audit on
 * 2026-12-10 found a shop assistant holding `admin`, and therefore the books.
 *
 * Only the OWNER may move these. A second admin sees them read-only: the
 * server decides (`canEdit`, derived from `stores.owner_id`), not this
 * component, and PUT answers 403 to anyone else regardless of what is
 * rendered. Every card listed here is one the role's permissions already
 * allow, so no switch can hand over anything the role could not be trusted
 * with — the server refuses that too.
 */
const Switch: React.FC<{
    on: boolean;
    label: string;
    disabled?: boolean;
    onChange: (next: boolean) => void;
}> = ({ on, label, disabled, onChange }) => (
    <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={disabled}
        className={`crm-switch${on ? ' is-on' : ''}`}
        style={disabled ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
        onClick={() => onChange(!on)}
    >
        <span className="crm-switch__knob" />
    </button>
);

export const RoleReportCards: React.FC<{ onToast?: (msg: string) => void }> = ({ onToast }) => {
    const [config, setConfig] = useState<RoleReportConfig | null>(null);
    const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
    const [saving, setSaving] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await api.get<RoleReportConfig>('/settings/role-reports');
                if (cancelled) return;
                setConfig(res);
                setState('ready');
            } catch {
                if (cancelled) return;
                setState('error');
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const toggle = async (role: string, card: RoleCardSetting, next: boolean) => {
        if (!config?.canEdit) return;
        setSaving(`${role}:${card.key}`);
        // Optimistic, then reconciled with what the server reports back — the
        // server is what decides, so its answer replaces this either way.
        setConfig(prev => prev && ({
            ...prev,
            roles: prev.roles.map(r => r.role !== role ? r : ({
                ...r,
                cards: r.cards.map(c => c.key === card.key ? { ...c, enabled: next, isDefault: false } : c),
            })),
        }));
        try {
            const res = await api.put<{ role: string; cards: RoleCardSetting[] }>(
                '/settings/role-reports',
                { role, cards: { [card.key]: next } },
            );
            setConfig(prev => prev && ({
                ...prev,
                roles: prev.roles.map(r => r.role !== role ? r : { ...r, cards: res.cards }),
            }));
            onToast?.(next ? `${card.label} is now shown.` : `${card.label} is now hidden.`);
        } catch (err: any) {
            // Put it back: a failed save must not leave the screen claiming a
            // setting the shop does not have.
            setConfig(prev => prev && ({
                ...prev,
                roles: prev.roles.map(r => r.role !== role ? r : ({
                    ...r,
                    cards: r.cards.map(c => c.key === card.key ? card : c),
                })),
            }));
            onToast?.(err?.message || 'Could not save that change.');
        } finally {
            setSaving(null);
        }
    };

    if (state === 'loading') return null;
    if (state === 'error' || !config || config.roles.length === 0) return null;

    return (
        <section className="crm-panel" style={{ marginTop: 24 }}>
            <div className="crm-panel__head">
                <div>
                    <h3 className="crm-panel__title">What each role sees</h3>
                    <p className="crm-panel__sub">
                        {config.canEdit
                            ? 'Switch a figure off and nobody in that role can see it, on any device.'
                            : 'Only the shop owner can change these.'}
                    </p>
                </div>
                {!config.canEdit && (
                    <span className="team-rolecard__count" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Icon name="lock" size={16} /> Owner only
                    </span>
                )}
            </div>

            <div className="crm-panel__pad" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                {config.roles.map(role => (
                    <div key={role.role}>
                        <h4 className="team-rolecard__name" style={{ marginBottom: 10 }}>{role.label}</h4>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {role.cards.map(card => (
                                <div
                                    key={card.key}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: 16,
                                        padding: '12px 0',
                                        borderBottom: '1px solid rgba(189, 201, 194, 0.14)',
                                    }}
                                >
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <p className="dash-activity__name">
                                            {card.label}
                                            {card.isDefault && (
                                                <span className="dash-activity__meta" style={{ marginLeft: 8 }}>default</span>
                                            )}
                                        </p>
                                        <p className="dash-activity__meta">{card.description}</p>
                                    </div>
                                    <Switch
                                        on={card.enabled}
                                        label={`${card.label} for ${role.label}`}
                                        disabled={!config.canEdit || saving === `${role.role}:${card.key}`}
                                        onChange={next => toggle(role.role, card, next)}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
};

export default RoleReportCards;
