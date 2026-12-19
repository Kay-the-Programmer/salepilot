import { api } from './api';

/**
 * ZRA Smart Invoice — the owner's setup, from the web app.
 *
 * The server keeps the shop's tax identity and the filing queue. The VSDC
 * (ZRA's device software) runs on the shop's own PC, so the one request the
 * server cannot make — registering the device — is posted by the BROWSER, from
 * that PC, to the VSDC's local address. When the browser is not allowed to
 * read the VSDC's reply (it sends no CORS headers), the wizard falls back to a
 * one-line PowerShell command and a box to paste the answer into.
 */

export interface ZraQueue {
    pending: number;
    claimed: number;
    filed: number;
    rejected: number;
    oldestWaiting: string | null;
    worstAttempts: number;
}

export interface ZraRejected {
    id: string;
    saleId: string;
    kind: string;
    attempts: number;
    reason: string | null;
    at: string;
}

export interface ZraSetup {
    configured: boolean;
    enabled: boolean;
    vsdcUrl: string;
    exampleVsdcUrl: string;
    tpin: string;
    bhfId: string;
    dvcSrlNoMasked: string;
    initializedAt: string | null;
    taxpayerName: string | null;
    branchName: string | null;
    rates: Record<string, number>;
    taxTypes: Record<string, string>;
    unclassified: { total: number; sample: { id: string; name: string }[] };
    queue: ZraQueue;
    rejected: ZraRejected[];
    portal: { signUp: string; sandbox: string; steps: string[] };
}

export interface ZraProduct {
    id: string;
    name: string;
    category: string | null;
    itemClassCode: string | null;
    taxType: string | null;
}

export interface ZraProductList {
    total: number;
    missing: number;
    products: ZraProduct[];
}

export interface ZraCredentials {
    tpin: string;
    bhfId: string;
    dvcSrlNo: string;
    vsdcUrl: string;
}

export interface ZraInitPost {
    url: string;
    body: { tpin: string; bhfId: string; dvcSrlNo: string };
}

export interface VsdcReply {
    resultCd?: string;
    resultMsg?: string;
    data?: Record<string, any> | null;
}

/** The server's sentence, or its list of problems, or a fallback. */
export const zraErrorMessage = (err: any, fallback: string): string => {
    const problems = err?.body?.problems;
    if (Array.isArray(problems) && problems.length) return problems.join(' ');
    return (typeof err?.body?.message === 'string' && err.body.message) || err?.message || fallback;
};

export const zraProblems = (err: any): string[] =>
    Array.isArray(err?.body?.problems) ? err.body.problems : [];

export const getZraSetup = () => api.get<ZraSetup>('/zra/setup');

export const beginZraInit = (creds: ZraCredentials) =>
    api.post<{ post: ZraInitPost }>('/zra/initialize/begin', creds, { skipQueue: true }) as Promise<{ post: ZraInitPost }>;

export const completeZraInit = (reply: VsdcReply) =>
    api.post<{ ok: boolean; message: string; taxpayerName: string | null; branchName: string | null }>(
        '/zra/initialize/complete', reply, { skipQueue: true },
    ) as Promise<{ ok: boolean; message: string; taxpayerName: string | null; branchName: string | null }>;

export const setZraEnabled = (enabled: boolean) =>
    api.post<{ enabled: boolean }>('/zra/enabled', { enabled }, { skipQueue: true }) as Promise<{ enabled: boolean }>;

export const setZraRates = (rates: Record<string, number>) =>
    api.post<{ rates: Record<string, number> }>('/zra/rates', { rates }, { skipQueue: true }) as Promise<{ rates: Record<string, number> }>;

export const retryZraRejected = () =>
    api.post<{ requeued: number; held: number; message: string }>('/zra/retry', {}, { skipQueue: true }) as Promise<{ requeued: number; held: number; message: string }>;

export const listZraProducts = (opts: { missing?: boolean; q?: string } = {}) => {
    const qs = new URLSearchParams();
    if (opts.missing) qs.set('missing', '1');
    if (opts.q) qs.set('q', opts.q);
    const s = qs.toString();
    return api.get<ZraProductList>(`/zra/products${s ? `?${s}` : ''}`);
};

