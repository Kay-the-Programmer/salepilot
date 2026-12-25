import React from 'react';
import { Link } from 'react-router-dom';
import salepilot from '../../assets/salepilot.png';

/**
 * The public footer. Carries the three links a stranger is entitled to find
 * before they hand over a shop's data — privacy, terms and a way to reach a
 * human — which is also why Support is a public route and not behind login.
 */
const LandingFooter: React.FC = () => (
    <footer className="bg-sp-navy-dark text-white/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
            <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
                <div className="lg:col-span-2">
                    <img src={salepilot} alt="SalePilot" className="w-36 h-auto brightness-0 invert" />
                    <p className="mt-4 text-sm leading-relaxed max-w-sm">
                        A till, a stock book and an accounts book in one — for shops, bars,
                        restaurants and guesthouses in Zambia. Keeps selling when the network
                        does not.
                    </p>
                </div>

                <div>
                    <h3 className="text-white font-semibold text-sm mb-4">Product</h3>
                    <ul className="space-y-2.5 text-sm">
                        <li><Link to="/about" className="hover:text-white transition-colors">Watch the tour</Link></li>
                        <li><a href="/#features" className="hover:text-white transition-colors">What you get</a></li>
                        <li><a href="/#who" className="hover:text-white transition-colors">Who it is for</a></li>
                        <li><a href="/#pricing" className="hover:text-white transition-colors">Pricing</a></li>
                        <li><a href="/#faq" className="hover:text-white transition-colors">Questions</a></li>
                    </ul>
                </div>

                <div>
                    <h3 className="text-white font-semibold text-sm mb-4">Company</h3>
                    <ul className="space-y-2.5 text-sm">
                        <li><Link to="/support" className="hover:text-white transition-colors">Support</Link></li>
                        <li><Link to="/privacy" className="hover:text-white transition-colors">Privacy</Link></li>
                        <li><Link to="/privacy#cookies" className="hover:text-white transition-colors">Cookie settings</Link></li>
                        <li><Link to="/terms" className="hover:text-white transition-colors">Terms</Link></li>
                        <li><Link to="/login" className="hover:text-white transition-colors">Log in</Link></li>
                    </ul>
                </div>
            </div>

            <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row gap-3 justify-between text-sm">
                <p>© {new Date().getFullYear()} SalePilot. Prices in Zambian Kwacha.</p>
                <p>Web · Windows · Android</p>
            </div>
        </div>
    </footer>
);

export default LandingFooter;
