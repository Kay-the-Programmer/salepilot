/**
 * Reading contact files (.vcf), the format every phone exports.
 *
 * Three versions are in circulation and a shop will meet all of them: Android
 * still writes 2.1 (names in quoted-printable, which is how "Bwalya" survives
 * and "Zoë" arrives as `=5A=6F=C3=AB`), iPhones write 3.0, Google Contacts 3.0
 * and newer tools 4.0. One file can hold one shared contact or a whole phone
 * book, photographs included, so pictures are skipped as they are met rather
 * than stitched together and thrown away.
 *
 * Nothing here knows about customers or suppliers; see
 * components/contacts/contactImport.ts for that.
 */
import { phoneError, phoneDigitCount, sanitizePhone, phoneKey } from './phone';

export interface VcardContact {
    /** The person's name; empty when the card only names a company. */
    name: string;
    company: string;
    /** Best number to reach them on first. Digits with an optional leading "+". */
    phones: string[];
    email: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    country: string;
}

/** Text of a contact file, whatever it was saved as. */
export const decodeVcardFile = (buffer: ArrayBuffer): string => {
    const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
    if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
    if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer);
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
        // Old Outlook and Nokia exports: not UTF-8, so Western European.
        return new TextDecoder('windows-1252').decode(buffer);
    }
};

/** Properties whose value is a picture, a sound or a key: large, and unused. */
const BULKY = /^(?:[\w-]+\.)?(?:PHOTO|LOGO|SOUND|KEY)[;:]/i;
const QUOTED_PRINTABLE = /^[^:]*QUOTED-PRINTABLE[^:]*:/i;

interface Property { name: string; types: string[]; value: string }

const decodeQuotedPrintable = (value: string, charset: string): string => {
    const bytes: number[] = [];
    const encoder = new TextEncoder();
    for (let i = 0; i < value.length; i++) {
        const hex = value[i] === '=' ? value.slice(i + 1, i + 3) : '';
        if (/^[0-9a-f]{2}$/i.test(hex)) { bytes.push(parseInt(hex, 16)); i += 2; }
        else {
            const char = String.fromCodePoint(value.codePointAt(i)!);
            bytes.push(...encoder.encode(char));
            i += char.length - 1;
        }
    }
    let decoder: TextDecoder;
    try { decoder = new TextDecoder(charset || 'utf-8'); } catch { decoder = new TextDecoder('utf-8'); }
    return decoder.decode(new Uint8Array(bytes));
};

/** `TEL;TYPE=CELL,VOICE;PREF=1:+260…` → its name, its types and its value. */
const parseProperty = (line: string): Property | null => {
    const head = /^((?:"[^"]*"|[^":])*):/.exec(line);
    if (!head) return null;
    const [rawName, ...params] = head[1].match(/(?:"[^"]*"|[^";])+/g) ?? [];
    if (!rawName) return null;

    const types: string[] = [];
    let quoted = false;
    let charset = '';
    for (const param of params) {
        const eq = param.indexOf('=');
        const key = eq < 0 ? '' : param.slice(0, eq).trim().toUpperCase();
        const value = param.slice(eq + 1).replace(/"/g, '').trim();
        if (key === 'CHARSET') charset = value;
        else if (value.toUpperCase() === 'QUOTED-PRINTABLE') quoted = true;
        else if (key === 'PREF') types.push('PREF');
        // 2.1 writes bare types: `TEL;CELL;PREF:`.
        else if (key === 'TYPE' || key === '') types.push(...value.toUpperCase().split(','));
    }
    const value = line.slice(head[0].length);
    return {
        // iPhones group related lines: `item1.TEL`.
        name: rawName.slice(rawName.lastIndexOf('.') + 1).trim().toUpperCase(),
        types,
        value: quoted ? decodeQuotedPrintable(value, charset) : value,
    };
};

