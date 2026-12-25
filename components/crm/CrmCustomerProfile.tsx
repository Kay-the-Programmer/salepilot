import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sale, StoreSettings } from '../../types';
import { Icon, TierBadge } from './CrmBits';
import { StatCard, StatGrid } from '../ui/StatCard';
import { BackLink, ContactHead, ContactLine, ContactSection } from '../contacts/ContactBits';
import { CustomerMetrics, LoyaltyConfig, formatMoney, formatDate, formatMonthYear, timeAgo, parseApiDate } from './crmModel';
import { crmService, OutreachEntry } from '../../services/crmService';
import loyaltyService, { RedemptionRow } from './loyaltyService';
import { isPastDue, owedOnSale } from '../accounting/settlement';
import ReceiveCustomerPaymentModal, { openInvoicesOf } from '../accounting/ReceiveCustomerPaymentModal';
import { waChatLink } from '../../utils/whatsapp';
import { useToast } from '../../contexts/ToastContext';
import { ReminderLine } from './CrmDebtReminders';
import { ProfileFollowUps, ProfileRecords, ProfileRewards, TagEditor, useCustomerProfile } from './CrmProfileHistory';

interface CrmCustomerProfileProps {
    metrics: CustomerMetrics;
    sales: Sale[];
    storeSettings?: StoreSettings | null;
    config: LoyaltyConfig;
    canManage?: boolean;
    /** Tags already used in this shop, offered while typing a new one. */
    knownTags?: string[];
    /** True when SMS or WhatsApp is unlocked — enables the "Send Message" action. */
    messagingEntitled?: boolean;
    onBack: () => void;
    onEdit: () => void;
    onMessage: () => void;
    onUpgrade: () => void;
    onRedeem: () => void;
    onDelete?: () => void;
    /** Reload customers and sales after a payment is received here. */
    onRefreshData?: () => void | Promise<void>;
}

const statusPill = (s: Sale) => {
    if (s.paymentStatus === 'paid') return <span className="crm-pill-status crm-pill-status--ok">COMPLETED</span>;
    if (s.paymentStatus === 'partially_paid') return <span className="crm-pill-status crm-pill-status--due">PARTIAL</span>;
    return <span className="crm-pill-status crm-pill-status--due">UNPAID</span>;
};

