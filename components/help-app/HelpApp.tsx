import { useNavigate } from 'react-router-dom';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from '../../types';
import { Icon } from '../crm/CrmBits';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';
import { SearchBox, EmptyState } from '../standalone/AppKit';
import { GUIDE_SECTIONS, GuideArticle, GuideBlock, GuideSection } from './guideContent.generated';
import './help.css';

/**
 * The user guide.
 *
 * The words are not in this file. They are written once in
 * `docs/user-guide/` and compiled into `guideContent.generated.ts` by
 * `npm run guide:build`, which also compiles the same guide into the Windows
 * till and the Android app. This file is only the reading experience: a chapter
 * per rail entry, articles that open one at a time, and a search that looks
 * inside the prose rather than only at the titles.
 *
 * Opening one article at a time is deliberate. A guide rendered as one long
 * page is the thing nobody reads: a shopkeeper arrives wanting one answer, and
 * fourteen chapters of open prose is a wall. The summary under each title is
 * there so the closed state still tells you whether to open it.
 */

/** Semantic icon key → material symbol. The Flutter apps keep their own map. */
const SECTION_ICON: Record<string, string> = {
    start: 'rocket_launch',
    till: 'point_of_sale',
    stock: 'inventory_2',
    customers: 'diversity_3',
    buying: 'shopping_cart_checkout',
    money: 'account_balance',
    docs: 'description',
    hospitality: 'restaurant_menu',
    rooms: 'hotel',
    shops: 'domain',
    staff: 'manage_accounts',
    settings: 'settings',
    billing: 'card_membership',
    help: 'help',
};

const CALLOUT: Record<string, { icon: string; label: string }> = {
    note: { icon: 'info', label: 'Good to know' },
    tip: { icon: 'lightbulb', label: 'Tip' },
    warn: { icon: 'warning', label: 'Careful' },
};

/** `**bold**` → <strong>. The only formatting the guide's prose uses. */
const RichText: React.FC<{ text: string }> = ({ text }) => (
    <>
        {text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, i) =>
            part.startsWith('**') && part.endsWith('**')
                ? <strong key={i}>{part.slice(2, -2)}</strong>
                : <React.Fragment key={i}>{part}</React.Fragment>,
        )}
    </>
);

const Block: React.FC<{ block: GuideBlock }> = ({ block }) => {
    if (block.type === 'steps') {
        return (
            <ol className="help-steps">
                {(block.items || []).map((item, i) => (
                    <li key={i}><RichText text={item} /></li>
                ))}
            </ol>
        );
    }
    if (block.type === 'bullets') {
        return (
            <ul className="help-bullets">
                {(block.items || []).map((item, i) => (
                    <li key={i}><RichText text={item} /></li>
                ))}
            </ul>
        );
    }
    const callout = CALLOUT[block.type];
    if (callout) {
        return (
            <div className={`help-callout is-${block.type}`}>
                <Icon name={callout.icon} size={18} />
                <p>
                    <span className="help-callout__label">{callout.label}.</span>{' '}
                    <RichText text={block.text || ''} />
                </p>
            </div>
        );
    }
    return <p className="help-p"><RichText text={block.text || ''} /></p>;
};

const Article: React.FC<{
    article: GuideArticle;
    /** The chapter it came from — shown only in search results. */
    sectionTitle?: string;
    open: boolean;
    onToggle: () => void;
}> = ({ article, sectionTitle, open, onToggle }) => (
    <article className={`help-article${open ? ' is-open' : ''}`} id={`guide-${article.id}`}>
        <button type="button" className="help-article__head" aria-expanded={open} onClick={onToggle}>
            <span className="help-article__text">
                {sectionTitle && <span className="help-article__crumb">{sectionTitle}</span>}
                <span className="help-article__title">{article.title}</span>
                <span className="help-article__sub">{article.summary}</span>
            </span>
            <Icon name={open ? 'expand_less' : 'expand_more'} size={22} className="help-article__chev" />
        </button>
        {/*
            The body is always in the page and hidden with CSS rather than
            unmounted, so that the browser's own find-on-page and a print of the
            chapter both reach the prose. Only one chapter is rendered at a
            time, so this costs a dozen or so articles of static text.
        */}
        <div className="help-article__body" hidden={!open}>
            {article.blocks.map((block, i) => <Block key={i} block={block} />)}
        </div>
    </article>
);

export interface HelpAppProps {
    user: User;
    onExit: () => void;
    onLogout: () => void;
}

const NAV: AppShellNavItem[] = GUIDE_SECTIONS.map(s => ({
    id: s.id,
    label: s.title,
    icon: SECTION_ICON[s.icon] || 'help',
}));

