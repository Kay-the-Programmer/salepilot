const USER_KEY = 'salePilotUser';

/** Whose copy a saved answer is: the person, their role, and the shop they are in. */
export const viewer = (): { storeId?: string; id: string } => {
    try {
        const u = JSON.parse(localStorage.getItem(USER_KEY) || '{}') || {};
        // The role is part of it: a demoted user must not keep the old view.
        return { storeId: u.currentStoreId, id: `${u.id || ''}|${u.role || ''}` };
    } catch {
        return { id: '' };
    }
};
