import React, { useCallback, useEffect, useState } from 'react';
import { QrOrderSettings, QrMember, StorePromotion, StoreSettings } from '../../types';
import {
    createPromotion, getSettings, listMembers, listPromotions,
    notifyPromotion, qrErrorMessage, saveSettings, updatePromotion,
} from '../../services/qrOrdering';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../ui/useConfirm';
import { QrCodeBoard } from '../qr-codes/QrCodeBoard';
import { Icon } from '../crm/CrmBits';
import '../standalone/appkit.css';
import './menu.css';

interface TableCodesProps {
    storeSettings: StoreSettings | null;
    /** Can this user change the venue's setup, or only look and reprint? */
    canManage: boolean;
}

/** One input recipe for every standalone app, from the shared kit. */
const inputCls = 'ak-input';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const birthdayOf = (member: QrMember): string =>
    member.birthMonth && member.birthDay ? `${member.birthDay} ${MONTHS[member.birthMonth - 1]}` : '—';

/**
 * Table codes: the printed QR a customer scans, and everything behind it.
 *
 * One screen for the whole thing, because it is one job — "let my customers
 * order from the table" — and splitting it across four would mean an owner
 * turning it on in one place, printing in another and wondering why nothing
 * happened. In order down the page: the switch, the codes, the offers, the
 * members it brought in.
 *
 * The QR is rendered here from the URL the SERVER returns, never from one built
 * in the client: the link a poster carries has to be the link the server will
 * answer, and there is one definition of it.
 */
