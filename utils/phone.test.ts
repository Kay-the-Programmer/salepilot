import { describe, it, expect } from 'vitest';
import { sanitizePhone, phoneError, phoneKey, phoneSearchNeedle, samePhone, PHONE_MAX_DIGITS } from './phone';

/**
 * The store registration phone field takes digits and nothing else. Sanitising
 * runs on every change rather than on submit, so typing, pasting and browser
 * autofill all go through it — a letter never reaches the field's value at all.
 */
describe('sanitizePhone', () => {
    it('keeps a plain digit string untouched', () => {
        expect(sanitizePhone('0971234567')).toBe('0971234567');
    });

    it('strips letters', () => {
        expect(sanitizePhone('call me')).toBe('');
        expect(sanitizePhone('097abc1234')).toBe('0971234');
    });

    it('strips the separators people type', () => {
        expect(sanitizePhone('+260 971 234 567')).toBe('+260971234567');
        expect(sanitizePhone('(097) 123-4567')).toBe('0971234567');
    });

    it('keeps a leading + for the country code', () => {
        expect(sanitizePhone('+260971234567')).toBe('+260971234567');
    });

    it('keeps only ONE plus, and only at the front', () => {
        expect(sanitizePhone('++260971234567')).toBe('+260971234567');
        expect(sanitizePhone('260+971234567')).toBe('260971234567');
    });

    it('drops every other symbol', () => {
        expect(sanitizePhone('097#123*4567')).toBe('0971234567');
        expect(sanitizePhone("097'123\"456")).toBe('097123456');
    });

    it('is idempotent — re-running it changes nothing', () => {
        const once = sanitizePhone('+260 (971) 234-567');
        expect(sanitizePhone(once)).toBe(once);
    });

    it('leaves an empty field empty, since the number is optional', () => {
        expect(sanitizePhone('')).toBe('');
        expect(sanitizePhone('   ')).toBe('');
    });
});

/**
 * Sanitising alone would accept "1" or a 40-digit run, so length is checked too
 * — the same bounds the server enforces on the registration request.
 */
describe('phoneError', () => {
    it('matches E.164 — at most 15 digits', () => {
        expect(PHONE_MAX_DIGITS).toBe(15);
    });

    it('rejects a half-typed number', () => {
        expect(phoneError(sanitizePhone('0971'))).toMatch(/at least 7 digits/);
    });

    it('rejects a run longer than any real number', () => {
        expect(phoneError(sanitizePhone('1'.repeat(16)))).toMatch(/longer than 15 digits/);
    });

    it('accepts a real Zambian mobile number in either form', () => {
        for (const value of ['0971234567', '+260971234567']) {
            expect(phoneError(sanitizePhone(value))).toBeNull();
        }
    });

    it('treats an empty field as valid — the number is optional', () => {
        expect(phoneError('')).toBeNull();
    });
});

/**
 * Matching one number against another, which is what the till does when a
 * cashier takes a customer's number at the counter. A shop writes a regular's
 * number both ways within the same week, and a till that treated those as two
 * people would quietly open a second customer record for them.
 */
describe('recognising the same number written differently', () => {
    it('matches the local and international forms of one number', () => {
        expect(samePhone('0977123456', '+260 977 123456')).toBe(true);
        expect(samePhone('+260977123456', '0977123456')).toBe(true);
    });

    it('ignores spaces, dashes and brackets', () => {
        expect(samePhone('0977-123 456', '(0977) 123456')).toBe(true);
    });

    it('keeps two different numbers apart', () => {
        expect(samePhone('0977123456', '0966000111')).toBe(false);
        expect(samePhone('0977123456', '0977123457')).toBe(false);
    });

    it('never matches on a blank or half-typed number', () => {
        expect(samePhone('', '')).toBe(false);
        expect(samePhone('0977', '0977')).toBe(false);
        expect(samePhone(null, undefined)).toBe(false);
    });

    it('compares the national number, not the country code', () => {
        expect(phoneKey('+260 977 123456')).toBe('977123456');
        expect(phoneKey('0977123456')).toBe('977123456');
    });

    it('searches on what was typed, without its leading zero', () => {
        // Typing the local form has to find a customer stored international.
        expect(phoneSearchNeedle('0977')).toBe('977');
        expect(phoneKey('+260977123456')).toContain(phoneSearchNeedle('0977'));
    });
});
