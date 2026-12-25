import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { errorText } from '../../services/apiErrorMessages';
import { formatDate } from '../../utils/date';
import { Icon, CrmMain } from './CrmBits';
import { isHospitality, isLodgeEnabled } from '../../utils/hospitality';
import type { StoreSettings } from '../../types';

/**
 * Scan & rewards — what a customer reads when they scan a code, and what they
 * are given for joining.
 *
 * It lives in the CRM and not in a settings tab because both halves are a
 * relationship with a customer rather than a configuration of a till: the
 * greeting is the shop's own voice, and the welcome offer is money it has
 * decided to spend on a first visit. The people who write one write the other.
 *
 * Everything here is stored on the ONE `qr_order_settings` row that the Table
 * codes screen also edits, so a shop that changes its greeting in either place
 * sees it in both. The endpoint is `/qr-ordering/settings`.
 */

interface ScanSettings {
    enabled: boolean;
    welcomeMessage: string | null;
    roomsWelcomeMessage: string | null;
    showPoints: boolean;
    birthdayDiscountPercent: number;
    birthdayWindowDays: number;
    joinOfferEnabled: boolean;
    joinOfferPercent: number;
    joinOfferMessage: string | null;
    joinOfferValidDays: number;
}

interface Reward {
    id: string;
    code: string;
    kind: 'join' | 'promotion' | 'birthday' | 'manual';
    label: string;
    discountPercent: number;
    status: 'issued' | 'redeemed' | 'expired' | 'void';
    issuedAt?: string | null;
    expiresAt?: string | null;
    redeemedAt?: string | null;
    customerName?: string | null;
    customerPhone?: string | null;
}

const BLANK: ScanSettings = {
    enabled: false,
    welcomeMessage: null,
    roomsWelcomeMessage: null,
    showPoints: true,
    birthdayDiscountPercent: 10,
    birthdayWindowDays: 7,
    joinOfferEnabled: false,
    joinOfferPercent: 10,
    joinOfferMessage: null,
    joinOfferValidDays: 90,
};

/**
 * What the message says when the shop has not written one.
 *
 * Here rather than in the database, so improving the wording never needs a
 * migration, and a shop that has written its own is never overwritten.
 */
const SUGGESTED_JOIN = 'Thanks for joining us — here is 10% off your next visit.';
const SUGGESTED_MENU = 'Welcome! Tap anything to add it, and we will bring it over.';
const SUGGESTED_ROOMS = 'Rooms are ready from 14:00. Pick your nights and we will hold it for you.';

const STATUS_TONE: Record<Reward['status'], string> = {
    issued: 'crm-pill-status--ok',
    redeemed: 'crm-pill-status--due',
    expired: 'crm-pill-status--due',
    void: 'crm-pill-status--due',
};

const STATUS_WORD: Record<Reward['status'], string> = {
    issued: 'Waiting to be used',
    redeemed: 'Used',
    expired: 'Expired',
    void: 'Withdrawn',
};