export const TableCodes: React.FC<TableCodesProps> = ({ storeSettings, canManage }) => {
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    const [settings, setSettings] = useState<QrOrderSettings | null>(null);
    const [promotions, setPromotions] = useState<StorePromotion[]>([]);
    const [reach, setReach] = useState({ optedInMembers: 0, memberCount: 0 });
    const [members, setMembers] = useState<QrMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<string | null>(null);

    const [offerTitle, setOfferTitle] = useState('');
    const [offerBody, setOfferBody] = useState('');

    const fail = (err: any, fallback: string) => showToast(qrErrorMessage(err, fallback), 'error');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [settingsRes, promoRes, memberRes] = await Promise.all([
                getSettings(),
                listPromotions().catch(() => ({ promotions: [], optedInMembers: 0, memberCount: 0 })),
                listMembers().catch(() => [] as QrMember[]),
            ]);
            setSettings(settingsRes.settings);
            setPromotions(promoRes.promotions);
            setReach({ optedInMembers: promoRes.optedInMembers, memberCount: promoRes.memberCount });
            setMembers(memberRes);
        } catch (err) {
            fail(err, 'Could not load your table codes.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    // --- settings ---------------------------------------------------------

    const patchSettings = async (patch: Partial<QrOrderSettings>) => {
        if (!settings) return;
        const previous = settings;
        setSettings({ ...settings, ...patch });
        setBusy('settings');
        try {
            const res = await saveSettings(patch);
            setSettings(res.settings);
        } catch (err) {
            setSettings(previous);
            fail(err, 'Could not save that.');
        } finally {
            setBusy(null);
        }
    };

    // --- offers -----------------------------------------------------------

    const addOffer = async () => {
        const title = offerTitle.trim();
        if (!title) return;
        setBusy('new-offer');
        try {
            const res = await createPromotion({ title, body: offerBody.trim() || undefined });
            setPromotions(prev => [res.promotion, ...prev]);
            setOfferTitle('');
            setOfferBody('');
        } catch (err) {
            fail(err, 'Could not save that offer.');
        } finally {
            setBusy(null);
        }
    };

    const toggleOffer = async (promo: StorePromotion) => {
        setBusy(promo.id);
        try {
            const res = await updatePromotion(promo.id, { active: !promo.active });
            setPromotions(prev => prev.map(p => (p.id === res.promotion.id ? res.promotion : p)));
        } catch (err) {
            fail(err, 'Could not change that offer.');
        } finally {
            setBusy(null);
        }
    };

    const textOffer = async (promo: StorePromotion) => {
        const ok = await confirm({
            title: `Text ${reach.optedInMembers} member${reach.optedInMembers === 1 ? '' : 's'}?`,
            message: `“${promo.title}” goes out by SMS to the members who agreed to hear about offers. Each message costs you, so it is worth sending once.`,
            confirmLabel: 'Send it',
        });
        if (!ok) return;
        setBusy(promo.id);
        try {
            const res = await notifyPromotion(promo.id);
            setPromotions(prev => prev.map(p => (p.id === res.promotion.id ? res.promotion : p)));
            showToast(res.message || `Texted ${res.sent} member${res.sent === 1 ? '' : 's'}.`, 'success');
        } catch (err) {
            fail(err, 'Could not text that offer out.');
        } finally {
            setBusy(null);
        }
    };

    // --- render -----------------------------------------------------------

    if (loading) {
        return (
            <div className="ak-page menu-app">
                <p className="text-sm text-brand-text-muted">Loading your table codes…</p>
            </div>
        );
    }

    const on = settings?.enabled === true;
    // 'menu' unless the venue has said otherwise: a published menu must not
    // change shape because a field was added.
    const source = settings?.menuSource === 'stock' ? 'stock' : 'menu';

    return (
        <div className="ak-page menu-app">
            <div className="ak-head">
                <div>
                    <h1 className="text-2xl font-extrabold text-brand-text">Table codes</h1>
                    <p className="text-sm text-brand-text-muted mt-1">
                        Print a code for each table. Customers scan it, join as members, and their orders
                        land on your till.
                    </p>
                </div>
                <button type="button" className="ak-btn-ghost" onClick={load}>
                    <Icon name="refresh" size={18} /> Refresh
                </button>
            </div>

            {/* 1. The switch. Nothing else matters until this is on. */}
            <section className="ak-card menu-card">
                <label className="flex items-start gap-3">
                    <input
                        type="checkbox"
                        className="mt-1 w-5 h-5 accent-primary"
                        checked={on}
                        disabled={!canManage || busy === 'settings'}
                        onChange={e => patchSettings({ enabled: e.target.checked })}
                    />
                    <span>
                        <span className="block text-sm font-bold text-brand-text">Take orders from the table</span>
                        <span className="block text-xs text-brand-text-muted mt-0.5">
                            {on
                                ? 'Live. Keep the Table orders screen open on your till during service.'
                                : 'Off. Your codes will show the menu but will not take orders.'}
                        </span>
                    </span>
                </label>

                {/*
                  * What the code actually shows.
                  *
                  * A kitchen keeps a deliberate menu; a bar's menu IS the
                  * fridge, and keeping a second hand-made list in step with two
                  * hundred lines that change by the crate is work nobody does
                  * twice. So this is a choice, not a default — and the wording
                  * says what a customer will see, not what a column is called.
                  */}
                <fieldset className="mt-5 border-0 p-0 m-0">
                    <legend className="block text-xs font-bold text-brand-text mb-2">What customers see</legend>
                    <div className="grid gap-2">
                        {([
                            {
                                value: 'menu' as const,
                                title: 'Only my menu',
                                body: 'The sections you built here. Right for a kitchen.',
                            },
                            {
                                value: 'stock' as const,
                                title: 'Everything in stock',
                                body: 'Your whole shelf, minus anything that has run out. '
                                    + 'Right for a bar. Hide a section in your menu to keep it off.',
                            },
                        ]).map(opt => (
                            <label
                                key={opt.value}
                                className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer ${
                                    source === opt.value ? 'border-primary bg-primary/5' : 'border-brand-border'
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="menu-source"
                                    className="mt-1 w-4 h-4 accent-primary"
                                    checked={source === opt.value}
                                    disabled={!canManage || busy === 'settings'}
                                    onChange={() => patchSettings({ menuSource: opt.value })}
                                />
                                <span>
                                    <span className="block text-sm font-bold text-brand-text">{opt.title}</span>
                                    <span className="block text-xs text-brand-text-muted mt-0.5">{opt.body}</span>
                                </span>
                            </label>
                        ))}
                    </div>
                </fieldset>

                <div className="grid gap-4 mt-5 sm:grid-cols-2">
                    <label className="block">
                        <span className="block text-xs font-bold text-brand-text mb-1">Birthday treat</span>
                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                min={0}
                                max={50}
                                className={inputCls}
                                value={settings?.birthdayDiscountPercent ?? 0}
                                disabled={!canManage}
                                onChange={e => setSettings(s => (s ? { ...s, birthdayDiscountPercent: Number(e.target.value) } : s))}
                                onBlur={e => patchSettings({ birthdayDiscountPercent: Number(e.target.value) })}
                            />
                            <span className="text-sm font-bold text-brand-text-muted">% off</span>
                        </div>
                        <span className="block text-xs text-brand-text-muted mt-1">
                            Comes off their order automatically. Set 0 to give none.
                        </span>
                    </label>

                    <label className="block">
                        <span className="block text-xs font-bold text-brand-text mb-1">Days either side</span>
                        <input
                            type="number"
                            min={0}
                            max={60}
                            className={inputCls}
                            value={settings?.birthdayWindowDays ?? 0}
                            disabled={!canManage}
                            onChange={e => setSettings(s => (s ? { ...s, birthdayWindowDays: Number(e.target.value) } : s))}
                            onBlur={e => patchSettings({ birthdayWindowDays: Number(e.target.value) })}
                        />
                        <span className="block text-xs text-brand-text-muted mt-1">
                            A week either side means nobody misses it because they were working.
                        </span>
                    </label>

                    <label className="block sm:col-span-2">
                        <span className="block text-xs font-bold text-brand-text mb-1">Welcome line (optional)</span>
                        <input
                            className={inputCls}
                            placeholder="Kitchen closes at 22:00 — last orders 21:30"
                            value={settings?.welcomeMessage || ''}
                            disabled={!canManage}
                            onChange={e => setSettings(s => (s ? { ...s, welcomeMessage: e.target.value } : s))}
                            onBlur={e => patchSettings({ welcomeMessage: e.target.value })}
                        />
                    </label>
                </div>
            </section>

            {/* 2. The codes themselves — table codes only. The ones that
                   open the rooms live in the Rooms app: a grid of identical
                   black squares cannot be told apart, and an owner who prints
                   the wrong poster finds out from a customer. */}
            <section className="ak-card menu-card">
                <QrCodeBoard
                    kind="table"
                    venueName={storeSettings?.name || 'Our menu'}
                    logoUrl={storeSettings?.logoUrl}
                    canManage={canManage}
                    onSettings={setSettings}
                />
            </section>

            {/* 3. Offers — what members see on the menu, and what they can be texted. */}
            <section className="ak-card menu-card">
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-brand-text-muted">
                    Offers
                </h2>
                <p className="text-xs text-brand-text-muted mt-1">
                    Shown to every member who scans a code. {reach.optedInMembers} of your {reach.memberCount}{' '}
                    member{reach.memberCount === 1 ? '' : 's'} agreed to be texted.
                </p>

                {canManage && (
                    <div className="grid gap-2 mt-3">
                        <input
                            className={inputCls}
                            placeholder="Two-for-one on draught, Thursdays"
                            value={offerTitle}
                            onChange={e => setOfferTitle(e.target.value)}
                        />
                        <div className="flex gap-2">
                            <input
                                className={inputCls}
                                placeholder="A line of detail (optional)"
                                value={offerBody}
                                onChange={e => setOfferBody(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') addOffer(); }}
                            />
                            <button type="button" className="ak-btn" disabled={!offerTitle.trim() || busy === 'new-offer'} onClick={addOffer}>
                                Add offer
                            </button>
                        </div>
                    </div>
                )}

                {promotions.length === 0 ? (
                    <p className="text-sm text-brand-text-muted mt-3">No offers yet.</p>
                ) : (
                    <ul className="grid gap-2 mt-3">
                        {promotions.map(promo => (
                            <li key={promo.id} className="ak-card menu-card flex items-start justify-between gap-3" style={{ margin: 0 }}>
                                <div className="min-w-0">
                                    <p className={`text-sm font-bold ${promo.active ? 'text-brand-text' : 'text-brand-text-muted line-through'}`}>
                                        {promo.title}
                                    </p>
                                    {promo.body && <p className="text-xs text-brand-text-muted mt-0.5">{promo.body}</p>}
                                    <p className="text-xs text-brand-text-muted mt-1">
                                        {promo.notifiedAt
                                            ? `Texted to ${promo.notifiedCount} member${promo.notifiedCount === 1 ? '' : 's'}`
                                            : 'Not texted out'}
                                    </p>
                                </div>
                                {canManage && (
                                    <div className="flex flex-col gap-1 flex-none">
                                        <button
                                            type="button"
                                            className="ak-btn-ghost"
                                            disabled={busy === promo.id || !promo.active || reach.optedInMembers === 0}
                                            onClick={() => textOffer(promo)}
                                        >
                                            <Icon name="sms" size={16} /> Text members
                                        </button>
                                        <button
                                            type="button"
                                            className="ak-btn-ghost"
                                            disabled={busy === promo.id}
                                            onClick={() => toggleOffer(promo)}
                                        >
                                            {promo.active ? 'Take down' : 'Put back up'}
                                        </button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* 4. Who it brought in. These are CRM customers — this is a window
                   onto them, not a second list. */}
            <section className="ak-card menu-card">
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-brand-text-muted">
                    {members.length} member{members.length === 1 ? '' : 's'}
                </h2>
                {members.length === 0 ? (
                    <p className="text-sm text-brand-text-muted mt-2">
                        Nobody has joined yet. They sign up when they order from a table.
                    </p>
                ) : (
                    <ul className="grid gap-1 mt-2">
                        {members.slice(0, 30).map(member => (
                            <li key={member.id} className="flex items-center justify-between gap-3 py-2 border-b border-brand-border last:border-0">
                                <span className="min-w-0">
                                    <span className="block text-sm font-bold text-brand-text truncate">{member.name}</span>
                                    <span className="block text-xs text-brand-text-muted">
                                        {member.phone || 'no number'} · birthday {birthdayOf(member)}
                                        {member.marketingOptIn ? ' · texts ok' : ''}
                                    </span>
                                </span>
                                <span className="text-xs font-extrabold text-brand-text flex-none">
                                    {member.points} pts · {member.orders} order{member.orders === 1 ? '' : 's'}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                <p className="text-xs text-brand-text-muted mt-3">
                    Members are ordinary customers in your CRM, so their history, points and messages all
                    live in one place.
                </p>
            </section>

        </div>
    );
};

export default TableCodes;
