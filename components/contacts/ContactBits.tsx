import React from 'react';
import { Icon, Avatar } from '../crm/CrmBits';
import './contacts.css';

/** The shapes the customer and supplier screens share. Styles: contacts.css. */

export const dial = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Heading of a directory: what it is, how many, and what you can do. */
export const ContactsTop: React.FC<{ title: string; count: string; children?: React.ReactNode }> = ({ title, count, children }) => (
    <div className="ct-top">
        <div className="ct-top__text">
            <h2 className="ct-top__title">{title}</h2>
            <p className="ct-top__count">{count}</p>
        </div>
        {children}
    </div>
);

/** One person or business. The row opens them; the phone button calls them. */
export const ContactRow: React.FC<{
    name: string;
    meta: string;
    amount: string;
    side?: React.ReactNode;
    phone?: string | null;
    square?: boolean;
    onOpen: () => void;
}> = ({ name, meta, amount, side, phone, square, onOpen }) => (
    <li className="ct-row">
        <button type="button" className="ct-row__open" onClick={onOpen}>
            <Avatar name={name} size={44} square={square} />
            <span className="ct-row__main">
                <span className="ct-row__name">{name}</span>
                <span className="ct-row__meta">{meta}</span>
            </span>
            <span className="ct-row__side">
                <span className="ct-row__amount">{amount}</span>
                {side}
            </span>
        </button>
        {phone
            ? <a className="ct-row__call" href={dial(phone)} aria-label={`Call ${name}`} title={phone}><Icon name="call" size={20} /></a>
            : <span className="ct-row__call ct-row__call--none" aria-hidden="true" />}
    </li>
);

export interface QuickAction { icon: string; label: string; href?: string | null; onClick?: () => void }

/** Top of a profile: who it is, and the ways to reach them. */
export const ContactHead: React.FC<{
    name: string;
    meta?: React.ReactNode;
    badges?: React.ReactNode;
    square?: boolean;
    phone?: string | null;
    actions: QuickAction[];
    /** The one main thing to do here, full width on a phone. */
    primary?: React.ReactNode;
}> = ({ name, meta, badges, square, phone, actions, primary }) => {
    const all: QuickAction[] = phone ? [{ icon: 'call', label: 'Call', href: dial(phone) }, ...actions] : actions;
    return (
        <header className="crm-card ct-head">
            <div className="ct-head__id">
                <Avatar name={name} size={64} square={square} />
                <div className="ct-head__text">
                    <h1 className="ct-head__name">{name}</h1>
                    {meta && <p className="ct-head__meta">{meta}</p>}
                    {badges && <div className="ct-head__badges">{badges}</div>}
                </div>
            </div>
            <div className="ct-actions">
                {all.filter(a => a.href || a.onClick).map(a => a.href
                    ? (
                        <a key={a.label} className="ct-action" href={a.href} {...(a.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                            <Icon name={a.icon} size={22} /> {a.label}
                        </a>
                    ) : (
                        <button key={a.label} type="button" className="ct-action" onClick={a.onClick}>
                            <Icon name={a.icon} size={22} /> {a.label}
                        </button>
                    ))}
            </div>
            {primary}
        </header>
    );
};

export const BackLink: React.FC<{ to: string; onClick: () => void }> = ({ to, onClick }) => (
    <button type="button" className="ct-back" onClick={onClick}>
        <Icon name="arrow_back" size={20} /> {to}
    </button>
);

/** A titled list on a profile. `empty` replaces the list when there is nothing. */
export const ContactSection: React.FC<{
    title: string;
    aside?: React.ReactNode;
    empty?: string | false | null;
    children?: React.ReactNode;
}> = ({ title, aside, empty, children }) => (
    <section>
        <div className="ct-section__head">
            <h2 className="ct-section__title">{title}</h2>
            {typeof aside === 'string' ? <span className="ct-section__sub">{aside}</span> : aside}
        </div>
        <div className="ct-list">{empty ? <p className="ct-none">{empty}</p> : children}</div>
    </section>
);

/** A line that is read, not opened. */
export const ContactLine: React.FC<{
    pic?: React.ReactNode;
    name: string;
    meta?: string;
    /** Let the text run to several lines, for a message. */
    wrap?: boolean;
    amount?: React.ReactNode;
    side?: React.ReactNode;
}> = ({ pic, name, meta, wrap, amount, side }) => (
    <div className="ct-line">
        {pic && <span className="ct-line__pic">{pic}</span>}
        <span className="ct-row__main">
            <span className="ct-row__name">{name}</span>
            {meta && <span className={`ct-row__meta${wrap ? ' ct-line__wrap' : ''}`}>{meta}</span>}
        </span>
        <span className="ct-row__side">
            {amount != null && <span className="ct-row__amount">{amount}</span>}
            {side}
        </span>
    </div>
);
