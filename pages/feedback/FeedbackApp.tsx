import React from 'react';
import { useNavigate } from 'react-router-dom';
import StandaloneTopBar from '../../components/standalone/StandaloneTopBar';
import FeedbackForm from '../../components/feedback/FeedbackForm';
import '../assistant/assistant.css';

/**
 * Feedback, as an app.
 *
 * The form used to hang off a button fixed to the bottom-right corner of
 * every screen. That corner is where a phone keeps the thing you actually
 * came to press — the till's Pay button, inventory's Add — so the feedback
 * bubble sat on top of them. A page in the apps menu costs one tap to reach
 * and covers nothing.
 */
const FeedbackApp: React.FC = () => {
    const navigate = useNavigate();

    return (
        <div className="sp-assistant flex flex-col h-[100dvh] bg-background">
            <StandaloneTopBar
                label="Feedback"
                className="relative flex-shrink-0 h-16 bg-surface border-b border-brand-border shadow-sm flex items-center justify-between px-4 md:px-8 z-20"
                currentRoute="feedback"
                navItems={[{ icon: 'chat', label: 'Send feedback', active: true, onClick: () => { } }]}
                onExit={() => navigate('/')}
            />

            <main className="flex-1 overflow-y-auto px-4 py-6 md:py-10">
                <div className="max-w-xl mx-auto">
                    <header className="mb-5">
                        <h1 className="text-2xl font-black tracking-tight text-brand-text">
                            Tell us how it's going
                        </h1>
                        <p className="text-sm text-brand-text-muted mt-1">
                            Bugs, ideas, or anything that slows you down — it all reaches the team
                            that builds SalePilot.
                        </p>
                    </header>

                    <FeedbackForm onDone={() => navigate('/')} />
                </div>
            </main>
        </div>
    );
};

export default FeedbackApp;
