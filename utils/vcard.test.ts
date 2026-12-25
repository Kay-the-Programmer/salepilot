import { describe, it, expect } from 'vitest';
import { decodeVcardFile, parseVcards } from './vcard';

const card = (...lines: string[]) => ['BEGIN:VCARD', ...lines, 'END:VCARD'].join('\r\n');
const bytes = (...b: number[]) => new Uint8Array(b).buffer;

describe('parseVcards', () => {
    it('reads an iPhone 3.0 card: groups, folding, escapes, address', () => {
        const [c] = parseVcards(card(
            'VERSION:3.0', 'N:Banda;Mary;;;', 'FN:Mary Ba', ' nda', 'ORG:Banda\\, Sons & Co;Sales',
            'item1.EMAIL;type=INTERNET;type=pref:mary@example.test', 'item1.X-ABLabel:_$!<Work>!$_',
            'TEL;type=HOME:0211 369 000', 'TEL;type=CELL;type=VOICE:+260 977-123 456',
            'ADR;type=HOME:;;12 Cairo Road\\nFlat 3;Lusaka;Lusaka Province;10101;Zambia',
        ));
        expect(c).toEqual({
            name: 'Mary Banda', company: 'Banda, Sons & Co', phones: ['+260977123456', '0211369000'], email: 'mary@example.test',
            street: '12 Cairo Road Flat 3', city: 'Lusaka', state: 'Lusaka Province', zip: '10101', country: 'Zambia',
        });
    });

    it('reads an Android 2.1 card: quoted-printable with soft line breaks', () => {
        const [c] = parseVcards(card(
            'VERSION:2.1', 'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:;=5A=6F=C3=', '=AB=20;;;',
            'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=5A=6F=C3=AB=20=4D=', '=77=61=6E=73=61', 'TEL;CELL;PREF:0966200300',
        ));
        expect(c.name).toBe('Zoë Mwansa');
        expect(c.phones).toEqual(['0966200300']);
    });

    it('reads a 4.0 card with tel: links and a numeric preference', () => {
        const [c] = parseVcards(card('VERSION:4.0', 'FN:Peter', 'TEL;TYPE=cell:0955000111', 'TEL;VALUE=uri;PREF=1;TYPE="voice,home":tel:+260-977-000-222;ext=5'));
        expect(c.phones).toEqual(['+260977000222', '0955000111']);
    });

    it('skips photographs without losing what follows them', () => {
        const [c] = parseVcards(card('FN:Grace', 'PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQ', ' SkZJRgABAQ==', ' =', 'TEL:0977000111'));
        expect(c).toMatchObject({ name: 'Grace', phones: ['0977000111'] });
    });

    it('drops fax numbers, short codes and the same number written twice', () => {
        const [c] = parseVcards(card('FN:Airtel', 'TEL:*115#', 'TEL;TYPE=WORK,FAX:0211000000', 'TEL:0977 123456', 'TEL:+260 977 123456'));
        expect(c.phones).toEqual(['0977123456']);
    });

    it('treats a card named after its company as a company', () => {
        expect(parseVcards(card('FN:Zambeef', 'ORG:Zambeef;'))[0]).toMatchObject({ name: '', company: 'Zambeef' });
    });

    it('falls back to the structured name', () => {
        expect(parseVcards(card('N:Phiri;Grace;M;Mrs;'))[0].name).toBe('Grace M Phiri');
    });

    it('reads many cards, passing over empty, group, nested and unfinished ones', () => {
        const text = ['\uFEFF' + card('FN:One'), '', card('VERSION:3.0'), card('FN:Family', 'X-ADDRESSBOOKSERVER-KIND:group'),
            card('FN:Two', 'AGENT:', card('FN:Assistant')), 'garbage', 'BEGIN:VCARD', 'FN:Cut off'].join('\n');
        expect(parseVcards(text).map(c => c.name)).toEqual(['One', 'Two']);
        expect(parseVcards('not a contact file')).toEqual([]);
    });
});

describe('decodeVcardFile', () => {
    it('reads UTF-8, UTF-16 and older Western files', () => {
        expect(decodeVcardFile(bytes(0x5a, 0x6f, 0xc3, 0xab))).toBe('Zoë');
        expect(decodeVcardFile(bytes(0xff, 0xfe, 0x5a, 0x00))).toBe('Z');
        expect(decodeVcardFile(bytes(0x5a, 0x6f, 0xeb))).toBe('Zoë');
        expect(decodeVcardFile(bytes())).toBe('');
    });
});
