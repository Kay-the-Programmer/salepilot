/**
 * The deterministic agent, client side.
 *
 * A thin, typed mirror of /api/agent. There is deliberately NO logic here: the
 * client does not decide what a sentence means, which thresholds apply, or
 * whether a manager is needed. Every one of those answers comes from the
 * server, because a rule a till can be talked out of is not a rule.
 *
 * What the client does own is presentation — and `offline` handling, since the
 * shared api client queues POSTs when the connection drops. Asking a question
 * is not something to replay twenty minutes later against different figures,
 * so every call here skips the queue and surfaces the outage instead.
 */
import { api } from './api';

export type AgentDomain = 'inventory' | 'sales' | 'finance';
export type AgentEffect = 'observe' | 'change' | 'authorized' | 'handoff';
export type Severity = 'critical' | 'warning' | 'info';

export type AgentStatus =
    | 'answered'
    | 'needs_confirmation'
    | 'needs_authorization'
    | 'needs_input'
    | 'handoff'
    | 'ambiguous'
    | 'unsupported'
    | 'offline';

export interface ParamSpec {
    name: string;
    type: 'days' | 'period' | 'amount' | 'quantity' | 'text' | 'id' | 'flag';
    required?: boolean;
    default?: string | number | boolean | null;
    label: string;
}

export interface Finding {
    key: string;
    rule: string;
    severity: Severity;
    title: string;
    facts: Record<string, string | number | null>;
    suggests?: string;
    suggestParams?: Record<string, unknown>;
    /** Which action produced it, on a monitor sweep. */
    source?: string;
}

export interface AgentTable {
    title: string;
    headers: string[];
    rows: (string | number | null)[][];
    note?: string;
}

export interface AgentMetric { label: string; value: string; raw?: number | null }

export interface PlannedChange {
    entity: string;
    operation: 'create' | 'update' | 'archive';
    id?: string;
    subject: string;
    fields: Record<string, [string | number | null, string | number | null]>;
}

export interface AgentPlan {
    actionId: string;
    params: Record<string, unknown>;
    headline: string;
    metrics: AgentMetric[];
    findings: Finding[];
    tables: AgentTable[];
    changes: PlannedChange[];
    basis: string[];
    requiresOverride?: { action: 'discount' | 'refund' | 'pay_out' | 'no_sale'; amount: number } | null;
    handoff?: { route: string; label: string; payload?: Record<string, unknown> } | null;
}

export interface AgentAnswer {
    runId: string;
    status: AgentStatus;
    action?: { id: string; title: string; domain: AgentDomain; effect: AgentEffect };
    plan?: AgentPlan;
    confirm?: { planId: string; planHash: string; expiresAt: string; prompt: string };
    choices?: { id: string; title: string; summary: string }[];
    suggestions?: { id: string; title: string; summary: string }[];
    needs?: ParamSpec[];
    trace: {
        utterance: string;
        matched: string | null;
        score: number;
        params: Record<string, unknown>;
        asOf: string;
    };
}

export interface AppliedResult {
    applied: number;
    ids: string[];
    headline: string;
    tables?: AgentTable[];
}

export interface AgentCatalogueEntry {
    id: string;
    domain: AgentDomain;
    title: string;
    summary: string;
    effect: AgentEffect;
    permission: string;
    params: ParamSpec[];
    monitor: boolean;
    example: string;
}

export interface AgentPolicy {
    expiryWarningDays: number;
    deadStockDays: number;
    duplicateSaleWindowSeconds: number;
    discountOutlierPercent: number;
    cashVarianceTolerance: number;
    cancellationCountThreshold: number;
    cancellationWindowDays: number;
    receivableGraceDays: number;
    stockAdjustmentValueLimit: number;
    staleSaleMinutes: number;
    maxRows: number;
}

export interface AgentCatalogue {
    actions: AgentCatalogueEntry[];
    policy: AgentPolicy;
    policyLabels: Record<keyof AgentPolicy, string>;
    policyDefaults: AgentPolicy;
    planTtlSeconds: number;
    currency: { symbol: string; code: string };
}

