import React from 'react';
import Logo from '../../assets/logo.png';
import './sidebar-brand.css';

/**
 * The header every app sidebar opens with: the SalePilot logo, and under it
 * the small label naming the app you are in — the signature the POS terminal
 * rail already had.
 *
 * Before this, each shell drew its own: AppShell rendered a Material icon
 * beside a "SalePilot <App>" title and a subtitle, Expenses, Business Manager
 * and Super Admin each hand-rolled the same three spans, and Settings,
 * Assistant and Subscription did it again in Tailwind. Seven copies of a brand
 * block means seven different answers to "which product am I in", and the only
 * one showing the actual logo was the till.
 *
 * So it lives here once. A shell passes the label and nothing else; `children`
 * exists for the single case that needs something extra in the block (the POS
 * mobile drawer's close button).
 */
export interface SidebarBrandProps {
    /** The app's small label, e.g. "POS Terminal" or "Stock Manager". */
    label: string;
    /** Extra class on the wrapper, for a shell that needs to place it. */
    className?: string;
    /** Rendered above the logo — used only for the POS drawer's close button. */
    children?: React.ReactNode;
}

export const SidebarBrand: React.FC<SidebarBrandProps> = ({ label, className, children }) => (
    <div className={`sp-brand${className ? ` ${className}` : ''}`}>
        {children}
        <img src={Logo} alt="SalePilot" className="sp-brand__logo" />
        <span className="sp-brand__label">{label}</span>
    </div>
);

export default SidebarBrand;