const CrmScanRewards: React.FC<{ embedded?: boolean; storeSettings?: StoreSettings | null }> = ({ embedded = false, storeSettings }) => {
    // Codes are printed from the Menu and Rooms apps, and both are optional.
    const menuOn = isHospitality(storeSettings);
    const roomsOn = isLodgeEnabled(storeSettings);
    const { showToast } = useToast();
    const [settings, setSettings] = useState<ScanSettings>(BLANK);
    const [saved, setSaved] = useState<ScanSettings>(BLANK);
    const [rewards, setRewards] = useState<Reward[]>([]);
    const [totals, setTotals] = useState<{ live: number; redeemed: number; total: number }>({ live: 0, redeemed: 0, total: 0 });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [s, r] = await Promise.all([
                api.get<{ settings: ScanSettings }>('/qr-ordering/settings'),
                api.get<{ rewards: Reward[]; totals: typeof totals }>('/qr-ordering/rewards?limit=50').catch(() => null),
            ]);
            const next = { ...BLANK, ...(s?.settings || {}) };
            setSettings(next);
            setSaved(next);
            if (r) { setRewards(r.rewards || []); setTotals(r.totals || { live: 0, redeemed: 0, total: 0 }); }
        } catch (e) {
            showToast(errorText(e, 'Could not load your scan settings.'), 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => { load(); }, [load]);

    const dirty = useMemo(() => JSON.stringify(settings) !== JSON.stringify(saved), [settings, saved]);
    const set = <K extends keyof ScanSettings>(key: K, value: ScanSettings[K]) =>
        setSettings(prev => ({ ...prev, [key]: value }));

    const save = async () => {
        setSaving(true);
        try {
            const res = await api.put<{ settings: ScanSettings }>('/qr-ordering/settings', settings);
            const next = { ...BLANK, ...(res?.settings || settings) };
            setSettings(next);
            setSaved(next);
            showToast('Saved. Anyone who scans from now on sees it.', 'success');
        } catch (e) {
            showToast(errorText(e, 'Could not save that.'), 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="crm-main crm-section-fade"><p className="crm-scan-card__sub">Loading…</p></div>;
    }

    if (!menuOn && !roomsOn && !settings.enabled && rewards.length === 0) return null;

    return (
        <CrmMain embedded={embedded} label="Scan and welcome offer">
            <div className={`crm-pagehead${embedded ? ' crm-pagehead--section' : ''}`}>
                <div>
                    {!embedded && <p className="crm-pagehead__eyebrow">Customers</p>}
                    {embedded
                        ? <h2 className="crm-pagehead__title">Welcome offer &amp; scans</h2>
                        : <h1 className="crm-pagehead__title">Scan &amp; rewards</h1>}
                    <p className="crm-pagehead__sub">
                        What a customer reads when they scan one of your codes, and what they get for joining.
                    </p>
                </div>
                {dirty && (
                    <div className="crm-pagehead__actions">
                        <button type="button" className="crm-btn crm-btn--ghost" onClick={() => setSettings(saved)} disabled={saving}>
                            Undo
                        </button>
                        <button type="button" className="crm-btn crm-btn--primary" onClick={save} disabled={saving}>
                            {saving ? 'Saving…' : 'Save changes'}
                        </button>
                    </div>
                )}
            </div>

            {menuOn && !settings.enabled && (
                <div className="crm-card crm-card--pad crm-scan-note">
                    <Icon name="info" size={18} />
                    <p>
                        Scanning is switched off, so nobody can reach these screens yet.
                        Turn it on under <strong>Menu → Table codes</strong>, where your codes are printed.
                    </p>
                </div>
            )}

            {/* ---- the welcome reward ---- */}
            <section className="crm-card crm-card--pad crm-scan-card">
                <div className="crm-scan-card__head">
                    <div>
                        <h2 className="crm-scan-card__title">Welcome offer</h2>
                        <p className="crm-scan-card__sub">
                            What a first-time customer is given for handing over their name and number.
                            They get a code to bring back; you honour it at the till.
                        </p>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={settings.joinOfferEnabled}
                        aria-label="Welcome offer"
                        onClick={() => set('joinOfferEnabled', !settings.joinOfferEnabled)}
                        className={`crm-switch${settings.joinOfferEnabled ? ' is-on' : ''}`}
                    >
                        <span className="crm-switch__knob" />
                    </button>
                </div>

                {settings.joinOfferEnabled && (
                    <div className="crm-scan-grid">
                        <label className="crm-input-group">
                            <span className="crm-input-group__label">How much off</span>
                            <div className="crm-input-affix">
                                <input
                                    className="crm-input"
                                    type="number"
                                    min={1}
                                    max={50}
                                    value={settings.joinOfferPercent}
                                    onChange={e => set('joinOfferPercent', Math.min(Math.max(Number(e.target.value) || 0, 0), 50))}
                                />
                                <span className="crm-input-affix__prefix crm-affix--right">%</span>
                            </div>
                            <p className="crm-input-group__hint">Off their next visit. Up to 50%.</p>
                        </label>

                        <label className="crm-input-group">
                            <span className="crm-input-group__label">Good for</span>
                            <div className="crm-input-affix">
                                <input
                                    className="crm-input"
                                    type="number"
                                    min={1}
                                    max={730}
                                    value={settings.joinOfferValidDays}
                                    onChange={e => set('joinOfferValidDays', Math.min(Math.max(Number(e.target.value) || 1, 1), 730))}
                                />
                                <span className="crm-input-affix__prefix crm-affix--right">days</span>
                            </div>
                            <p className="crm-input-group__hint">After that the code stops working.</p>
                        </label>

                        <label className="crm-input-group crm-scan-grid__wide">
                            <span className="crm-input-group__label">What it says on their phone</span>
                            <textarea
                                className="crm-input crm-scan-area"
                                rows={2}
                                maxLength={240}
                                value={settings.joinOfferMessage ?? ''}
                                placeholder={SUGGESTED_JOIN}
                                onChange={e => set('joinOfferMessage', e.target.value)}
                            />
                            <p className="crm-input-group__hint">
                                Your words. Leave it empty and we say: “{SUGGESTED_JOIN}”
                            </p>
                        </label>
                    </div>
                )}
            </section>

            {/* ---- the greetings ---- */}
            <section className="crm-card crm-card--pad crm-scan-card">
                <div className="crm-scan-card__head">
                    <div>
                        <h2 className="crm-scan-card__title">What a scan says</h2>
                        <p className="crm-scan-card__sub">
                            The line at the top of the page a scan opens.
                        </p>
                    </div>
                </div>

                <label className="crm-input-group">
                    <span className="crm-input-group__label">{menuOn ? 'Scanning a table code' : 'Scanning a code'}</span>
                    <textarea
                        className="crm-input crm-scan-area"
                        rows={2}
                        maxLength={240}
                        value={settings.welcomeMessage ?? ''}
                        placeholder={SUGGESTED_MENU}
                        onChange={e => set('welcomeMessage', e.target.value)}
                    />
                    <p className="crm-input-group__hint">Opening hours, the night's special, where the toilets are.</p>
                </label>

                {roomsOn && (
                    <label className="crm-input-group">
                        <span className="crm-input-group__label">Scanning a rooms code</span>
                        <textarea
                            className="crm-input crm-scan-area"
                            rows={2}
                            maxLength={240}
                            value={settings.roomsWelcomeMessage ?? ''}
                            placeholder={SUGGESTED_ROOMS}
                            onChange={e => set('roomsWelcomeMessage', e.target.value)}
                        />
                        <p className="crm-input-group__hint">
                            Check-in time, what breakfast costs. Left empty, a guest reads the line above instead.
                        </p>
                    </label>
                )}
            </section>

            {/* ---- what has gone out ---- */}
            <section className="crm-card crm-card--pad crm-scan-card">
                <div className="crm-scan-card__head">
                    <div>
                        <h2 className="crm-scan-card__title">Codes given out</h2>
                        <p className="crm-scan-card__sub">
                            {totals.live} waiting to be used · {totals.redeemed} used · {totals.total} in all
                        </p>
                    </div>
                    <button type="button" className="crm-btn crm-btn--ghost" onClick={load}>Refresh</button>
                </div>

                {rewards.length === 0 ? (
                    <p className="crm-scan-card__sub">
                        Nothing yet. Codes appear here the moment somebody scans and joins.
                    </p>
                ) : (
                    <div className="crm-tablewrap">
                        <table className="crm-table">
                            <thead>
                                <tr>
                                    <th>Code</th>
                                    <th>Customer</th>
                                    <th>Worth</th>
                                    <th>Given</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rewards.map(r => (
                                    <tr key={r.id}>
                                        <td><code className="crm-scan-code">{r.code}</code></td>
                                        <td>
                                            <div className="crm-table__primary">{r.customerName || 'Someone'}</div>
                                            {r.customerPhone && <div className="crm-table__muted">{r.customerPhone}</div>}
                                        </td>
                                        <td>{r.discountPercent}% off</td>
                                        <td>{formatDate(r.issuedAt, '—')}</td>
                                        <td>
                                            <span className={`crm-pill-status ${STATUS_TONE[r.status]}`}>{STATUS_WORD[r.status]}</span>
                                            {r.status === 'issued' && r.expiresAt && (
                                                <div className="crm-table__muted">until {formatDate(r.expiresAt, '—')}</div>
                                            )}
                                            {r.status === 'redeemed' && r.redeemedAt && (
                                                <div className="crm-table__muted">{formatDate(r.redeemedAt, '—')}</div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </CrmMain>
    );
};

export default CrmScanRewards;
