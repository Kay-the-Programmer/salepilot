/**
 * services/firebase/auth.ts
 *
 * Central Firebase Auth helpers for SalePilot.
 * Wraps sign-in, sign-out, password reset, and token management so the
 * rest of the app never imports firebase/auth directly.
 */
import {
    signInWithPopup,
    signOut,
    User as FirebaseUser,
    signInWithPhoneNumber,
    RecaptchaVerifier,
    ConfirmationResult
} from 'firebase/auth';
import { auth, googleProvider } from '../../firebase/firebase';

// Re-export so consumers don't need to import from the config file
export { auth, googleProvider };

// ─────────────────────────────────────────────────────────────────────────────
// Google Sign-In
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Opens a Google sign-in popup and returns the Firebase user.
 * After calling this you still need to exchange the ID token with your backend
 * via authService.loginWithGoogle() to get the app-level session.
 */
export const signInWithGoogle = async (): Promise<FirebaseUser> => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
};

// ─────────────────────────────────────────────────────────────────────────────
// Sign-out  (signs out of BOTH Firebase and the app session)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Signs the user out of Firebase Auth.
 * Call this alongside authService.logout() so both sessions are cleared.
 */
export const firebaseSignOut = async (): Promise<void> => {
    if (!auth) return;
    try {
        await signOut(auth);
    } catch (e) {
        console.warn('[Firebase] Sign-out error (non-fatal):', e);
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// Phone Auth Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initializes a RecaptchaVerifier on the given DOM element ID.
 * Make sure the element exists in the DOM before calling this.
 */
export const setupRecaptcha = (containerId: string): RecaptchaVerifier | null => {
    if (!auth) return null;
    try {
        // Clear old verifier if it exists (useful for React re-renders)
        if ((window as any).recaptchaVerifier) {
            (window as any).recaptchaVerifier.clear();
        }

        const verifier = new RecaptchaVerifier(auth, containerId, {
            size: 'invisible',
            callback: (response: any) => {
                // reCAPTCHA solved
                console.log('reCAPTCHA solved', response);
            }
        });
        (window as any).recaptchaVerifier = verifier;
        return verifier;
    } catch (e) {
        console.error('Failed to setup RecaptchaVerifier:', e);
        return null;
    }
};

/**
 * Sends an SMS OTP to the provided phone number.
 * Returns a ConfirmationResult object if successful, which has a .confirm(code) method.
 */
export const sendPhoneOtp = async (phoneNumber: string, appVerifier: RecaptchaVerifier): Promise<ConfirmationResult> => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    return await signInWithPhoneNumber(auth, phoneNumber, appVerifier);
};