export const classifyZraProducts = (productIds: string[], itemClassCode: string, taxType?: string) =>
    api.post<{ updated: number; missing: number; message: string }>(
        '/zra/products/classify',
        { productIds, itemClassCode, ...(taxType !== undefined ? { taxType } : {}) },
        { skipQueue: true },
    ) as Promise<{ updated: number; missing: number; message: string }>;

/* ───────────────────────── client-side checks ───────────────────────── */

/**
 * The same rules the server applies (services/zra/config.ts), run as the owner
 * types so a mistake is pointed at before anything is sent. The server stays
 * the authority; this is only so the first error is not a round trip.
 */
export const checkTpin = (v: string) =>
    /^\d{10}$/.test(v.trim()) ? null : 'Your TPIN is 10 digits. It is on your ZRA registration.';

export const normaliseBranch = (v: string) => {
    const t = v.trim();
    return /^\d{1,3}$/.test(t) ? t.padStart(3, '0') : t;
};

export const checkBranch = (v: string) =>
    /^\d{3}$/.test(normaliseBranch(v)) ? null : 'The Branch ID is 3 digits. The head office is usually 000.';

export const checkSerial = (v: string, haveSaved: boolean) => {
    const t = v.trim();
    if (!t) return haveSaved ? null : 'Copy the Device Serial Number from Device Management on the portal.';
    return t.length > 100 ? 'That serial number is too long. Check it against the portal.' : null;
};

export const normaliseVsdcUrl = (v: string) => v.trim().replace(/\/+$/, '');

export const checkVsdcUrl = (v: string) =>
    /^https?:\/\/.+/i.test(normaliseVsdcUrl(v)) ? null : 'The address starts with http:// — usually http://localhost:8080/zravsdc.';

export const ITEM_CLASS_RE = /^\d{8,10}$/;

/* ───────────────────────── talking to the VSDC ───────────────────────── */

const withTimeout = async <T,>(p: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try { return await p(ctl.signal); } finally { clearTimeout(t); }
};

/**
 * Is anything answering at the VSDC address, from THIS computer?
 *
 * `no-cors` cannot read the reply, but it resolves when a server answered and
 * rejects when nothing is listening — which is exactly the question. It is
 * asked before connecting so "the VSDC is not running" and "the browser could
 * not read its answer" get different sentences.
 */
export const probeVsdc = async (vsdcUrl: string): Promise<boolean> => {
    try {
        await withTimeout(signal => fetch(normaliseVsdcUrl(vsdcUrl), { mode: 'no-cors', signal, cache: 'no-store' }), 6000);
        return true;
    } catch {
        return false;
    }
};

export type DirectInitResult =
    | { kind: 'reply'; reply: VsdcReply }
    | { kind: 'unreadable' }   // something answered, but the browser may not read it
    | { kind: 'unreachable' }; // nothing is listening at that address from here

/** Post the init request straight to the VSDC from the browser. */
export const initViaBrowser = async (post: ZraInitPost): Promise<DirectInitResult> => {
    try {
        const res = await withTimeout(signal => fetch(post.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(post.body),
            signal,
            cache: 'no-store',
        }), 20000);
        const text = await res.text();
        try {
            return { kind: 'reply', reply: JSON.parse(text) };
        } catch {
            return { kind: 'unreadable' };
        }
    } catch {
        const base = post.url.replace(/\/initializer\/selectInitInfo$/, '');
        return (await probeVsdc(base)) ? { kind: 'unreadable' } : { kind: 'unreachable' };
    }
};

/** A single-quoted PowerShell literal: the only escape is a doubled quote. */
const psQuote = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** The command the owner runs on the till PC when the browser cannot. */
export const powershellInitCommand = (post: ZraInitPost) =>
    `Invoke-RestMethod -Method Post -Uri ${psQuote(post.url)} -ContentType 'application/json' -Body ${psQuote(JSON.stringify(post.body))} | ConvertTo-Json -Depth 6 -Compress`;

/**
 * Read what the owner pasted back. Accepts the JSON as PowerShell prints it,
 * with or without stray text around it.
 */
export const parsePastedReply = (raw: string): VsdcReply | null => {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
        const parsed = JSON.parse(raw.slice(start, end + 1));
        return parsed && typeof parsed === 'object' && 'resultCd' in parsed ? parsed : null;
    } catch {
        return null;
    }
};
