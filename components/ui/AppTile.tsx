import React from 'react';
import './apptile.css';

/**
 * An app icon the way iOS draws one, in the Velocity palette: a gradient
 * "squircle" with a filled glyph, a soft top highlight and a small drop shadow. Each app keeps
 * the same colour everywhere, so people learn to find it by colour.
 */

// Velocity palette tints; the colours themselves (light + dark) live in apptile.css.
type Tint = 'navy' | 'blue' | 'orange' | 'amber' | 'green' | 'red' | 'slate';

const BY_ICON: Record<string, Tint> = {
    point_of_sale: 'green',
    monitoring: 'blue',
    auto_awesome: 'orange',
    diversity_3: 'orange',
    domain: 'navy',
    restaurant_menu: 'orange',
    hotel: 'navy',
    inventory_2: 'amber',
    manage_accounts: 'navy',
    shopping_cart_checkout: 'orange',
    shopping_bag: 'orange',
    account_balance: 'navy',
    receipt_long: 'red',
    description: 'blue',
    card_membership: 'amber',
    settings: 'slate',
    manage_search: 'slate',
    notifications: 'red',
    account_circle: 'blue',
    menu_book: 'orange',
    download: 'blue',
    chat: 'green',
    forum: 'green',
    admin_panel_settings: 'navy',
    dashboard: 'navy',
    space_dashboard: 'blue',
    payments: 'green',
    storefront: 'orange',
    campaign: 'orange',
    groups: 'orange',
    group: 'orange',
    person: 'blue',
    history: 'navy',
    redeem: 'blue',
    insights: 'blue',
    trending_up: 'green',
    mail: 'blue',
    sms: 'green',
    local_shipping: 'amber',
    fact_check: 'green',
    checklist: 'green',
    event_available: 'red',
    upgrade: 'amber',
    apps: 'slate',
    logout: 'red',
};

const ORDER: Tint[] = ['navy', 'orange', 'blue', 'green', 'amber', 'red'];

export const tintFor = (icon: string): Tint => {
    if (BY_ICON[icon]) return BY_ICON[icon];
    let h = 0;
    for (let i = 0; i < icon.length; i++) h = (h * 31 + icon.charCodeAt(i)) >>> 0;
    return ORDER[h % ORDER.length];
};

export const AppTile: React.FC<{ icon: string; size?: number; className?: string }> = ({ icon, size = 44, className = '' }) => {
    return (
        <span
            aria-hidden="true"
            className={`apptile apptile--${tintFor(icon)} relative inline-flex flex-shrink-0 items-center justify-center ${className}`}
            style={{
                width: size,
                height: size,
                // iOS icons are a superellipse; ~22.5% radius is the usual CSS stand-in.
                borderRadius: size * 0.225,
            }}
        >
            <span
                className="material-symbols-rounded"
                style={{
                    fontSize: Math.round(size * 0.58),
                    fontVariationSettings: `'FILL' 1, 'wght' 500, 'GRAD' 0, 'opsz' 24`,
                    textShadow: '0 1px 1px rgba(0,0,0,.15)',
                }}
            >
                {icon}
            </span>
        </span>
    );
};

export default AppTile;
