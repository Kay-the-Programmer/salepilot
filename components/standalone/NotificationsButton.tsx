import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useOptionalNotifications } from '../../contexts/NotificationContext';
import { Icon } from '../crm/CrmBits';

/**
 * The bell in every app's chrome. Notifications used to be a launcher tile of
 * their own; a bell with an unread count is where people look for them.
 * Outside a NotificationProvider the bar still shows it, without a count.
 */
export const NotificationsButton: React.FC<{ variant: 'rail' | 'bar'; className?: string }> = ({ variant, className }) => {
    const ctx = useOptionalNotifications();
    const navigate = useNavigate();
    if (!ctx && variant === 'rail') return null;
    const n = ctx?.unreadCount ?? 0;
    const badge = n > 0 && (
        <span
            aria-hidden="true"
            style={{
                position: 'absolute', top: 2, right: variant === 'bar' ? 2 : 'auto', left: variant === 'rail' ? 26 : 'auto',
                minWidth: 16, height: 16, padding: '0 4px', borderRadius: 8, fontSize: 'var(--fs-2xs)', fontWeight: 700, lineHeight: '16px',
                background: 'var(--c-error, #d32f2f)', color: '#fff', textAlign: 'center',
            }}
        >{n > 99 ? '99+' : n}</span>
    );
    const label = n > 0 ? `Notifications, ${n} unread` : 'Notifications';
    return (
        <button
            type="button"
            className={variant === 'rail' ? 'crm-rail__item' : className}
            onClick={() => navigate('/notify')}
            title={label}
            aria-label={label}
            style={{ position: 'relative' }}
        >
            {variant === 'rail'
                ? <Icon name="notifications" size={22} />
                // The bar is on pages that do not load the CRM styles Icon needs.
                : <span className="material-symbols-rounded" aria-hidden="true">notifications</span>}
            {variant === 'rail' && <span className="sp-rail__label">Notifications</span>}
            {badge}
        </button>
    );
};

export default NotificationsButton;
