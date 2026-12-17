/**
 * SalePilot's own marks and links — the ones shown to OTHER PEOPLE'S customers.
 *
 * The public menu behind a table code is loaded by strangers on their own
 * phones, which makes it the one screen in the product that reaches people who
 * have never heard of us. The sign-off there is an advert, so the addresses it
 * points at live in one place: a dead link on a stranger's phone is worse than
 * no link, and nobody should have to go hunting through a page component to fix
 * one.
 */

/** The marketing site. Where "Powered by SalePilot" goes. */
export const BRAND_HOME = 'https://salepilot.space';

/** The tour, for a visitor who wants to see it before they ask anybody. */
export const BRAND_TOUR = `${BRAND_HOME}/about`;

export interface BrandSocial {
    /** What the link is called, read out by a screen reader. */
    label: string;
    href: string;
    /** A Material Symbols name, drawn where the page has an icon set. */
    icon: string;
}

/**
 * Social profiles, in the order they are shown.
 *
 * Empty until the accounts exist: an advert pointing at a profile that is not
 * there costs more than the one it would have earned. Add an entry and every
 * public surface picks it up — nothing else needs changing.
 */
export const BRAND_SOCIALS: BrandSocial[] = [
    // { label: 'SalePilot on Facebook', href: 'https://facebook.com/…', icon: 'thumb_up' },
    // { label: 'SalePilot on WhatsApp', href: 'https://wa.me/…', icon: 'chat' },
    // { label: 'SalePilot on Instagram', href: 'https://instagram.com/…', icon: 'photo_camera' },
];

/**
 * Where a link from a customer's phone lands, so the shop can see that the
 * advert worked and the visitor is not credited to nothing.
 */
export const brandLink = (source: string, path = BRAND_HOME): string =>
    `${path}?utm_source=${encodeURIComponent(source)}&utm_medium=qr_menu&utm_campaign=powered_by`;
