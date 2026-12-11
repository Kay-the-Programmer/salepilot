import React from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/landing/LandingPageHeader';
import SupportPage from './SupportPage';

/**
 * Support, reachable without logging in.
 *
 * The login screen links here, because the person who most needs support is
 * the one who cannot get past it — locked out, email unverified, or still
 * deciding whether to sign up. `SupportPage` itself is written for the
 * dashboard shell, so this wraps it in the same public chrome Privacy and
 * Terms use rather than letting it render bare on a white page.
 */
const SupportPublicPage: React.FC = () => {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-background text-brand-text transition-colors duration-300">
            <Header onLogin={() => navigate('/login')} onStartFree={() => navigate('/register')} />

            <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-28 pb-20">
                <SupportPage />
            </main>
        </div>
    );
};

export default SupportPublicPage;