const unescape = (value: string): string =>
    value.replace(/\\([nN\\,;:])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

const tidy = (value: string): string => unescape(value).replace(/\s+/g, ' ').trim();

/** Split `Banda;Mary;;Mrs;` into its parts, leaving `\;` alone. */
const parts = (value: string): string[] => (value.match(/(?:\\[\s\S]|[^;\\])*(?:;|$)/g) ?? [])
    .map(part => tidy(part.replace(/;$/, '')));

/** Whole logical lines: folded lines rejoined, pictures left out. */
function* logicalLines(text: string): Generator<string> {
    let current: string | null = null;
    let skipping = false;
    for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)) {
        // A quoted-printable value runs on while its line ends in "=".
        if (current !== null && !skipping && current.endsWith('=') && QUOTED_PRINTABLE.test(current)) {
            current = current.slice(0, -1) + raw;
            continue;
        }
        if (current !== null && /^[ \t]/.test(raw)) {
            if (!skipping) current += raw.slice(1);
            continue;
        }
        if (current !== null && !skipping) yield current;
        current = raw;
        skipping = BULKY.test(raw);
    }
    if (current !== null && !skipping) yield current;
}

/** Lower is better: the preferred number, then a mobile, then the rest. */
const rank = (types: string[]): number =>
    types.includes('PREF') ? 0 : types.some(t => /CELL|MOBILE|IPHONE/.test(t)) ? 1 : 2;

const best = (found: { value: string; rank: number }[]): string[] =>
    [...found].sort((a, b) => a.rank - b.rank).map(f => f.value);

const readCard = (properties: Property[]): VcardContact | null => {
    const contact: VcardContact = { name: '', company: '', phones: [], email: '', street: '', city: '', state: '', zip: '', country: '' };
    const phones: { value: string; rank: number }[] = [];
    const emails: { value: string; rank: number }[] = [];
    let structuredName = '';
    let hasAddress = false;

    for (const { name, types, value } of properties) {
        if (name === 'FN') contact.name ||= tidy(value);
        else if (name === 'N') {
            const [family = '', given = '', middle = ''] = parts(value);
            structuredName ||= [given, middle, family].filter(Boolean).join(' ');
        } else if (name === 'ORG') contact.company ||= parts(value).find(Boolean) ?? '';
        else if (name === 'TEL') {
            if (types.some(t => t === 'FAX' || t === 'PAGER')) continue;
            // 4.0 writes `tel:+260-977-123456;ext=5`.
            const number = sanitizePhone(tidy(value).replace(/^tel:/i, '').split(/;|ext/i)[0]);
            // Short codes (*115#, 991) are not somebody's number.
            if (phoneDigitCount(number) > 0 && !phoneError(number)) phones.push({ value: number, rank: rank(types) });
        } else if (name === 'EMAIL') {
            const email = tidy(value).replace(/^mailto:/i, '');
            if (/^\S+@\S+$/.test(email)) emails.push({ value: email, rank: rank(types) });
        } else if (name === 'ADR' && !hasAddress) {
            const [box = '', extended = '', street = '', city = '', state = '', zip = '', country = ''] = parts(value);
            contact.street = [box, extended, street].filter(Boolean).join(', ');
            Object.assign(contact, { city, state, zip, country });
            hasAddress = [contact.street, city, state, zip, country].some(Boolean);
        } else if (/^(?:X-ADDRESSBOOKSERVER-)?KIND$/.test(name) && value.trim().toLowerCase() === 'group') {
            return null; // a list of people, not a person
        }
    }

    contact.name ||= structuredName;
    contact.email = best(emails)[0] ?? '';
    const seen = new Set<string>();
    contact.phones = best(phones).filter(p => !seen.has(phoneKey(p)) && seen.add(phoneKey(p)));
    // Phones show a company card's company as its name too.
    if (contact.name.toLowerCase() === contact.company.toLowerCase()) contact.name = '';
    return contact.name || contact.company || contact.phones.length || contact.email ? contact : null;
};

/** Every contact in a file, in file order. Damaged lines are passed over. */
export const parseVcards = (text: string): VcardContact[] => {
    const contacts: VcardContact[] = [];
    let card: Property[] = [];
    let depth = 0; // 2.1 can nest a card (an assistant) inside another
    for (const line of logicalLines(text)) {
        const marker = line.trim().toUpperCase();
        if (marker === 'BEGIN:VCARD') {
            if (depth++ === 0) card = [];
        } else if (marker === 'END:VCARD') {
            if (depth === 0) continue;
            if (--depth === 0) {
                const contact = readCard(card);
                if (contact) contacts.push(contact);
            }
        } else if (depth === 1) {
            const property = parseProperty(line);
            if (property) card.push(property);
        }
    }
    return contacts;
};
