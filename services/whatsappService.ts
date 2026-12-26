import { api } from './api';
import { WhatsAppConfig, WhatsAppConversation, WhatsAppMessage } from '../types';

/**
 * Lightweight, CRM-friendly view of the store's WhatsApp connection.
 * Analogous to {@link SmsConfig} — returns no secrets, just whether the
 * channel is usable. Backed by `GET /whatsapp/status`.
 */
export interface WhatsAppStatus {
    /** Server has Meta Cloud API credentials (access token + phone number id). */
    configured: boolean;
    /** Store owner has switched the integration on. */
    enabled: boolean;
    /** Store has the premium WhatsApp module unlocked. */
    entitled: boolean;
    /**
     * The store's own Meta app secret is saved. Sending does not need it;
     * RECEIVING does — without it the server cannot verify Meta's signature
     * and drops every incoming message.
     */
    appSecretSet?: boolean;
    /**
     * Why customers' replies are being dropped: no App Secret saved, or the
     * saved one is not the one Meta signs with. Null when they arrive; absent
     * from older servers.
     */
    inboundProblem?: 'no_secret' | 'wrong_secret' | null;
    /** The business number shown to customers (E.164), if known. */
    displayPhoneNumber?: string | null;
}

/** A template held by Meta for this shop. */
export interface MetaTemplate {
    name: string;
    language: string;
    status: string;
    category: string;
    body: string;
    /** How many {{n}} values it needs. */
    params: number;
    sendable: boolean;
    /** Why it cannot be sent, or null. */
    reason: string | null;
}

/** What to tell the shop when it can send but never hears back, or null. */
export const repliesProblem = (s: WhatsAppStatus | null): string | null => {
    if (!s?.configured || !s.enabled) return null;
    const why = s.inboundProblem === undefined ? (s.appSecretSet === false ? 'no_secret' : null) : s.inboundProblem;
    if (why === 'no_secret') return "Customers' replies can't reach you yet. You can send, but your App Secret isn't saved, so every reply is turned away.";
    if (why === 'wrong_secret') return "Customers' replies are being turned away. The App Secret you saved doesn't match your Meta app. Copy it again and save it.";
    return null;
};

/** Result of an outbound WhatsApp send (mirrors the Meta Cloud API response shape). */
export interface WhatsAppSendResponse {
    success: boolean;
    /** Conversation the message was filed under (created if it didn't exist). */
    conversationId?: string;
    /** WhatsApp's message id (`wamid.*`). */
    messageId?: string | null;
    status?: string;
    /** Present when the send was rejected (e.g. outside the 24h session window). */
    message?: string;
    code?: string;
}

/**
 * Frontend wrapper around the backend WhatsApp Business Cloud API endpoints.
 *
 * The backend mirrors the Meta "Jasper's Market" reference: it owns the access
 * token + webhook, sends via `POST /{phone_number_id}/messages`, and persists
 * conversations/messages so the CRM can show a two-way inbox. This service only
 * speaks to our own `/api/whatsapp/*` routes — credentials never reach the client.
 */
export const whatsappService = {
    /** Whether WhatsApp is connected, enabled and entitled for this store. */
    getStatus: () => api.get<WhatsAppStatus>('/whatsapp/status'),

    /** Full integration config (Settings screen). The access token is masked;
     *  a boolean `access_token_set` says whether one is already stored. */
    getConfig: () => api.get<WhatsAppConfig & { access_token_set?: boolean; app_secret_set?: boolean }>('/whatsapp/config'),

    /** Save the store's Cloud API credentials (PUT). Requires `messaging:manage`.
     *  A blank `access_token` keeps the stored one (write-only secret). */
    saveConfig: (config: Partial<WhatsAppConfig>) => api.put('/whatsapp/config', config),

    /**
     * Send a WhatsApp message to a customer by phone number. The backend locates
     * (or opens) the conversation, sends via the Cloud API and records it.
     * `skipQueue` makes an offline attempt fail fast rather than silently
     * queueing a time-sensitive message for later replay.
     */
    send: (payload: {
        to: string; message?: string; customerId?: string;
        /** An approved Meta template, in place of `message`. */
        template?: { name: string; language: string; params: string[] };
        /** An offer: the server refuses it without the customer's consent. */
        marketing?: boolean;
    }) =>
        api.post<WhatsAppSendResponse>('/whatsapp/send', payload, { skipQueue: true }),

    /**
     * Ask the server to check the saved credentials against Meta. Answers what
     * Meta says — connected as who, on which number, or why not.
     */
    test: () => api.get<{ ok: boolean; message: string; number?: string | null; name?: string | null; quality?: string | null; code?: number | null }>('/whatsapp/test'),

    /** The shop's templates at Meta, sendable ones first. */
    getTemplates: () => api.get<MetaTemplate[]>('/whatsapp/templates'),

    /** Send a new template to Meta for approval. */
    submitTemplate: (t: { name: string; body: string; category: 'UTILITY' | 'MARKETING'; language: string }) =>
        api.post<{ name: string; status: string }>('/whatsapp/templates', t, { skipQueue: true }),

    /** Conversations for the current store, most-recent first. */
    getConversations: () => api.get<WhatsAppConversation[]>('/whatsapp/conversations'),

    /** Messages within a conversation, oldest first. */
    getMessages: (conversationId: string) =>
        api.get<WhatsAppMessage[]>(`/whatsapp/conversations/${conversationId}/messages`),

    /** Reply inside an existing conversation (used by the inbox chat window). */
    /** Either free text, or an approved template (the only send WhatsApp
     *  delivers once 24h have passed since the customer last wrote). */
    reply: (payload: { conversationId: string; content?: string; template?: { name: string; language: string; params: string[] } }) =>
        api.post<WhatsAppSendResponse>('/whatsapp/send', payload, { skipQueue: true }),

    /** Recent WhatsApp messages for one customer (profile timeline). */
    getHistory: (customerId: string) =>
        api.get<WhatsAppMessage[]>(`/whatsapp/messages?customerId=${encodeURIComponent(customerId)}`),
};

export default whatsappService;
