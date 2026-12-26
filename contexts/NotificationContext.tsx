import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api, getOnlineStatus } from '../services/api';
import { Announcement, User } from '../types';
import { useToast } from './ToastContext';
import { notificationService } from '../services/notificationService';
import { loadMessaging } from '../firebase/lazyMessaging';
import PriorityNotificationModal from '../components/PriorityNotificationModal';
import { isBroadcast } from '../utils/broadcasts';

interface NotificationContextType {
    notifications: Announcement[];
    unreadCount: number;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
    refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: ReactNode; user: User | null }> = ({ children, user }) => {
    const [notifications, setNotifications] = useState<Announcement[]>([]);
    const { showToast } = useToast();

    const knownNotificationIds = React.useRef<Set<string>>(new Set());
    const isInitialLoad = React.useRef(true);

    // One person's messages must not be left on screen for the next.
    const viewer = React.useRef('');
    const viewerKey = `${user?.id ?? ''}|${user?.currentStoreId ?? ''}`;
    useEffect(() => {
        viewer.current = viewerKey;
        knownNotificationIds.current = new Set();
        isInitialLoad.current = true;
        setNotifications([]);
    }, [viewerKey]);

    const fetchNotifications = useCallback(async () => {
        // Not `user.token`: a cookie sign-in keeps none on the device.
        if (!user?.id || !user.currentStoreId || !getOnlineStatus()) return;
        const asked = viewer.current;
        try {
            const data = await api.get<Announcement[]>(`/notifications/stores/${user.currentStoreId}`);
            // The till changed hands, or shop, while this was on its way.
            if (viewer.current !== asked) return;
            const fetchedNotifications = data || [];

            // Identify new unread notifications
            if (!isInitialLoad.current) {
                const newUnread = fetchedNotifications.filter(n =>
                    !n.isRead && !knownNotificationIds.current.has(n.id)
                );

                // A broadcast gets its own dialog or strip; a toast would say it twice.
                newUnread.filter(n => !isBroadcast(n)).forEach(n => {
                    showToast(n.title, 'info');
                });
            }

            // Update known IDs
            fetchedNotifications.forEach(n => knownNotificationIds.current.add(n.id));

            setNotifications(fetchedNotifications);
            isInitialLoad.current = false;
        } catch (error: any) {
            if (error?.message?.includes('authenticated') || error?.status === 401) {
                // Return silently, likely logged out
                return;
            }
            console.warn('Failed to fetch notifications:', error);
        }
    }, [user?.id, user?.currentStoreId, showToast]);

    const markAllAsRead = useCallback(async () => {
        try {
            const unread = notifications.filter(n => !n.isRead);
            if (unread.length === 0) return;
            await Promise.all(unread.map(n => api.patch(`/notifications/${n.id}/read`, {})));
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        } catch (error) {
            console.error('Failed to mark all as read:', error);
        }
    }, [notifications]);

    const markAsRead = useCallback(async (id: string) => {
        // Now, not after the round trip: a dialog must close when told to. If the
        // server never hears of it, the next poll brings it back.
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
        try {
            await api.patch(`/notifications/${id}/read`, {});
        } catch (error) {
            console.error('Failed to mark notification as read:', error);
        }
    }, []);

    // Initial Fetch & Polling — delay first call slightly to avoid racing
    // auth token writes to localStorage on login.
    useEffect(() => {
        if (!user?.id) return; // don't even schedule if not authenticated
        const timer = setTimeout(() => fetchNotifications(), 500);
        // Every 30s while somebody can see it. A hidden tab asks nothing (push
        // still reaches it) and catches up when it is looked at again.
        const look = () => { if (!document.hidden) void fetchNotifications(); };
        const interval = setInterval(look, 30000);
        document.addEventListener('visibilitychange', look);
        return () => {
            clearTimeout(timer);
            clearInterval(interval);
            document.removeEventListener('visibilitychange', look);
        };
    }, [fetchNotifications, user?.id]);

    // FCM Foreground Message Listener
    useEffect(() => {
        let unsubscribe: (() => void) | undefined;
        let cancelled = false;

        const setupFCMForeground = async () => {
            const loaded = await loadMessaging();
            if (!loaded || cancelled) return;
            const { messaging, api: { onMessage } } = loaded;

            unsubscribe = onMessage(messaging, (payload) => {
                console.log('[NotificationContext] Foreground message received:', payload);
                const title = payload.notification?.title || 'New Notification';
                const body = payload.notification?.body || '';

                showToast(`${title}: ${body}`, 'info');
                fetchNotifications(); // Refresh hub
            });
        };

        // After the first paint: push is not what the user is waiting for.
        const idle = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
        const handle = idle ? idle(setupFCMForeground, { timeout: 4000 }) : window.setTimeout(setupFCMForeground, 1500);
        return () => {
            cancelled = true;
            if (idle) (window as any).cancelIdleCallback?.(handle); else window.clearTimeout(handle);
            if (unsubscribe) unsubscribe();
        };
    }, [showToast, fetchNotifications]);

    // FCM Subscription on Login
    useEffect(() => {
        if (user?.id) {
            notificationService.subscribeUser(user.id).catch(err => {
                console.error('[NotificationContext] FCM Auto-subscription failed:', err);
            });
        }
    }, [user?.id]);

    const unreadCount = notifications.filter(n => !n.isRead).length;

    return (
        <NotificationContext.Provider value={{ notifications, unreadCount, markAsRead, markAllAsRead, refreshNotifications: fetchNotifications }}>
            {children}
            {user && user.role !== 'superadmin' && user.role !== 'customer' && <PriorityNotificationModal />}
        </NotificationContext.Provider>
    );
};

export const useNotifications = () => {
    const context = useContext(NotificationContext);
    if (!context) {
        throw new Error('useNotifications must be used within a NotificationProvider');
    }
    return context;
};

/** Same as useNotifications, but null outside a provider (for shared chrome). */
export const useOptionalNotifications = () => useContext(NotificationContext) ?? null;