export interface MonitorReport {
    asOf: string;
    findings: Finding[];
    byRule: { rule: string; count: number }[];
    bySeverity: { critical: number; warning: number; info: number };
    ran: { actionId: string; findings: number; error?: string }[];
}

/** The server queued the request because the device is offline. */
const isOffline = (r: any): boolean => Boolean(r && r.offline);

const offlineAnswer = (utterance: string): AgentAnswer => ({
    runId: 'offline',
    status: 'offline',
    trace: { utterance, matched: null, score: 0, params: {}, asOf: new Date().toISOString() },
});

export const getAgentCatalogue = (): Promise<AgentCatalogue> =>
    api.get<AgentCatalogue>('/agent/catalogue');

export const askAgent = async (query: string): Promise<AgentAnswer> => {
    const r = await api.post<AgentAnswer>('/agent/ask', { query }, { skipQueue: true });
    return isOffline(r) ? offlineAnswer(query) : (r as AgentAnswer);
};

export const runAgentAction = async (
    actionId: string,
    params: Record<string, unknown> = {},
): Promise<AgentAnswer> => {
    const r = await api.post<AgentAnswer>(`/agent/actions/${encodeURIComponent(actionId)}/run`, { params }, { skipQueue: true });
    return isOffline(r) ? offlineAnswer(actionId) : (r as AgentAnswer);
};

/**
 * Apply a plan.
 *
 * The hash is passed back exactly as it was received. That is the whole point
 * of it: the server refuses a confirmation that quotes a plan other than the
 * one the shopkeeper read, so a tab left open all afternoon cannot apply
 * today's figures to yesterday's proposal.
 */
export const confirmAgentPlan = async (
    planId: string,
    planHash: string,
    overrideId?: string | null,
): Promise<{ runId: string; result: AppliedResult }> => {
    const r = await api.post<{ runId: string; result: AppliedResult }>(
        '/agent/confirm',
        { planId, planHash, overrideId: overrideId ?? null },
        { skipQueue: true },
    );
    if (isOffline(r)) throw new Error('You are offline — nothing was changed.');
    return r as { runId: string; result: AppliedResult };
};

export const getAgentMonitor = (): Promise<MonitorReport> =>
    api.get<MonitorReport>('/agent/monitor');

export const saveAgentPolicy = (policy: Partial<AgentPolicy>): Promise<{ policy: AgentPolicy; changed: string[] }> =>
    api.put<{ policy: AgentPolicy; changed: string[] }>('/agent/policy', policy) as any;

export interface AgentRun {
    id: string;
    userName: string | null;
    utterance: string | null;
    actionId: string | null;
    status: string;
    params: Record<string, unknown>;
    planHash: string | null;
    plan: AgentPlan | null;
    asOf: string;
    createdAt: string;
    appliedAt: string | null;
    appliedBy: string | null;
    overrideId: string | null;
    result: (AppliedResult & { authorizedBy?: string | null }) | null;
}

export const getAgentRuns = (limit = 25): Promise<AgentRun[]> =>
    api.get<AgentRun[]>(`/agent/runs?limit=${limit}`);

/** Colour and icon per severity, in one place so every surface agrees. */
export const SEVERITY_STYLE: Record<Severity, { icon: string; className: string; label: string }> = {
    critical: { icon: 'error', className: 'm3-text-error', label: 'Critical' },
    warning: { icon: 'warning', className: 'm3-text-tertiary', label: 'Warning' },
    info: { icon: 'info', className: 'm3-text-on-surface-variant', label: 'For information' },
};

export const EFFECT_STYLE: Record<AgentEffect, { label: string; hint: string }> = {
    observe: { label: 'Reads only', hint: 'Changes nothing.' },
    change: { label: 'Changes records', hint: 'Shown in full before anything is written.' },
    authorized: { label: 'Needs a manager', hint: "A manager's PIN is required." },
    handoff: { label: 'Hands over', hint: 'The agent prepares it; a person finishes it.' },
};
