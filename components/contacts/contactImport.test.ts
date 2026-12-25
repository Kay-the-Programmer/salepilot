import { describe, it, expect, vi } from 'vitest';
import type { VcardContact } from '../../utils/vcard';
import { buildDrafts, importContacts, knownMatcher } from './contactImport';

const contact = (c: Partial<VcardContact>): VcardContact =>
    ({ name: '', company: '', phones: [], email: '', street: '', city: '', state: '', zip: '', country: '', ...c });

describe('buildDrafts', () => {
    const john = contact({ name: 'John Tembo', company: 'Zambeef', phones: ['0977111222', '0211369000'], street: 'Plot 1', city: 'Lusaka', country: 'Zambia' });

    it('names a supplier after the business and keeps the person', () => {
        const [d] = buildDrafts([john], 'suppliers').drafts;
        expect(d.payload).toEqual({
            name: 'Zambeef', contactPerson: 'John Tembo', phone: '0977111222', email: undefined,
            address: 'Plot 1, Lusaka, Zambia', notes: 'Other numbers: 0211369000',
        });
    });

    it('names a customer after the person', () => {
        const [d] = buildDrafts([john], 'customers').drafts;
        expect(d.payload).toMatchObject({ name: 'John Tembo', phone: '0977111222', address: { street: 'Plot 1', city: 'Lusaka', state: '', zip: '' } });
        expect(d.person).toBe('');
    });

    it('falls back to the number when there is no name, sorts, and drops repeats', () => {
        const { drafts, repeats } = buildDrafts([
            contact({ name: 'zed' }), contact({ phones: ['0966000111'] }), contact({ name: 'Ann', phones: ['0977123456'] }),
            contact({ name: 'Ann (work)', phones: ['+260977123456'] }), contact({ name: 'Zed' }),
        ], 'customers');
        expect(drafts.map(d => d.name)).toEqual(['0966000111', 'Ann', 'zed']);
        expect(repeats).toBe(2);
    });
});

describe('knownMatcher', () => {
    const known = [{ name: 'Mary Banda', phone: '+260 977 123456', email: 'Mary@example.test' }, { name: 'Peter', phone: null }];
    const isKnown = knownMatcher(known);
    it('matches any number or the email, however written', () => {
        expect(isKnown({ name: 'M', phones: ['0211000000', '0977123456'], email: '' })).toBe(true);
        expect(isKnown({ name: 'M', phones: [], email: 'mary@example.test' })).toBe(true);
    });
    it('goes by name only when there is nothing else', () => {
        expect(isKnown({ name: 'mary banda', phones: [], email: '' })).toBe(true);
        expect(isKnown({ name: 'Mary Banda', phones: ['0966000000'], email: '' })).toBe(false);
    });
});

describe('importContacts', () => {
    const drafts = buildDrafts(Array.from({ length: 10 }, (_, i) => contact({ name: `C${i}`, phones: [`097700000${i}`] })), 'customers').drafts;

    it('saves each one and carries on past a refused contact', async () => {
        const post = vi.fn(async (_: string, body: any) => { if (body.name === 'C3') throw { status: 400, body: { message: 'Bad' } }; });
        const res = await importContacts('customers', drafts, { post });
        expect(post).toHaveBeenCalledTimes(10);
        expect(post.mock.calls[0][0]).toBe('/customers');
        expect(res.saved).toHaveLength(9);
        expect(res).toMatchObject({ failed: [3], message: 'Bad' });
    });

    it('stops when the connection or permission is gone', async () => {
        const post = vi.fn(async () => { throw { status: 403, message: 'No permission' }; });
        const res = await importContacts('suppliers', drafts, { post });
        expect(post.mock.calls.length).toBeLessThanOrEqual(4);
        expect(res).toMatchObject({ saved: [], message: 'No permission' });
    });

    it('stops when asked', async () => {
        const post = vi.fn(async () => undefined);
        await importContacts('customers', drafts, { post, shouldStop: () => post.mock.calls.length >= 2 });
        expect(post).toHaveBeenCalledTimes(2);
    });
});
