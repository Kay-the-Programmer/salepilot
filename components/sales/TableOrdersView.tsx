import React, { useState } from 'react';
import { CustomerOrder, StoreSettings } from '../../types';
import { Modal } from '../ui/Modal';
import { formatCurrency } from '../../utils/currency';
import PosIcon from './PosIcon';

interface TableOrdersViewProps {
    orders: CustomerOrder[];
    loading: boolean;
    error: string | null;
    storeSettings: StoreSettings;
    /** Is table ordering switched on for this shop? Drives the empty state's wording. */
    enabled: boolean;
    /**
     * True when accepting puts the order on the table's bill (a venue running
     * bills). False means it goes straight into the cart to ring up now.
     */
    ontoBill: boolean;
    /**
     * The order an action is already running on. Its buttons go quiet, so a
     * waiter who taps Accept twice sends one accept and not two — the second
     * used to come back "another till has already taken this order".
     */
    busyId?: string | null;
    onRefresh: () => void;
    onAccept: (order: CustomerOrder) => void;
    onReject: (order: CustomerOrder, reason: string) => void;
    /** Hand an accepted order back to the queue. Only offered when it is not on a bill. */
    onRelease: (order: CustomerOrder) => void;
    onStartSelling: () => void;
}

/** "17 min" rather than a timestamp — on a floor, how long they have waited is the whole story. */
const ageOf = (iso?: string | null): string => {
    if (!iso) return '';
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min`;
    const hours = Math.floor(mins / 60);
    const rest = mins % 60;
    return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

/** Reasons a venue actually gives, so turning an order down is one tap and not a sentence. */
const QUICK_REASONS = ['Out of stock', 'Kitchen closed', 'Too busy right now', 'Duplicate order'];

/**
 * Orders customers sent from their tables, waiting for the till.
 *
 * The screen a waiter glances at between tables, so it answers three questions
 * and nothing else: which table, what they asked for, and how long ago. The
 * oldest sits at the top, because the person who has waited longest is the one
 * about to get up and leave.
 *
 * Accepting is one tap. What that tap DOES differs by till — onto the table's
 * bill where a venue runs bills, into the cart where it does not — but the
 * wording stays "Accept" either way, because the question the waiter is
 * answering is the same one.
 */
export const TableOrdersView: React.FC<TableOrdersViewProps> = ({
    orders, loading, error, storeSettings, enabled, ontoBill, busyId,
    onRefresh, onAccept, onReject, onRelease, onStartSelling,
}) => {
    const [rejecting, setRejecting] = useState<CustomerOrder | null>(null);
    const [reason, setReason] = useState('');

    const money = (n: number) => formatCurrency(n, storeSettings);
    const waiting = orders.filter(o => o.status === 'pending');
    const taken = orders.filter(o => o.status === 'accepted');

    return (
        <div className="tabs-view">
            <div className="tabs-view__head">
                <div>
                    <h2 className="tabs-view__title">
                        {waiting.length} order{waiting.length === 1 ? '' : 's'} waiting
                    </h2>
                    <p className="tabs-view__sub">
                        {taken.length > 0
                            ? `${taken.length} already taken · from your table codes`
                            : 'Sent by customers from their table codes'}
                    </p>
                </div>
                <button type="button" className="tabs-view__refresh" onClick={onRefresh} disabled={loading}>
                    <PosIcon name="refresh" size={18} /> {loading ? 'Loading…' : 'Refresh'}
                </button>
            </div>

            {error && (
                <div className="tabs-view__error" role="alert">
                    <PosIcon name="cloud_off" size={20} />
                    <div>
                        <p style={{ fontWeight: 700 }}>{error}</p>
                        <p>
                            Table orders are shared between your tills, so they need a connection. You can
                            still ring up and take payment right now.
                        </p>
                    </div>
                </div>
            )}

            {!error && orders.length === 0 && !loading && (
                <div className="tabs-view__empty">
                    <PosIcon name="qr_code_2" size={40} />
                    <p style={{ fontWeight: 700 }}>No table orders</p>
                    <p style={{ marginTop: 4, maxWidth: 380 }}>
                        {enabled
                            ? 'When a customer scans a table code and sends an order, it lands here. Keep this screen open during service.'
                            : 'Table ordering is switched off. Turn it on and print your table codes from the Menu app, under Table codes.'}
                    </p>
                    <button
                        type="button"
                        className="v2-btn v2-btn--primary"
                        style={{ marginTop: 16, minHeight: 48 }}
                        onClick={onStartSelling}
                    >
                        <PosIcon name="point_of_sale" size={20} /> Back to the till
                    </button>
                </div>
            )}

            <ul className="tabs-view__list">
                {[...waiting, ...taken].map(order => {
                    const held = order.status === 'accepted';
                    const busy = busyId === order.id;
                    // One action at a time across the whole queue: the till is
                    // doing one thing, and two at once is how an order ends up
                    // taken and declined in the same breath.
                    const blocked = !!busyId;
                    return (
                        <li key={order.id} className={`ordercard${held ? ' ordercard--held' : ''}`}>
                            <div className="ordercard__head">
                                <span className="tabcard__label">{order.tableLabel}</span>
                                <span className="tabcard__total">{money(order.menuTotal)}</span>
                            </div>

                            <p className="ordercard__who">
                                {order.customerName || 'A member'}
                                {order.customerPhone ? ` · ${order.customerPhone}` : ''}
                                {' · '}{ageOf(order.placedAt)}
                            </p>

                            <ul className="ordercard__lines">
                                {order.items.map(line => (
                                    <li key={line.id}>
                                        <b>{line.quantity} ×</b> {line.name}
                                        {line.note ? <em> — {line.note}</em> : null}
                                    </li>
                                ))}
                            </ul>

                            {order.note && <p className="ordercard__note">“{order.note}”</p>}

                            {/* The reward the customer was already shown on their
                                phone. It is on the bill too, so whoever takes the
                                money does not have to be told about it. */}
                            {order.offerLabel && (
                                <p className="ordercard__offer">
                                    <PosIcon name="cake" size={16} /> {order.offerLabel}
                                </p>
                            )}

                            {held ? (
                                <div className="ordercard__actions">
                                    <span className="ordercard__held">
                                        {order.tabId ? `On ${order.tableLabel}’s bill` : 'Taken — ring it up'}
                                    </span>
                                    {!order.tabId && (
                                        <button
                                            type="button"
                                            className="v2-btn"
                                            style={{ minHeight: 44 }}
                                            disabled={blocked}
                                            onClick={() => onRelease(order)}
                                        >
                                            {busy ? 'Handing back…' : 'Hand back'}
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="ordercard__actions">
                                    <button
                                        type="button"
                                        className="v2-btn v2-btn--primary ordercard__accept"
                                        disabled={blocked}
                                        onClick={() => onAccept(order)}
                                    >
                                        <PosIcon name={busy ? 'hourglass_top' : 'check'} size={20} />
                                        {busy
                                            ? 'Taking it…'
                                            : ontoBill ? `Accept onto ${order.tableLabel}` : 'Accept and ring up'}
                                    </button>
                                    <button
                                        type="button"
                                        className="v2-btn"
                                        style={{ minHeight: 48 }}
                                        disabled={blocked}
                                        onClick={() => { setRejecting(order); setReason(''); }}
                                    >
                                        Decline
                                    </button>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>

            {/* A reason is required because the customer sees it. "No" with no
                explanation is what makes a table get up and leave. */}
            <Modal
                open={!!rejecting}
                onClose={() => setRejecting(null)}
                size="sm"
                title={rejecting ? `Decline ${rejecting.tableLabel}?` : ''}
                zIndexClass="z-[210]"
                sheet
            >
                <p className="text-sm text-brand-text-muted">
                    They see this on their phone, so say what happened.
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                    {QUICK_REASONS.map(r => (
                        <button
                            key={r}
                            type="button"
                            className={`v2-btn${reason === r ? ' v2-btn--primary' : ''}`}
                            style={{ minHeight: 40 }}
                            onClick={() => setReason(r)}
                        >
                            {r}
                        </button>
                    ))}
                </div>
                <input
                    className="w-full mt-3 bg-surface border border-brand-border rounded-lg px-3 py-2.5 text-sm text-brand-text outline-none focus:border-primary"
                    placeholder="Or type it"
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                />
                <div className="flex gap-2 mt-5">
                    <button
                        type="button"
                        className="v2-btn tabs-view__void flex-1"
                        style={{ minHeight: 48 }}
                        disabled={!reason.trim()}
                        onClick={() => {
                            if (!rejecting || !reason.trim()) return;
                            onReject(rejecting, reason.trim());
                            setRejecting(null);
                        }}
                    >
                        Decline it
                    </button>
                    <button type="button" className="v2-btn" style={{ minHeight: 48 }} onClick={() => setRejecting(null)}>
                        Keep it
                    </button>
                </div>
            </Modal>
        </div>
    );
};

export default TableOrdersView;
