import { User } from '@/types';
import { ROLE_PAGES } from '@/utils/rbac';

// Who may open which page, and where each role lands.

// Key helper for persisting the last visited page per user
export const getLastPageKey = (userId?: string) => userId ? `salePilot.lastPage.${userId}` : 'salePilot.lastPage';

export const getSuperModeKey = (userId?: string) => userId ? `salePilot.superMode.${userId}` : 'salePilot.superMode';

// Role → page access. Sourced from the single canonical RBAC map in
// utils/rbac.ts so the route guard here and the app switcher
// can never disagree about who may open what.
export const PERMISSIONS: Record<User['role'], string[]> = ROLE_PAGES;

export const DEFAULT_PAGES: Record<User['role'], string> = {
    superadmin: 'superadmin',
    admin: 'dash',
    staff: 'pos',
    inventory_manager: 'dash',
    // Customer and supplier accounts never reach this map: they see the
    // retired-account notice before any page is chosen.
    customer: 'support',
    supplier: 'support'
};
