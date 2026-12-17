/**
 * Window event names shared between modules. Kept in a file with no imports so
 * that listening for an event never pulls in the code that fires it (the logo
 * event lives with the PDF builder, and jsPDF is ~400 KB).
 */
export const STORE_LOGO_UPDATED_EVENT = 'salepilot:logo-updated';
