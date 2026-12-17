/**
 * A ZIP file, written in the browser, with no dependency.
 *
 * Saving twenty table cards used to be twenty taps on twenty "save file"
 * prompts, staggered by a timer because browsers drop a burst of downloads
 * fired in one tick. One file is one tap, and a folder of PNGs is what an
 * owner hands to a print shop anyway.
 *
 * The entries are STORED, not deflated: a PNG is already compressed, so
 * deflating it would cost a compression library and save nothing.
 */

/** CRC-32, the one checksum a ZIP entry must carry. */
const TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[i] = c >>> 0;
    }
    return t;
})();

const crc32 = (bytes: Uint8Array): number => {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
};

/** MS-DOS date and time, which is what a ZIP header stores. */
const dosStamp = (d: Date) => ({
    time: ((d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2))) & 0xFFFF,
    date: (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF,
});

export interface ZipEntry {
    /** The name inside the archive, e.g. "table-4.png". */
    name: string;
    bytes: Uint8Array;
}

/** The bytes of a `data:` URL, for the pictures this app draws on a canvas. */
export const bytesOfDataUrl = (dataUrl: string): Uint8Array => {
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
};

/** Build the archive. */
export const makeZip = (entries: ZipEntry[], now: Date = new Date()): Blob => {
    const { time, date } = dosStamp(now);
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;

    const u32 = (view: DataView, at: number, value: number) => view.setUint32(at, value >>> 0, true);

    for (const entry of entries) {
        const name = encoder.encode(entry.name);
        const crc = crc32(entry.bytes);
        const size = entry.bytes.length;

        const local = new Uint8Array(30 + name.length);
        const lv = new DataView(local.buffer);
        u32(lv, 0, 0x04034b50);
        lv.setUint16(4, 20, true);          // version needed
        lv.setUint16(6, 0x0800, true);      // UTF-8 names
        lv.setUint16(8, 0, true);           // stored
        lv.setUint16(10, time, true);
        lv.setUint16(12, date, true);
        u32(lv, 14, crc);
        u32(lv, 18, size);
        u32(lv, 22, size);
        lv.setUint16(26, name.length, true);
        local.set(name, 30);

        parts.push(local, entry.bytes);

        const dir = new Uint8Array(46 + name.length);
        const dv = new DataView(dir.buffer);
        u32(dv, 0, 0x02014b50);
        dv.setUint16(4, 20, true);
        dv.setUint16(6, 20, true);
        dv.setUint16(8, 0x0800, true);
        dv.setUint16(10, 0, true);
        dv.setUint16(12, time, true);
        dv.setUint16(14, date, true);
        u32(dv, 16, crc);
        u32(dv, 20, size);
        u32(dv, 24, size);
        dv.setUint16(28, name.length, true);
        u32(dv, 42, offset);
        dir.set(name, 46);
        central.push(dir);

        offset += local.length + size;
    }

    const dirSize = central.reduce((n, c) => n + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    u32(ev, 0, 0x06054b50);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    u32(ev, 12, dirSize);
    u32(ev, 16, offset);

    return new Blob([...parts, ...central, end], { type: 'application/zip' });
};

/** Save a blob under a name, and let the browser clean the URL up after. */
export const downloadBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
};
