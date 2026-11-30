import React from 'react';

/**
 * The red strip a form shows when a save is refused.
 *
 * Three modals — Change Password, Edit Profile and Category — each carried
 * their own copy, right down to the fourteen lines of hand-inlined SVG for
 * the cross icon. All three were on the pre-Velocity palette (`bg-red-50`,
 * `text-red-800`), which does not follow the theme, so the banner stayed a
 * pale pink card with near-black text in dark mode while every other error
 * surface in the app had moved to the semantic `danger` tokens.
 *
 * Renders nothing when there is no message, so a caller can pass its error
 * state straight in without guarding.
 */
export const FormErrorBanner: React.FC<{
    message?: string | null;
    className?: string;
}> = ({ message, className = '' }) => {
    if (!message) return null;
    return (
        <div
            role="alert"
            className={`bg-danger-muted border border-danger/30 p-3.5 rounded-lg flex items-center gap-3 ${className}`}
        >
            <svg
                className="h-5 w-5 shrink-0 text-danger"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
            >
                <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                    clipRule="evenodd"
                />
            </svg>
            <p className="text-sm text-danger font-semibold">{message}</p>
        </div>
    );
};

export default FormErrorBanner;
