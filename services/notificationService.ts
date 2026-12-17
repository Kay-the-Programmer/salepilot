import { api } from './api';
import { loadMessaging } from '../firebase/lazyMessaging';

class NotificationService {
    async subscribeUser(userId?: string) {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
            console.log('Push notifications are not supported in this browser');
            return null;
        }

        if (Notification.permission === 'denied') {
            console.log('Push notification permission is denied.');
            return null;
        }

        try {
            const loaded = await loadMessaging();
            if (!loaded) {
                console.log('Firebase Messaging is not supported or initialized');
                return null;
            }
            const { messaging, api: { getToken } } = loaded;

            console.log('Push subscription: checking service worker...');
            const registration = await navigator.serviceWorker.ready;
            console.log('Push subscription: service worker ready');

            console.log('Push subscription: requesting FCM token...');
            const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;

            if (!vapidKey) {
                console.warn('VITE_FIREBASE_VAPID_KEY is not defined in .env');
            }

            const currentToken = await getToken(messaging, {
                vapidKey: vapidKey,
                serviceWorkerRegistration: registration
            });

            if (currentToken) {
                console.log('Push subscription: browser subscription obtained');

                // Send subscription to server
                await api.post('/push/subscribe', {
                    subscription: currentToken,
                    userId
                }, { skipQueue: true });

                console.log('Push subscription: user subscribed successfully');
                return currentToken;
            } else {
                console.log('No registration token available. Request permission to generate one.');
                return null;
            }
        } catch (error: any) {
            if (error?.message?.includes('permission was not granted')) {
                console.log('Push subscription: Permission blocked by user.');
                return null;
            }
            console.error('Failed to subscribe user:', error);
            throw error;
        }
    }

    async unsubscribeUser() {
        try {
            const loaded = await loadMessaging();
            if (!loaded) return;
            const { messaging, api: { deleteToken } } = loaded;

            const hasDeleted = await deleteToken(messaging);

            if (hasDeleted) {
                console.log('User unsubscribed from push notifications (FCM token deleted)');
            }
        } catch (error) {
            console.error('Failed to unsubscribe user:', error);
            throw error;
        }
    }

    /**
     * Show a single LOCAL notification (no server / FCM round-trip) via the ready
     * service worker. Used by the upsell engine for high-value data moments. Safe
     * no-op unless the user has already granted notification permission — we never
     * prompt here.
     */
    async showLocalNotification(title: string, options: NotificationOptions = {}): Promise<boolean> {
        try {
            if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
            if (!('serviceWorker' in navigator)) return false;
            const registration = await navigator.serviceWorker.ready;
            await registration.showNotification(title, { badge: '/favicon.ico', icon: '/favicon.ico', ...options });
            return true;
        } catch (error) {
            console.warn('showLocalNotification failed:', error);
            return false;
        }
    }

    async getSubscriptionStatus() {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
            return false;
        }

        try {
            if (Notification.permission === 'granted') {
                return true;
            }
            return false;
        } catch (error) {
            console.warn('Failed to get subscription status:', error);
            return false;
        }
    }
}

export const notificationService = new NotificationService();
