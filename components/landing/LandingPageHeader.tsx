import React from "react";
import salepilot from "../../assets/salepilot.png";

interface LandingPageHeaderProps {
  onLogin: () => void;
  onStartFree: () => void;
}

/**
 * The public header, shared by the landing page, Privacy, Terms and Support.
 *
 * On brand tokens rather than literal whites and greys, because these pages
 * follow the app's light/dark setting and the old hardcoded `bg-white` left
 * the logo stranded on a dark canvas.
 */
const NAV = [
  { href: "/#features", label: "What you get" },
  { href: "/#who", label: "Who it is for" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "Questions" },
];

const LandingPageHeader: React.FC<LandingPageHeaderProps> = ({ onLogin, onStartFree }) => {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-surface/95 backdrop-blur-sm border-b border-brand-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center gap-8">
            <a href="/" aria-label="SalePilot home" className="flex items-center shrink-0">
              {/* The wordmark is deep navy, which all but vanishes on the dark
                  canvas. There is no light variant of the asset, so render it
                  white in dark mode — the same treatment the footer uses. */}
              <img
                className="w-36 h-auto dark:brightness-0 dark:invert"
                src={salepilot}
                alt="SalePilot Logo"
              />
            </a>

            <nav className="hidden lg:flex items-center gap-6">
              {NAV.map(item => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-sm font-medium text-brand-text-muted hover:text-primary transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <button
              onClick={onLogin}
              className="hidden sm:block text-sm font-medium text-brand-text-muted hover:text-primary transition-colors px-3 py-2"
            >
              Log in
            </button>
            <button
              onClick={onStartFree}
              className="bg-sp-orange text-white px-5 sm:px-6 py-2.5 rounded-lg text-sm font-semibold hover:brightness-95 transition-all"
            >
              Start free
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

export default LandingPageHeader;
