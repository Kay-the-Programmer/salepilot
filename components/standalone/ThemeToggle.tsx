import React from 'react';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * One tap between light and dark. It shows where the tap takes you (a moon in
 * light, a sun in dark) on a tinted circle, so it reads as a button at a
 * glance. The app still follows the device afterwards (see ThemeContext); the
 * menu's theme button is where light or dark can be fixed for good.
 */
export const ThemeToggle: React.FC = () => {
    const { theme, toggleTheme } = useTheme();
    const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    return (
        <button type="button" onClick={toggleTheme} aria-label={label} title={label}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full active:scale-90 transition">
            <span className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true">
                <span className="material-symbols-rounded" style={{ fontSize: 20, fontVariationSettings: "'FILL' 1" }}>
                    {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                </span>
            </span>
        </button>
    );
};

export default ThemeToggle;
