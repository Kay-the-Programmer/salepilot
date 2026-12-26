import React from 'react';
import { useNavigate } from 'react-router-dom';
import { StoreSettings } from '../../types';
import type { AttentionItem, MetricsResponse } from '../../services/metrics';
import { Icon } from '../crm/CrmBits';
import { AttentionFeed } from '../ui/MetricStrip';
import { DashboardOverview, signedMoney } from './dashboardModel';

interface BusinessHealthProps {
    metrics: MetricsResponse | null;
    /** This device's own stock counts, for when the server cannot be reached. */
    overview: DashboardOverview;
    storeSettings?: StoreSettings | null;
    onShowDiscrepancies: () => void;
}

interface HealthLine { value: string; text: string; tone?: 'danger' | 'warn' | 'good'; href?: string }
interface HealthCard { id: string; icon: string; title: string; lines: HealthLine[]; link?: { label: string; href: string } }

const DISCREPANCIES = '#discrepancies';

/** The feed without what a card above it already says. */
export const otherAttention = (metrics: MetricsResponse | null): AttentionItem[] => {
    const odd = metrics?.metrics.discrepancies;
    const items = odd?.items || [];
    const booksToo = items.some(i => i.id.startsWith('books_'));
    const rest = (metrics?.attention || []).filter(a =>
        a.key !== 'low_stock' && a.key !== 'out_of_stock' && !(a.key === 'books_warnings' && booksToo));
    if (!items.length) return rest;
    const row: AttentionItem = {
        key: 'discrepancies', severity: 'warn', href: DISCREPANCIES,
        message: items.length === 1 ? items[0].name : `${items.length} things do not match, starting with: ${items[0].name}`,
    };
    // Most urgent first, as the server orders them.
    const at = rest.findIndex(a => a.severity !== 'danger');
    return at < 0 ? [...rest, row] : [...rest.slice(0, at), row, ...rest.slice(at)];
};

/** What needs looking after today: stock, accounts and open bills, in summary. */
export const BusinessHealth: React.FC<BusinessHealthProps> = ({ metrics, overview, storeSettings, onShowDiscrepancies }) => {
    const navigate = useNavigate();
    const m = metrics?.metrics;
    const out = m ? m.out_of_stock?.value : overview.outOfStockCount;
    const low = m ? m.low_stock?.value : overview.lowStockCount;
    const cards: HealthCard[] = [];

    if (out != null && low != null) {
        cards.push({
            id: 'stock', icon: 'inventory_2', title: out + low > 0 ? 'Inventory needs attention' : 'Inventory',
            lines: out + low > 0 ? [
                ...(out > 0 ? [{ value: out.toLocaleString(), text: 'out of stock', tone: 'danger' as const, href: '/inv/items?filter=out' }] : []),
                ...(low > 0 ? [{ value: low.toLocaleString(), text: 'running low', tone: 'warn' as const, href: '/inv/items?filter=low' }] : []),
            ] : [{ value: 'All stocked', text: 'nothing is running low', tone: 'good' }],
            link: { label: 'View inventory alerts', href: `/inv/items?filter=${out > 0 ? 'out' : 'low'}` },
        });
    }
    if (m?.receivables) {
        cards.push({
            id: 'accounts', icon: 'group', title: 'Customer accounts',
            lines: [{ value: signedMoney(m.receivables.value, storeSettings), text: m.receivables.value > 0 ? `owed by ${m.receivables.note}` : 'nobody owes you now' }],
            link: m.receivables.href ? { label: 'View accounts', href: m.receivables.href } : undefined,
        });
    }
    // Open bills exist only in a shop that has them switched on; elsewhere the
    // place goes to what the period's spending took out of its sales.
    if (m?.open_bills) {
        cards.push({
            id: 'bills', icon: 'receipt', title: 'Open bills',
            lines: [{ value: m.open_bills.value.toLocaleString(), text: m.open_bills.note || 'still to settle' }],
            link: { label: 'View bills', href: m.open_bills.href || '/pos/bills' },
        });
    } else if (m?.expenses) {
        const share = m.revenue?.value > 0 ? Math.round((m.expenses.value / m.revenue.value) * 100) : null;
        cards.push({
            id: 'expenses', icon: 'account_balance_wallet', title: 'Business expenses',
            lines: [{ value: signedMoney(m.expenses.value, storeSettings), text: share != null ? `${share.toLocaleString()}% of net sales` : 'running costs, not stock' }],
            link: { label: 'View expenses', href: m.expenses.href || '/expenses' },
        });
    }
    if (m?.occupied_tonight) {
        cards.push({
            id: 'rooms', icon: 'hotel', title: 'Rooms',
            lines: [{ value: m.occupied_tonight.value.toLocaleString(), text: `${m.occupied_tonight.note} occupied tonight` }],
            link: { label: 'View bookings', href: m.occupied_tonight.href || '/lodge/bookings' },
        });
    }

    const rest = otherAttention(metrics);
    if (!cards.length && !rest.length) return null;

    return (
        <section className="dash-block" aria-labelledby="dash-health">
            <h3 className="dash-block__title" id="dash-health">Business health</h3>
            <div className="dash-health">
                {cards.map(c => (
                    <div key={c.id} className="dash-health__card">
                        <h4 className="dash-health__title"><Icon name={c.icon} size={20} /> {c.title}</h4>
                        <div className="dash-health__lines">
                            {c.lines.map(l => {
                                const body = (
                                    <>
                                        {l.tone && <span className={`dash-health__dot dash-health__dot--${l.tone}`} aria-hidden="true" />}
                                        <strong>{l.value}</strong> <span>{l.text}</span>
                                    </>
                                );
                                return l.href
                                    ? <button key={l.text} type="button" className="dash-health__line" onClick={() => navigate(l.href!)}>{body}</button>
                                    : <p key={l.text} className="dash-health__line">{body}</p>;
                            })}
                        </div>
                        {c.link && (
                            <button type="button" className="dash-link" onClick={() => navigate(c.link!.href)}>
                                {c.link.label} <Icon name="arrow_forward" size={16} />
                            </button>
                        )}
                    </div>
                ))}
            </div>
            {rest.length > 0 && (
                <AttentionFeed items={rest} title="Also needs attention"
                    onOpen={href => (href === DISCREPANCIES ? onShowDiscrepancies() : navigate(href))} />
            )}
        </section>
    );
};

export default BusinessHealth;
