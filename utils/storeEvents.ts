/**
 * Window event names shared between modules. Kept in a file with no imports so
 * that listening for an event never pulls in the code that fires it (the logo
 * event lives with the PDF builder, and jsPDF is ~400 KB).
 */
export const STORE_LOGO_UPDATED_EVENT = 'salepilot:logo-updated';

/**
 * Announce a freshly uploaded logo, so every screen holding the store settings
 * (and the PDF builder, if it is loaded) uses it without a page reload.
 */
export const announceLogoUpdate = (logoUrl: string) => {
    window.dispatchEvent(new CustomEvent(STORE_LOGO_UPDATED_EVENT, { detail: { logoUrl } }));
};

/**
 * The cost on past sales was corrected. Every screen holding a profit figure
 * (the sales list, the dashboard, the reports) is out of date and reloads.
 */
export const PAST_COSTS_FIXED_EVENT = 'salepilot:past-costs-fixed';
export const announcePastCostsFixed = () => { window.dispatchEvent(new Event(PAST_COSTS_FIXED_EVENT)); };