export const CrmCustomerProfile: React.FC<CrmCustomerProfileProps> = ({ metrics, sales: loadedSales, storeSettings, config, canManage, knownTags = [], messagingEntitled = false, onBack, onEdit, onMessage, onUpgrade, onRedeem, onDelete, onRefreshData }) => {
    const c = metrics.customer;
    const [receiveOpen, setReceiveOpen] = useState(false);
    const { profile, failed, reload } = useCustomerProfile(c.id, loadedSales);
    const [sheetHost, setSheetHost] = useState<HTMLElement | null>(null);

    const { showToast } = useToast();
    const [paused, setPaused] = useState(!!c.debtRemindersPaused);
    const [pausing, setPausing] = useState(false);
    useEffect(() => { setPaused(!!c.debtRemindersPaused); }, [c.id, c.debtRemindersPaused]);
    const togglePaused = async () => {
        if (pausing) return;
        setPausing(true);
        try {
            const next = !!(await crmService.updateCustomer(c.id, { debtRemindersPaused: !paused })).debtRemindersPaused;
            setPaused(next);
            showToast(next ? `${c.name} will not get automatic debt reminders.` : `${c.name} can get automatic debt reminders again.`, 'success');
            void onRefreshData?.();
        } catch (e: any) { showToast(e?.message || 'Could not change that.', 'error'); } finally { setPausing(false); }
    };

    // Their own sales, asked for by name: the app's list holds only the shop's
    // newest 1,000, so an old unpaid invoice dropped out of what they owe.
    const [fetched, setFetched] = useState<{ id: string; rows: Sale[] } | null>(null);
    useEffect(() => {
        let active = true;
        crmService.getCustomerSales(c.id)
            .then(rows => { if (active && Array.isArray(rows)) setFetched({ id: c.id, rows }); })
            .catch(() => { /* the loaded list stands in */ });
        return () => { active = false; };
    }, [c.id, loadedSales]);
    const sales = fetched?.id === c.id ? fetched.rows : loadedSales;

    // What they owe, from their unpaid invoices (oldest first).
    const unpaid = useMemo(() => openInvoicesOf(sales, c.id), [sales, c.id]);
    const owed = Math.round(unpaid.reduce((a, s) => a + owedOnSale(s), 0) * 100) / 100;
    const overdue = unpaid.filter(s => isPastDue(s.dueDate)).length;

    /** A polite statement for WhatsApp, sent from the shop's own phone. */
    const reminderLink = useMemo(() => {
        if (owed <= 0) return null;
        const money = (n: number) => storeSettings ? formatMoney(n, storeSettings) : n.toFixed(2);
        const lines = unpaid.map(s => {
            const due = owedOnSale(s);
            return '• ' + new Date(s.timestamp).toLocaleDateString() + ' — ' + money(due) + (s.dueDate ? ' (due ' + new Date(s.dueDate).toLocaleDateString() + ')' : '');
        });
        const text = [
            'Hello ' + c.name + ',',
            '',
            'A friendly reminder from ' + (storeSettings?.name || 'us') + ' that ' + money(owed) + ' is outstanding on your account:',
            ...lines,
            '',
            'You can pay at the shop or by mobile money. Thank you!',
        ].join(String.fromCharCode(10));
        return waChatLink(c.phone, text);
    }, [owed, unpaid, c.name, c.phone, storeSettings]);

    const ownSales = useMemo(
        () => sales.filter(s => s.customerId === c.id).sort((a, b) => (parseApiDate(b.timestamp)?.getTime() ?? 0) - (parseApiDate(a.timestamp)?.getTime() ?? 0)),
        [sales, c.id],
    );

    // Favourite product (by quantity across all their purchases).
    const favourite = useMemo(() => {
        const tally = new Map<string, number>();
        let total = 0;
        for (const s of ownSales) {
            for (const it of s.cart || []) {
                tally.set(it.name, (tally.get(it.name) || 0) + (it.quantity || 0));
                total += it.quantity || 0;
            }
        }
        let best: { name: string; qty: number } | null = null;
        for (const [name, qty] of tally) if (!best || qty > best.qty) best = { name, qty };
        return best ? { name: best.name, pct: total ? Math.round((best.qty / total) * 100) : 0 } : null;
    }, [ownSales]);

    // Outreach (email / SMS / WhatsApp) and redemptions for this customer. The
    // backend has had this history all along; the profile never showed it.
    const [outreach, setOutreach] = useState<OutreachEntry[]>([]);
    const [redemptions, setRedemptions] = useState<RedemptionRow[]>([]);
    const [historyLoading, setHistoryLoading] = useState(true);

    useEffect(() => {
        let active = true;
        setHistoryLoading(true);
        Promise.all([
            crmService.getOutreach(c.id).catch(() => [] as OutreachEntry[]),
            loyaltyService.getLedger(c.id).catch(() => [] as RedemptionRow[]),
        ]).then(([o, r]) => {
            if (!active) return;
            setOutreach(Array.isArray(o) ? o : []);
            setRedemptions(Array.isArray(r) ? r : []);
        }).finally(() => { if (active) setHistoryLoading(false); });
        return () => { active = false; };
    }, [c.id]);

    return (
        <>
        <main className="crm-main crm-section-fade">
            <BackLink to="Customers" onClick={onBack} />

            <ContactHead
                name={c.name}
                meta={[c.phone, c.email].filter(Boolean).join(' · ') || 'No contact details yet'}
                badges={<>
                    <TierBadge status={metrics.statusBadge} label={metrics.statusLabel} />
                    <span className="crm-badge crm-badge--new">{metrics.lastPurchase ? `Last visit ${timeAgo(metrics.lastPurchase)}` : 'No purchases yet'}</span>
                    <span className="crm-badge crm-badge--new">{c.marketingOptIn ? 'Agreed to offers' : 'No offers'}</span>
                    <span className="crm-badge crm-badge--new">Since {formatMonthYear(c.createdAt)}</span>
                </>}
                phone={c.phone}
                actions={[
                    messagingEntitled
                        ? { icon: 'send', label: 'Message', onClick: onMessage }
                        : { icon: 'lock', label: 'Message', onClick: onUpgrade },
                    { icon: 'edit', label: 'Edit', onClick: onEdit },
                ]}
            />

            <div className="ct-stack">
                <TagEditor customer={c} known={knownTags} onChanged={() => { void onRefreshData?.(); }} />
                            {owed > 0 && (
                                <div
                                    className="crm-panel"
                                    style={{ padding: '14px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderLeft: `4px solid ${overdue ? 'var(--c-error)' : 'var(--c-secondary-container)'}` }}
                                >
                                    <div style={{ flex: '1 1 160px' }}>
                                        <p style={{ margin: 0, fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--c-on-surface-variant)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Owes</p>
                                        <p style={{ margin: '2px 0 0', fontSize: 'var(--fs-xl)', fontWeight: 800, color: overdue ? 'var(--c-error)' : 'var(--c-on-bg)' }}>
                                            {storeSettings ? formatMoney(owed, storeSettings) : owed.toFixed(2)}
                                        </p>
                                        <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--c-on-surface-variant)' }}>
                                            {unpaid.length} unpaid invoice{unpaid.length === 1 ? '' : 's'}{overdue ? ` · ${overdue} overdue` : ''}
                                        </p>
                                    </div>
                                    <button className="crm-btn crm-btn--filled" type="button" onClick={() => setReceiveOpen(true)}>
                                        <Icon name="payments" size={20} /> Receive payment
                                    </button>
                                    {reminderLink ? (
                                        <a className="crm-btn crm-btn--outline" href={reminderLink} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
                                            <Icon name="chat" size={20} /> Send reminder
                                        </a>
                                    ) : (
                                        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--c-on-surface-variant)' }}>Add a phone number to send a WhatsApp reminder.</span>
                                    )}
                                    {canManage && (
                                        <button type="button" className="crm-btn crm-btn--ghost" disabled={pausing} onClick={togglePaused}>
                                            <Icon name={paused ? 'play_arrow' : 'pause'} size={20} /> {paused ? 'Resume automatic reminders' : 'Pause automatic reminders'}
                                        </button>
                                    )}
                                </div>
                            )}

                <StatGrid cols={4} label="Customer figures">
                    <StatCard icon="payments" label="Total spent" value={formatMoney(metrics.totalSpend, storeSettings)} note={`${metrics.orderCount} order${metrics.orderCount === 1 ? '' : 's'}`} />
                    <StatCard icon="receipt_long" label="Average order" value={formatMoney(metrics.avgOrder, storeSettings)} />
                    <StatCard icon="calendar_month" label="Visits a month" value={metrics.monthlyFrequency.toFixed(1)} />
                    <StatCard icon="favorite" label="Buys most" value={favourite?.name ?? '—'} note={favourite ? `${favourite.pct}% of items` : undefined} />
                </StatGrid>

                <div className="ct-cols">
                <div className="ct-stack">
                {/* Points & Rewards */}
                <div>
                    <div className="crm-loycard">
                        <div className="crm-loycard__glow" />
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                <h3 className="crm-loycard__title">Points &amp; Rewards</h3>
                                <span className="crm-badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
                                    <Icon name={metrics.tier.icon} size={14} fill={1} /> {metrics.tier.name}
                                </span>
                            </div>
                            <p className="crm-loycard__tier">
                                {config.enabled ? 'Earned automatically as they spend' : 'Loyalty program is paused'}
                            </p>
                        </div>

                        {config.enabled ? (
                            <div>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                                    <span style={{ fontSize: 'var(--fs-4xl)', fontWeight: 700, lineHeight: 1 }}>{metrics.pointsBalance.toLocaleString()}</span>
                                    <span style={{ fontSize: 'var(--fs-sm)', opacity: 0.85 }}>points</span>
                                </div>
                                <p style={{ fontSize: 'var(--fs-sm)', opacity: 0.9, margin: '0 0 14px' }}>
                                    {metrics.redeemableValue > 0
                                        ? <><b>{formatMoney(metrics.redeemableValue, storeSettings)}</b> ready to redeem</>
                                        : metrics.pointsExpired ? 'Points expired due to inactivity' : 'Not enough to redeem yet'}
                                </p>
                                {metrics.nextTier && (
                                    <div style={{ marginBottom: 14 }}>
                                        <div className="crm-loycard__track">
                                            <div className="crm-loycard__fill" style={{ width: `${Math.round(metrics.tierProgress * 100)}%` }} />
                                        </div>
                                        <div style={{ fontSize: 'var(--fs-xs)', opacity: 0.85, marginTop: 6 }}>
                                            {formatMoney(metrics.spendToNextTier, storeSettings)} more spend to reach {metrics.nextTier.name}
                                        </div>
                                    </div>
                                )}
                                <button
                                    className="crm-loycard__btn"
                                    type="button"
                                    onClick={onRedeem}
                                    disabled={!metrics.canRedeem}
                                    style={{ opacity: metrics.canRedeem ? 1 : 0.5, cursor: metrics.canRedeem ? 'pointer' : 'not-allowed' }}
                                >
                                    {metrics.canRedeem ? `Redeem ${formatMoney(metrics.redeemableValue, storeSettings)}` : 'Redeem points'}
                                </button>
                            </div>
                        ) : (
                            <div style={{ fontSize: 'var(--fs-sm)', opacity: 0.9 }}>Enable the program in Rewards Settings to start earning points.</div>
                        )}
                    </div>
                </div>

                {profile && <ProfileRewards rewards={profile.rewards} />}

                {redemptions.length > 0 && (
                    <ContactSection title="Points redeemed" aside={`${redemptions.length}`}>
                        {redemptions.slice(0, 10).map(r => (
                            <ContactLine key={r.id} name={`${r.points.toLocaleString()} points`} meta={formatDate(r.ts)} amount={formatMoney(r.value, storeSettings)} />
                        ))}
                    </ContactSection>
                )}

                <ProfileFollowUps customer={c} profile={profile} failed={failed} reload={reload}
                    sheetHost={node => sheetHost && createPortal(node, sheetHost)} />

                {profile && profile.reminders.length > 0 && (
                    <ContactSection title="Debt reminders" aside={`${profile.reminders.length}`}>
                        {profile.reminders.map(r => <ReminderLine key={r.id} reminder={r} storeSettings={storeSettings} />)}
                    </ContactSection>
                )}
                </div>

                <div className="ct-stack">
                <ContactSection
                    title="Purchases"
                    aside={ownSales.length > 10 ? `Latest 10 of ${ownSales.length}` : undefined}
                    empty={ownSales.length === 0 && 'No purchases recorded for this customer yet.'}
                >
                    {ownSales.slice(0, 10).map(s => {
                        const first = s.cart?.[0];
                        const extra = (s.cart?.length || 0) - 1;
                        const qty = s.cart?.reduce((n, it) => n + (it.quantity || 0), 0) ?? 0;
                        return (
                            <ContactLine
                                key={s.transactionId}
                                name={first ? `${first.name}${first.quantity > 1 ? ` (x${first.quantity})` : ''}` : `${qty} items`}
                                meta={[formatDate(s.timestamp), extra > 0 && `${extra} more item${extra === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                                amount={formatMoney(s.total, storeSettings)}
                                side={statusPill(s)}
                            />
                        );
                    })}
                </ContactSection>

                {profile && <ProfileRecords profile={profile} storeSettings={storeSettings} />}

                {/* Messages sent to (and WhatsApp replies from) this customer */}
                <ContactSection
                    title="Messages"
                    aside={outreach.length > 15 ? `Latest 15 of ${outreach.length}` : undefined}
                    empty={historyLoading ? 'Loading messages…' : outreach.length === 0 && 'No messages yet. Tap Message to reach this customer.'}
                >
                    {outreach.slice(0, 15).map(m => (
                        <ContactLine
                            key={`${m.channel}-${m.id}`}
                            pic={<Icon name={m.channel === 'email' ? 'mail' : m.channel === 'sms' ? 'sms' : 'chat'} size={20} fill={1} />}
                            name={m.subject || (m.channel === 'whatsapp' && m.direction === 'inbound' ? 'Customer reply' : m.channel.toUpperCase())}
                            meta={`${(m.body || '').slice(0, 160)}${(m.body || '').length > 160 ? '…' : ''}`}
                            wrap
                            side={<>
                                <span className="ct-row__note">{timeAgo(m.createdAt)}</span>
                                {m.status && <span className="ct-row__note">{m.status}</span>}
                            </>}
                        />
                    ))}
                </ContactSection>
                </div>
                </div>

                {canManage && onDelete && (
                    <button type="button" className="crm-btn crm-btn--ghost" style={{ color: 'var(--c-error)', alignSelf: 'center', minHeight: 44 }} onClick={onDelete}>
                        <Icon name="delete" size={20} /> Delete customer
                    </button>
                )}
            </div>
        </main>
            <div ref={setSheetHost} />
            {/* Outside <main>, whose entrance animation would trap a full-screen dialog. */}
            {storeSettings && (
                <ReceiveCustomerPaymentModal
                    isOpen={receiveOpen}
                    onClose={() => setReceiveOpen(false)}
                    customers={[c]}
                    sales={sales}
                    storeSettings={storeSettings}
                    customerId={c.id}
                    onPaid={() => { void onRefreshData?.(); }}
                />
            )}
        </>
    );
};

export default CrmCustomerProfile;
