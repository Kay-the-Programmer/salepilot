import { describe, it, expect } from 'vitest';
import { csvCell, toCsv } from './csv';

describe('csvCell', () => {
    it('leaves a plain value alone', () => {
        expect(csvCell('Coffee')).toBe('Coffee');
        expect(csvCell(12)).toBe('12');
    });

    it('renders null and undefined as empty, not as the word', () => {
        expect(csvCell(null)).toBe('');
        expect(csvCell(undefined)).toBe('');
    });

    it('quotes a value containing a comma', () => {
        expect(csvCell('Beans, ground')).toBe('"Beans, ground"');
    });

    it('doubles an embedded quote and wraps the cell', () => {
        expect(csvCell('Coffee "Special" Blend')).toBe('"Coffee ""Special"" Blend"');
    });

    it('quotes a value containing a newline or a lone carriage return', () => {
        expect(csvCell('line one\nline two')).toBe('"line one\nline two"');
        expect(csvCell('line one\rline two')).toBe('"line one\rline two"');
    });

    it('defuses a cell Excel would run as a formula', () => {
        // CSV injection: a product named "=1+1" must not execute in Excel.
        expect(csvCell('=1+1')).toBe('"\t=1+1"');
        expect(csvCell('+cmd')).toBe('"\t+cmd"');
        expect(csvCell('@SUM(A1)')).toBe('"\t@SUM(A1)"');
        expect(csvCell('-17')).toBe('"\t-17"');
    });

    it('does not treat a plain negative number as a formula', () => {
        // Numbers arrive as numbers, and only a string can start a formula.
        expect(csvCell(-17)).toBe('"\t-17"');
    });
});

describe('toCsv', () => {
    it('joins rows with CRLF, as RFC 4180 and Excel expect', () => {
        expect(toCsv([['a', 'b'], ['c', 'd']])).toBe('a,b\r\nc,d');
    });

    it('quotes only what has to be quoted', () => {
        expect(toCsv([['SKU', 'Product Name'], ['A-1', 'Beans, ground']]))
            .toBe('SKU,Product Name\r\nA-1,"Beans, ground"');
    });

    it('keeps an empty row as an empty line', () => {
        expect(toCsv([['a'], [], ['b']])).toBe('a\r\n\r\nb');
    });
});
