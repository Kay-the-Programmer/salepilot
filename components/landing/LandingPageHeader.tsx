import React from "react";
import { Link } from "react-router-dom";
import salepilot from "../../assets/salepilot.png";
import { useScrolledPast, useScrollToId } from "./motion";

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
 *
 * It condenses once the page is scrolled: the bar loses a little height, the
 * wordmark shrinks with it, and the backdrop goes from nearly flat to a
 * frosted layer with a shadow. The point is to give the content more room and
 * to separate the bar from whatever is sliding under it — a fixed header over
 * a dark hero and the same bar over a white section need different treatment,
 * and this is the cheap way to get both.
 */
const NAV = [
  { href: "/#features", label: "What you get" },
  { href: "/#who", label: "Who it is for" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "Questions" },
  // Another route rather than an anchor on this one, so it is a real
  // navigation: `onNavClick` only intercepts a jump within the page it is
  // already on, and leaves this one to the router.
  { href: "/about", label: "Watch the tour", route: true },
];

const LandingPageHeader: React.FC<LandingPageHeaderProps> = ({ onLogin, onStartFree }) => {
  const { anchorRef, past: condensed } = useScrolledPast(24);
  const scrollToId = useScrollToId();

  /**
   * Keep an in-page jump in the page.
   *
   * These stay real hrefs so they still work from Privacy or Terms, where the
   * target is on another route and a normal navigation is exactly right. But
   * when we are already on that route, letting the browser handle it gives an
   * instant jump — and, because the scrolling element here is a div rather
   * than the window, sometimes no jump at all. Intercepting gives the smooth
   * scroll and leaves the URL saying where we are.
   */
  const onNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    // Let the browser own anything the user asked to open elsewhere.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

    const [path, hash] = href.split("#");
    const here = window.location.pathname;
    const samePage = path === "/" ? here === "/" || here === "/pricing" : here === path;
    if (!samePage || !hash) return;

    if (scrollToId(hash)) {
      e.preventDefault();
      window.history.replaceState(null, "", `#${hash}`);
    }
  };

  return (
    <header
      ref={anchorRef as React.Ref<HTMLElement>}
      className={[
        "fixed top-0 left-0 right-0 z-50 border-b",
        "transition-[background-color,box-shadow,border-color] duration-300",
        "motion-reduce:transition-none",
        condensed
          ? "bg-surface/75 supports-[backdrop-filter]:bg-surface/60 backdrop-blur-xl border-brand-border shadow-lg shadow-sp-navy/5"
          : "bg-surface/95 backdrop-blur-sm border-transparent",
      ].join(" ")}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          className={[
            "flex justify-between items-center transition-[height] duration-300 motion-reduce:transition-none",
            condensed ? "h-14" : "h-16",
          ].join(" ")}
        >
          <div className="flex items-center gap-8">
            <a href="/" aria-label="SalePilot home" className="flex items-center shrink-0">
              {/* The wordmark is deep navy, which all but vanishes on the dark
                  canvas. There is no light variant of the asset, so render it
                  white in dark mode — the same treatment the footer uses. */}
              <img
                className={[
                  "h-auto dark:brightness-0 dark:invert",
                  "transition-[width] duration-300 motion-reduce:transition-none",
                  condensed ? "w-32" : "w-36",
                ].join(" ")}
                src={salepilot}
                alt="SalePilot Logo"
              />
            </a>

            <nav className="hidden lg:flex items-center gap-6">
              {NAV.map(item => {
                const underline = `relative text-sm font-medium text-brand-text-muted hover:text-primary transition-colors
                             after:absolute after:left-0 after:-bottom-1 after:h-0.5 after:w-full after:origin-left
                             after:scale-x-0 after:bg-sp-orange after:transition-transform after:duration-300
                             hover:after:scale-x-100 motion-reduce:after:transition-none`;
                return item.route ? (
                  <Link key={item.href} to={item.href} className={underline}>
                    {item.label}
                  </Link>
                ) : (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={e => onNavClick(e, item.href)}
                    className={underline}
                  >
                    {item.label}
                  </a>
                );
              })}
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
              className="bg-sp-orange text-white px-5 sm:px-6 py-2.5 rounded-lg text-sm font-semibold
                         hover:brightness-95 hover:-translate-y-0.5 active:translate-y-0
                         transition-all duration-200 motion-reduce:transform-none"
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