export const HelpApp: React.FC<HelpAppProps> = ({ user, onExit, onLogout }) => {
    const [sectionId, setSectionId] = useState<string>(GUIDE_SECTIONS[0]?.id || '');
    const [query, setQuery] = useState('');
    const [openId, setOpenId] = useState<string | null>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();

    const section: GuideSection | undefined = useMemo(
        () => GUIDE_SECTIONS.find(s => s.id === sectionId),
        [sectionId],
    );

    /**
     * Searching reads the whole article, not just its title, because people
     * search for the words on their screen ("expired", "cut off", "short") and
     * those live in the prose. Keywords are there for the words they use for a
     * thing we call something else — "momo", "debt", "cash up".
     */
    const q = query.trim().toLowerCase();
    const hits = useMemo(() => {
        if (!q) return [];
        const terms = q.split(/\s+/);
        const out: { section: GuideSection; article: GuideArticle }[] = [];
        for (const s of GUIDE_SECTIONS) {
            for (const a of s.articles) {
                const haystack = [
                    a.title,
                    a.summary,
                    a.keywords.join(' '),
                    ...a.blocks.map(b => [b.text || '', ...(b.items || [])].join(' ')),
                ].join(' ').toLowerCase();
                if (terms.every(t => haystack.includes(t))) out.push({ section: s, article: a });
            }
        }
        return out;
    }, [q]);

    /** A link straight to one article, e.g. /user-guide#guide-refunds. */
    useEffect(() => {
        const id = window.location.hash.replace(/^#guide-/, '');
        if (!id || id === window.location.hash) return;
        const owner = GUIDE_SECTIONS.find(s => s.articles.some(a => a.id === id));
        if (!owner) return;
        setSectionId(owner.id);
        setOpenId(id);
        // After the section has rendered, bring the article into view.
        window.setTimeout(() => {
            document.getElementById(`guide-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, 80);
    }, []);

    const goToSection = (id: string) => {
        setSectionId(id);
        setQuery('');
        setOpenId(null);
        // The shell scrolls its content column on a desktop and the window on a
        // phone, so a new chapter has to find whichever one is actually moving.
        const column = scroller.current?.closest('.crm-body') as HTMLElement | null;
        if (column && column.scrollHeight > column.clientHeight) column.scrollTo({ top: 0 });
        else window.scrollTo({ top: 0 });
    };

    const toggle = (id: string) => setOpenId(current => (current === id ? null : id));

    return (
        <AppShell
            user={user}
            route="user-guide"
            navLabel="User guide chapters"
            brandLabel="User Guide"
            nav={NAV}
            active={sectionId}
            onNavigate={goToSection}
            onExit={onExit}
            onLogout={onLogout}
            assistant={false}
            contentClassName="help"
        >
            <div className="ak-page" ref={scroller}>
                <header className="ak-head">
                    <div className="ak-head__text">
                        <h1 className="ak-head__title">{q ? 'Search the guide' : section?.title}</h1>
                        <p className="ak-head__sub">
                            {q
                                ? `${hits.length} ${hits.length === 1 ? 'answer' : 'answers'} for “${query.trim()}”`
                                : section?.summary}
                        </p>
                    </div>
                </header>

                <SearchBox
                    value={query}
                    onChange={value => { setQuery(value); setOpenId(null); }}
                    placeholder="Search the guide — try refund, printer, stock take"
                    ariaLabel="Search the user guide"
                    className="help-search"
                />

                {/* Where people go when the guide doesn't answer it: tell us,
                    or get the till that works without internet. These used to
                    be launcher tiles of their own. */}
                {!q && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '4px 0 16px' }}>
                        <button type="button" className="ak-btn-ghost" onClick={() => navigate('/feedback')}>
                            <span className="material-symbols-rounded" style={{ fontSize: 18 }}>chat</span> Report a problem or send an idea
                        </button>
                        <button type="button" className="ak-btn-ghost" onClick={() => navigate('/downloads')}>
                            <span className="material-symbols-rounded" style={{ fontSize: 18 }}>download</span> Install the till on Windows
                        </button>
                    </div>
                )}

                {q ? (
                    hits.length === 0 ? (
                        <EmptyState
                            icon="search_off"
                            title="Nothing matches that"
                            body="Try fewer words, or a word you would see on the screen — refund, printer, locked, margin."
                        />
                    ) : (
                        <div className="help-list">
                            {hits.map(({ section: s, article }) => (
                                <Article
                                    key={article.id}
                                    article={article}
                                    sectionTitle={s.title}
                                    open={openId === article.id}
                                    onToggle={() => toggle(article.id)}
                                />
                            ))}
                        </div>
                    )
                ) : (
                    <div className="help-list">
                        {section?.articles.map(article => (
                            <Article
                                key={article.id}
                                article={article}
                                open={openId === article.id}
                                onToggle={() => toggle(article.id)}
                            />
                        ))}
                    </div>
                )}
            </div>
        </AppShell>
    );
};

export default HelpApp;
