/**
 * Turning phone contacts into customers and suppliers: what each record gets,
 * which contacts the shop already has, and saving the chosen ones.
 */
import type { Customer, Supplier } from '../../types';
import type { VcardContact } from '../../utils/vcard';
import { phoneKey } from '../../utils/phone';

export type ContactKind = 'customers' | 'suppliers';

/** The parts of a saved customer or supplier that identify them. */
export interface KnownContact { name: string; phone?: string | null; email?: string | null }

export interface ContactDraft {
    id: number;
    name: string;
    /** The person to ask for, when the record is named after a company. */
    person: string;
    phones: string[];
    email: string;
    payload: Partial<Customer> | Partial<Supplier>;
}

/**
 * What identifies a contact: every number, and the email. The name only when
 * there is neither, because a shop can well have two customers called Mary
 * Banda.
 */
const keysOf = ({ name, phones, email }: Pick<ContactDraft, 'name' | 'phones' | 'email'>): string[] => {
    const keys = phones.map(p => `p:${phoneKey(p)}`);
    if (email) keys.push(`e:${email.trim().toLowerCase()}`);
    return keys.length ? keys : [`n:${name.trim().toLowerCase()}`];
};

/**
 * Answers "is this contact already saved?". Indexed once, because a phone book
 * is thousands of contacts and comparing each with every customer freezes a
 * phone.
 */
export const knownMatcher = (known: KnownContact[]): ((draft: Pick<ContactDraft, 'name' | 'phones' | 'email'>) => boolean) => {
    const index = new Set<string>();
    for (const { name, phone, email } of known) {
        index.add(`n:${name.trim().toLowerCase()}`);
        if (phoneKey(phone)) index.add(`p:${phoneKey(phone)}`);
        if (email?.trim()) index.add(`e:${email.trim().toLowerCase()}`);
    }
    return draft => keysOf(draft).some(key => index.has(key));
};

const toDraft = (contact: VcardContact, kind: ContactKind, id: number): ContactDraft => {
    const { phones, email, company, street, city, state, zip, country } = contact;
    const [phone, ...others] = phones;
    // A supplier is the business; a customer is the person.
    const lead = kind === 'suppliers' ? company || contact.name : contact.name || company;
    const name = lead || phone || email;
    const person = kind === 'suppliers' && company ? contact.name : '';
    // One number per record, so the rest are kept where staff will see them.
    const notes = others.length ? `Other numbers: ${others.join(', ')}` : undefined;
    const shared = { name, phone, email: email || undefined, notes };
    const hasAddress = [street, city, state, zip].some(Boolean);
    return {
        id, name, person, phones, email,
        payload: kind === 'suppliers'
            ? { ...shared, contactPerson: person || undefined, address: [street, city, state, zip, country].filter(Boolean).join(', ') || undefined }
            : { ...shared, address: hasAddress ? { street, city, state, zip } : undefined },
    };
};

/** Drafts ready to choose from, A to Z, with repeats inside the file dropped. */
export const buildDrafts = (contacts: VcardContact[], kind: ContactKind): { drafts: ContactDraft[]; repeats: number } => {
    const drafts: ContactDraft[] = [];
    const byKey = new Set<string>();
    contacts.forEach((contact, id) => {
        const draft = toDraft(contact, kind, id);
        const keys = keysOf(draft);
        if (keys.some(k => byKey.has(k))) return;
        keys.forEach(k => byKey.add(k));
        drafts.push(draft);
    });
    drafts.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return { drafts, repeats: contacts.length - drafts.length };
};

export interface ImportResult {
    saved: number[];
    /** Refused one by one: the rest carried on. */
    failed: number[];
    /** Why, in the server's words. */
    message?: string;
}

type Post = (endpoint: string, body: unknown) => Promise<unknown>;

/** Requests in flight at once: quick, without crowding a shop's connection. */
const AT_ONCE = 4;

/**
 * Save the chosen contacts through the same endpoints the forms use.
 *
 * A contact the server refuses (400) is noted and the rest continue. Anything
 * else (no connection, signed out, no permission, too many requests) would
 * refuse every one after it as well, so it stops there and what is left can be
 * tried again.
 */
export const importContacts = async (
    kind: ContactKind,
    drafts: ContactDraft[],
    { post, onProgress, shouldStop }: { post: Post; onProgress?: (done: number) => void; shouldStop?: () => boolean },
): Promise<ImportResult> => {
    const queue = [...drafts];
    const result: ImportResult = { saved: [], failed: [] };
    let halted = false;
    const worker = async () => {
        while (queue.length && !halted && !shouldStop?.()) {
            const draft = queue.shift()!;
            try {
                await post(`/${kind}`, draft.payload);
                result.saved.push(draft.id);
            } catch (err: any) {
                result.failed.push(draft.id);
                result.message ??= err?.body?.message || err?.message || 'Could not save this contact.';
                if (err?.status !== 400) halted = true;
            }
            onProgress?.(result.saved.length + result.failed.length);
        }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    return result;
};
