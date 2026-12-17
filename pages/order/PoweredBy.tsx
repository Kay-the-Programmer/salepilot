/**
 * The sign-off at the foot of a public menu — and SalePilot's shop window.
 *
 * This page is loaded by people who do not know us: a stranger who scanned a
 * sticker on a table, in somebody else's restaurant. They have just used the
 * product and found it worked. That is the only moment we get, so the footer
 * says who made the thing they just used, what it is, and where to get it —
 * once, quietly, below the venue's own details.
 *
 * It stays below the fold and out of the venue's way on purpose. The shop is
 * paying for this screen; a banner competing with their menu would be taking
 * something from a customer, not offering it.
 */
import React from 'react';
import { BRAND_HOME, BRAND_SOCIALS, BRAND_TOUR, brandLink } from '../../utils/brand';
// The marketing wordmark — the same one on the landing page, the About tour and
// a printed receipt, so a customer who has seen it anywhere recognises it here.
import wordmark from '../../assets/salepilot.png';

interface PoweredByProps {
    /** The venue's own phone, shown first: their customer's business is theirs. */
    venuePhone?: string | null;
    /** Names the venue in the link, so a visit can be credited to the shop it came from. */
    source?: string | null;
}

export const PoweredBy: React.FC<PoweredByProps> = ({ venuePhone, source }) => {
    const tag = (source || 'qr_menu').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40) || 'qr_menu';

    return (
        <footer className="mord-foot">
            {/* The venue's own sign-off, in the venue's own voice. */}
            <p className="mord-thanks">Thank you for dining with us</p>
            {venuePhone && <p className="mord-foot__venue">{venuePhone}</p>}

            {/*
             * The line that says "the menu above is theirs; what follows is
             * ours". Without it a customer reads our name as part of the
             * restaurant's own sign-off, which is unfair to both of us.
             */}
            <div className="mord-rule" role="separator">
                <span>Powered by</span>
            </div>

            <div className="mord-pb">
                <a
                    className="mord-pb__brand"
                    href={brandLink(tag, BRAND_HOME)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    {/* On a plate of its own, because the wordmark is navy ink
                        and this page may be rendering in the dark. */}
                    <span className="mord-pb__plate">
                        <img className="mord-pb__logo" src={wordmark} alt="SalePilot" loading="lazy" />
                    </span>
                    <span className="mord-pb__pitch">
                        Till, stock and table orders for shops and venues
                    </span>
                </a>

                <a
                    className="mord-pb__cta"
                    href={brandLink(tag, BRAND_TOUR)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    See what it does
                </a>

                {/* Drawn only once the accounts exist — see utils/brand.ts. */}
                {BRAND_SOCIALS.length > 0 && (
                    <ul className="mord-pb__social">
                        {BRAND_SOCIALS.map(s => (
                            <li key={s.href}>
                                <a
                                    href={s.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={s.label}
                                    title={s.label}
                                >
                                    <span className="material-symbols-rounded" aria-hidden="true">{s.icon}</span>
                                </a>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </footer>
    );
};

export default PoweredBy;
