import React from 'react';
import { NotificationProvider } from '../../contexts/NotificationContext';
import { getCurrentUser } from '../../services/authService';

/** For a page with its own route outside the main app, so its bell has a count too. */
export const withNotifications = (Page: React.ComponentType): React.FC => () => {
    const user = getCurrentUser();
    return user ? <NotificationProvider user={user}><Page /></NotificationProvider> : <Page />;
};
