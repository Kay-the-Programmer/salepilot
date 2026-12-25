import { api } from './api';
import { Customer, Sale } from '../types';

/** One entry in a customer's outreach timeline (email / SMS / WhatsApp). */
export interface OutreachEntry {
    id: string;
    channel: 'email' | 'sms' | 'whatsapp';
    to?: string | null;
    subject?: string | null;
    body?: string | null;
    status?: string | null;
    cost?: string | null;
    /** WhatsApp only — inbound entries are the customer's own replies. */
    direction?: 'inbound' | 'outbound';
    createdAt: string;
}

/** Per-customer figures over the shop's whole history, worked out by the server. */
export interface CustomerFigures {
    customers: { customerId: string; orderCount: number; totalSpend: number; firstPurchase: string | null; lastPurchase: string | null }[];
    pointsRedeemed: { customerId: string; points: number }[];
    /** Orders by known customers, this week first. */
    ordersByWeek: number[];
}

export interface CrmTask {
    id: string; customerId: string; customerName: string; customerPhone?: string | null;
    title: string; dueOn: string | null; assignedTo: string | null; assignedName: string | null;
    status: 'open' | 'done'; createdByName?: string | null; createdAt: string; doneAt?: string | null; doneByName?: string | null;
}

export interface Complaint {
    id: string; customerId: string | null; customerName: string; details: string; status: 'open' | 'resolved';
    resolution?: string | null; createdByName?: string | null; createdAt: string; resolvedAt?: string | null; resolvedByName?: string | null;
}

export interface TeamMember { id: string; name: string }

export interface DebtReminder {
    id: string; customerId?: string; customerName?: string; stage: 'upcoming' | 'due'; amount: number;
    channel: 'sms' | 'whatsapp'; status: 'sending' | 'sent' | 'failed'; error?: string | null; createdAt: string;
}

export interface ReminderSettings {
    enabled: boolean; channel: 'sms' | 'whatsapp';
    daysBefore: number; repeatDays: number; maxReminders: number; termsDays: number; sendHour: number;
    message: string; templateName: string; templateLang: string;
    /** Why nothing can be sent on this channel right now. */
    problem?: string | null;
}

export interface ReminderPreview {
    count: number; total: number; noPhone: number; paused: number; sampleText: string;
    customers: { customerId: string; name: string; amount: number; dueOn: string }[];
}

/** Everything the shop holds about one customer besides sales and messages. */
export interface CustomerProfile {
    bookings: { id: string; roomName: string; checkIn: string; checkOut: string; nights: number; status: string; rate: number }[];
    documents: { id: string; docType: string; number: string; status: string; issueDate: string; validUntil: string | null; total: number }[];
    orders: { id: string; kind: 'scan' | 'online' | 'bill'; label: string | null; status: string; total: number | null; placedAt: string }[];
    rewards: { id: string; code: string; label: string; discountPercent: number; issuedAt: string; expiresAt: string | null; redeemedAt: string | null; status: string }[];
    reminders: DebtReminder[];
    tasks: CrmTask[];
    complaints: Complaint[];
}

export interface EmailSendResult {
    success: boolean;
    id?: string;
    recipient?: string;
    subject?: string;
    message?: string;
}

/**
 * CRM-specific backend calls that aren't customer CRUD: emailing a customer and
 * reading their outreach history. Loyalty lives in
 * `components/crm/loyaltyService`, templates in `components/crm/whatsappTemplates`.
 */
export const crmService = {
    /**
     * Email a customer. The server resolves the address from the stored customer
     * record (so this can only reach the store's own customers), sends via the
     * platform transport and logs the attempt.
     */
    sendEmail: (payload: { customerId?: string; subject?: string; message: string }) =>
        api.post<EmailSendResult>('/crm/email', payload, { skipQueue: true }),

    /** Spend, orders and visits for every customer. The app's own sales list holds only the newest 1,000. */
    getCustomerFigures: () => api.get<CustomerFigures>('/crm/customer-figures'),

    /** One customer's own sales, however long ago. */
    getCustomerSales: (customerId: string) => api.get<Sale[]>(`/sales?customerId=${encodeURIComponent(customerId)}`),

    /** Bookings, quotes, orders, rewards, reminders, follow-ups and complaints. */
    getCustomerProfile: (customerId: string) => api.get<CustomerProfile>(`/crm/customers/${encodeURIComponent(customerId)}/profile`),
    updateCustomer: (customerId: string, patch: { tags?: string[]; debtRemindersPaused?: boolean }) =>
        api.patch<Customer>(`/crm/customers/${encodeURIComponent(customerId)}`, patch, { skipQueue: true }) as Promise<Customer>,

    getTeam: () => api.get<TeamMember[]>('/crm/team'),
    getTasks: (status: CrmTask['status']) => api.get<CrmTask[]>(`/crm/tasks?status=${status}`),
    createTask: (task: { customerId: string; title: string; dueOn: string | null; assignedTo: string | null }) =>
        api.post<CrmTask>('/crm/tasks', task, { skipQueue: true }) as Promise<CrmTask>,
    updateTask: (id: string, patch: { status: CrmTask['status'] }) => api.patch<CrmTask>(`/crm/tasks/${id}`, patch, { skipQueue: true }),
    deleteTask: (id: string) => api.delete(`/crm/tasks/${id}`, { skipQueue: true }),

    getComplaints: (status: Complaint['status']) => api.get<Complaint[]>(`/crm/complaints?status=${status}`),
    createComplaint: (c: { customerId: string; details: string }) => api.post<Complaint>('/crm/complaints', c, { skipQueue: true }) as Promise<Complaint>,
    updateComplaint: (id: string, patch: { status: Complaint['status']; resolution?: string }) =>
        api.patch<Complaint>(`/crm/complaints/${id}`, patch, { skipQueue: true }) as Promise<Complaint>,

    getReminders: () => api.get<DebtReminder[]>('/crm/debt-reminders'),
    getReminderSettings: () => api.get<ReminderSettings>('/crm/debt-reminders/settings'),
    saveReminderSettings: (s: ReminderSettings) => api.put<ReminderSettings>('/crm/debt-reminders/settings', s) as Promise<ReminderSettings>,
    previewReminders: (s: ReminderSettings) => api.post<ReminderPreview>('/crm/debt-reminders/preview', s, { skipQueue: true }) as Promise<ReminderPreview>,

    /** Email + SMS + WhatsApp history, newest first. */
    getOutreach: (customerId?: string) =>
        api.get<OutreachEntry[]>(`/crm/outreach${customerId ? `?customerId=${encodeURIComponent(customerId)}` : ''}`),
};

export default crmService;
