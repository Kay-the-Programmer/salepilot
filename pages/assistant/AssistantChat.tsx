import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  createPdf, drawPdfFooterAsync, drawPdfHeader, drawPdfTable, loadPdfStoreSettings,
  loadStoreLogo, pdfFileName, savePdf,
} from '../../utils/pdfDocument';
import { dbService } from '../../services/dbService';
import { authorizeOverride } from '../../services/overrides';
import {
  askAgent, confirmAgentPlan, getAgentCatalogue, runAgentAction,
  EFFECT_STYLE, SEVERITY_STYLE,
  type AgentAnswer, type AgentCatalogue, type AgentTable, type AppliedResult,
  type ParamSpec, type PlannedChange,
} from '../../services/agentService';
import type { CurrencyContext } from './insights';
import { greetingWord } from './insights';

/**
 * The assistant, as a deterministic agent.
 *
 * What changed, and why it matters to whoever reads this next: this surface
 * used to post a sentence to a language model with the shop's figures pasted
 * into a prompt, and render whatever markdown came back. The same question
 * could be answered three ways, a figure could be rounded or invented, and
 * nothing could be *done*.
 *
 * Now a question is routed by code to one of a fixed set of actions, the
 * figures are computed by SQL, and the reply is a typed result this file
 * renders — headline, metrics, findings, tables. There is no markdown parser
 * here any more because there is no prose to parse.
 *
 * Three pieces of the design show up directly in this UI:
 *
 *  - EVERY ANSWER SHOWS ITS WORKING. "How this was worked out" lists the rule
 *    and the thresholds used. An answer a shopkeeper cannot argue with is an
 *    answer they cannot trust.
 *  - A CHANGE IS A PROPOSAL FIRST. Anything that writes comes back as a table
 *    of before/after values and an Apply button, and applying quotes the
 *    plan's hash, so what gets written is what was read.
 *  - A NEAR-MISS IS A QUESTION. Ambiguity renders as buttons, not as a guess.
 */

interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  /** Set for a user turn, and for the opening greeting. */
  text?: string;
  answer?: AgentAnswer;
  applied?: AppliedResult;
  error?: string;
  timestamp: number;
}

interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  timestamp: number;
}

interface AssistantChatProps {
  userName?: string;
  currency: CurrencyContext;
  initialQuery?: string;
  onConsumedInitialQuery?: () => void;
  /** Pre-selected action to run on mount (from an insight card). */
  initialActionId?: string;
  onConsumedInitialAction?: () => void;
}

const nextId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const AssistantChat: React.FC<AssistantChatProps> = ({
  userName,
  currency,
  initialQuery,
  onConsumedInitialQuery,
  initialActionId,
  onConsumedInitialAction,
}) => {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [catalogue, setCatalogue] = useState<AgentCatalogue | null>(null);
  const [history, setHistory] = useState<Conversation[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showCatalogue, setShowCatalogue] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);
  const initialFired = useRef(false);

  const greeting = useMemo<ChatMessage>(() => ({
    id: 'greeting',
    role: 'agent',
    text: `${greetingWord()}${userName ? `, ${userName}` : ''}. Ask me about stock, sales or the money — I answer from your records, the same way every time, and I show my working.`,
    timestamp: Date.now(),
  }), [userName]);

  const loadHistory = useCallback(async () => {
    try {
      const saved = await dbService.getAll<Conversation>('aiHistory');
      setHistory(saved.sort((a, b) => b.timestamp - a.timestamp));
    } catch (e) {
      console.error('[agent] could not load history', e);
    }
  }, []);

  useEffect(() => {
    setMessages([greeting]);
    loadHistory();
    getAgentCatalogue()
      .then(setCatalogue)
      .catch(e => console.error('[agent] catalogue failed', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`; }
  }, [input]);

  const persist = useCallback(async (msgs: ChatMessage[], convId: string | null) => {
    const real = msgs.filter(m => m.id !== 'greeting');
    if (!real.length) return convId ?? undefined;
    try {
      const firstUser = real.find(m => m.role === 'user')?.text || 'Agent session';
      const id = convId || nextId();
      await dbService.put('aiHistory', {
        id,
        title: firstUser.slice(0, 40) + (firstUser.length > 40 ? '…' : ''),
        messages: msgs,
        timestamp: Date.now(),
      } satisfies Conversation);
      loadHistory();
      return id;
    } catch (e) {
      console.error('[agent] could not save conversation', e);
      return convId ?? undefined;
    }
  }, [loadHistory]);

  /** One place where an answer (however it was obtained) lands in the thread. */
  const appendAnswer = useCallback(async (userText: string | null, answer: AgentAnswer) => {
    setMessages(prev => {
      const withUser: ChatMessage[] = userText
        ? [...prev, { id: nextId(), role: 'user' as const, text: userText, timestamp: Date.now() }]
        : [...prev];
      const next = [...withUser, { id: nextId(), role: 'agent' as const, answer, timestamp: Date.now() }];
      void persist(next, conversationId).then(id => { if (id && !conversationId) setConversationId(id); });
      return next;
    });
  }, [conversationId, persist]);

  const appendError = useCallback((userText: string | null, error: string) => {
    setMessages(prev => [
      ...prev,
      ...(userText ? [{ id: nextId(), role: 'user' as const, text: userText, timestamp: Date.now() }] : []),
      { id: nextId(), role: 'agent' as const, error, timestamp: Date.now() },
    ]);
  }, []);

  const send = useCallback(async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || busy) return;
    setInput('');
    setBusy(true);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(8);
    try {
      const answer = await askAgent(text);
      await appendAnswer(text, answer);
    } catch (e: any) {
      appendError(text, errorText(e));
    } finally {
      setBusy(false);
    }
  }, [input, busy, appendAnswer, appendError]);

  const run = useCallback(async (actionId: string, params: Record<string, unknown> = {}, label?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const answer = await runAgentAction(actionId, params);
      await appendAnswer(label ?? null, answer);
    } catch (e: any) {
      appendError(label ?? null, errorText(e));
    } finally {
      setBusy(false);
    }
  }, [busy, appendAnswer, appendError]);

  const apply = useCallback(async (answer: AgentAnswer, overrideId?: string | null) => {
    if (!answer.confirm) return;
    setBusy(true);
    try {
      const { result } = await confirmAgentPlan(answer.confirm.planId, answer.confirm.planHash, overrideId);
      setMessages(prev => {
        const applied: ChatMessage = { id: nextId(), role: 'agent', applied: result, timestamp: Date.now() };
        // The proposal is spent: drop its buttons so it cannot be applied twice
        // from the same thread.
        const next: ChatMessage[] = [...prev, applied].map(m =>
          m.answer === answer
            ? { ...m, answer: { ...answer, confirm: undefined, status: 'answered' as const } }
            : m,
        );
        void persist(next, conversationId);
        return next;
      });
    } catch (e: any) {
      appendError(null, errorText(e));
    } finally {
      setBusy(false);
    }
  }, [appendError, conversationId, persist]);

  useEffect(() => {
    if (initialFired.current) return;
    if (initialActionId) {
      initialFired.current = true;
      void run(initialActionId);
      onConsumedInitialAction?.();
    } else if (initialQuery) {
      initialFired.current = true;
      void send(initialQuery);
      onConsumedInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, initialActionId]);

  /* ------------------------------ voice ------------------------------ */
  const startVoice = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      appendError(null, "Voice input isn't supported in this browser. Try Chrome on desktop or Android.");
      return;
    }
    const rec = new SR();
    recognitionRef.current = rec;
    rec.continuous = false;
    rec.interimResults = false;
    rec.onstart = () => setIsRecording(true);
    rec.onresult = (e: any) => { setInput(e.results[0][0].transcript); setIsRecording(false); };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);
    rec.start();
  };
  const stopVoice = () => { recognitionRef.current?.stop(); setIsRecording(false); };

  /* ----------------------------- history ----------------------------- */
  const newChat = () => {
    setMessages([greeting]);
    setConversationId(null);
    setShowHistory(false);
  };
  const openConversation = (conv: Conversation) => {
    setMessages(conv.messages);
    setConversationId(conv.id);
    setShowHistory(false);
  };
  const deleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      const store = await (dbService as any).getStore('aiHistory', 'readwrite');
      store.delete(id);
      loadHistory();
      if (conversationId === id) newChat();
    } catch (err) {
      console.error('[agent] could not delete conversation', err);
    }
  };

  const onlyGreeting = messages.length === 1 && messages[0].id === 'greeting';
  const starters = (catalogue?.actions ?? []).filter(a => a.monitor).slice(0, 6);

  return (
    <div className="flex flex-col h-full relative">
      {/* Sub-header */}
      <div className="flex-shrink-0 flex items-center justify-between px-4 py-3 m3-bg-surface border-b m3-border-outline-variant">
        <div className="flex items-center gap-2 min-w-0">
          <span className="material-symbols-outlined m3-text-primary" style={{ fontSize: 22 }}>rule_settings</span>
          <div className="leading-tight min-w-0">
            <p className="text-sm font-bold m3-text-on-surface truncate">Insights</p>
            <p className="text-[11px] m3-text-primary font-medium truncate">
              {catalogue ? `${catalogue.actions.length} actions · answers from your records` : 'Loading what it can do…'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => setShowCatalogue(s => !s)}
            className={`p-2 rounded-full transition active:scale-90 ${showCatalogue ? 'm3-bg-surface-high m3-text-primary' : 'm3-text-on-surface-variant hover:m3-bg-surface-high'}`}
            title="What it can do"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>list_alt</span>
          </button>
          <button
            onClick={() => setShowHistory(s => !s)}
            className={`p-2 rounded-full transition active:scale-90 ${showHistory ? 'm3-bg-surface-high m3-text-primary' : 'm3-text-on-surface-variant hover:m3-bg-surface-high'}`}
            title="History"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>history</span>
          </button>
          <button
            onClick={newChat}
            className="p-2 rounded-full m3-text-on-surface-variant hover:m3-bg-surface-high transition active:scale-90"
            title="New session"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>add_comment</span>
          </button>
        </div>
      </div>

      {showCatalogue && catalogue && (
        <CataloguePanel
          catalogue={catalogue}
          onClose={() => setShowCatalogue(false)}
          onPick={(id, title) => { setShowCatalogue(false); void run(id, {}, title); }}
        />
      )}

      {showHistory && (
        <div className="absolute inset-0 z-30 m3-bg flex flex-col sp-fade-in">
          <div className="flex items-center justify-between px-4 py-3 border-b m3-border-outline-variant">
            <p className="font-bold m3-text-on-surface">Sessions</p>
            <button onClick={() => setShowHistory(false)} className="p-2 rounded-full m3-text-on-surface-variant hover:m3-bg-surface-high">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>close</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto sp-scroll p-3 space-y-2">
            {history.length === 0 && (
              <p className="text-sm m3-text-on-surface-variant text-center mt-8">Nothing saved yet.</p>
            )}
            {history.map(conv => (
              <button
                key={conv.id}
                onClick={() => openConversation(conv)}
                className="w-full text-left p-3 rounded-xl m3-bg-surface-container hover:m3-bg-surface-high transition flex items-center justify-between gap-2 group"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium m3-text-on-surface truncate">{conv.title}</p>
                  <p className="text-[11px] m3-text-on-surface-variant">{new Date(conv.timestamp).toLocaleString()}</p>
                </div>
                <span
                  onClick={e => deleteConversation(e, conv.id)}
                  className="material-symbols-outlined m3-text-outline hover:m3-text-error opacity-0 group-hover:opacity-100 transition"
                  style={{ fontSize: 18 }}
                >
                  delete
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Thread */}
      <div className="flex-1 overflow-y-auto sp-scroll px-4 py-4">
        <div className="md:max-w-3xl md:mx-auto w-full space-y-4">
          {messages.map(m => (
            <div key={m.id} className={`flex sp-fade-in ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'user' ? (
                <div className="max-w-[88%] md:max-w-[75%] rounded-2xl rounded-br-md px-4 py-3 text-[13.5px] shadow-sm chat-bubble-user">
                  <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                </div>
              ) : (
                <div className="w-full max-w-full">
                  {m.text && (
                    <div className="chat-bubble-ai rounded-2xl rounded-bl-md px-4 py-3 text-[13.5px] shadow-sm max-w-[92%]">
                      <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                    </div>
                  )}
                  {m.error && (
                    <div className="rounded-2xl px-4 py-3 text-[13px] m3-bg-error-container m3-text-error shadow-sm max-w-[92%]">
                      {m.error}
                    </div>
                  )}
                  {m.applied && <AppliedCard result={m.applied} currency={currency} />}
                  {m.answer && (
                    <AnswerCard
                      answer={m.answer}
                      busy={busy}
                      onRun={(id, params, label) => void run(id, params, label)}
                      onApply={(overrideId) => void apply(m.answer!, overrideId)}
                      onNavigate={(route, payload) => navigate(withQuery(route, payload))}
                    />
                  )}
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="flex justify-start sp-fade-in">
              <div className="chat-bubble-ai rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full m3-bg-primary viz-bar" style={{ animationDelay: '0s' }} />
                <span className="w-2 h-2 rounded-full m3-bg-primary viz-bar" style={{ animationDelay: '0.15s' }} />
                <span className="w-2 h-2 rounded-full m3-bg-primary viz-bar" style={{ animationDelay: '0.3s' }} />
                <span className="text-[11px] m3-text-on-surface-variant ml-1">reading your records</span>
              </div>
            </div>
          )}

          {onlyGreeting && starters.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 sp-fade-in">
              {starters.map(a => (
                <button
                  key={a.id}
                  onClick={() => void run(a.id, {}, a.title)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-full m3-bg-surface-container hover:m3-bg-surface-high m3-text-on-surface text-[12.5px] font-medium transition active:scale-95"
                >
                  <span className="material-symbols-outlined m3-text-primary" style={{ fontSize: 16 }}>
                    {a.domain === 'inventory' ? 'inventory_2' : a.domain === 'sales' ? 'point_of_sale' : 'payments'}
                  </span>
                  {a.title}
                </button>
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="flex-shrink-0 px-3 pt-2 pb-3 m3-bg-surface border-t m3-border-outline-variant">
        <form
          onSubmit={e => { e.preventDefault(); void send(); }}
          className="ai-input-glow flex items-end gap-1 m3-bg-surface-lowest border m3-border-outline-variant rounded-3xl p-1.5 shadow-sm transition md:max-w-3xl md:mx-auto w-full"
        >
          <span className="material-symbols-outlined m3-text-primary pl-2 pb-2 self-end" style={{ fontSize: 22 }}>rule_settings</span>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
            rows={1}
            placeholder={isRecording ? 'Listening…' : 'What is low on stock? How much did we take today?'}
            className="flex-1 resize-none bg-transparent border-none focus:ring-0 outline-none py-2 px-1 text-[14px] m3-text-on-surface m3-placeholder max-h-[120px]"
          />
          <button
            type="button"
            onClick={isRecording ? stopVoice : startVoice}
            className={`w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-full transition active:scale-90 ${isRecording ? 'm3-bg-error-container m3-text-error animate-pulse' : 'm3-text-on-surface-variant hover:m3-bg-surface-high'}`}
            title={isRecording ? 'Stop' : 'Voice input'}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{isRecording ? 'stop' : 'mic'}</span>
          </button>
          <button
            type="submit"
            disabled={!input.trim() || busy}
            className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-full m3-bg-primary m3-text-on-primary disabled:opacity-40 transition active:scale-90"
            title="Ask"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_upward</span>
          </button>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================== */
/*                               the answer card                              */
/* ========================================================================== */

const AnswerCard: React.FC<{
  answer: AgentAnswer;
  busy: boolean;
  onRun: (actionId: string, params: Record<string, unknown>, label?: string) => void;
  onApply: (overrideId?: string | null) => void;
  onNavigate: (route: string, payload?: Record<string, unknown>) => void;
}> = ({ answer, busy, onRun, onApply, onNavigate }) => {
  const { plan, status, action } = answer;

  if (status === 'offline') {
    return (
      <Card>
        <p className="text-[13px] m3-text-on-surface">
          No connection, so I have no figures to answer with. Nothing was queued — a question answered twenty
          minutes late against different records is worse than no answer.
        </p>
      </Card>
    );
  }

  if (status === 'unsupported') {
    return (
      <Card>
        <Headline icon="help" text="I cannot do that one" />
        <p className="text-[13px] m3-text-on-surface-variant mt-1">
          I only do things I can do exactly, from your records. Here is what fits closest:
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          {(answer.suggestions ?? []).map(s => (
            <button
              key={s.id}
              disabled={busy}
              onClick={() => onRun(s.id, {}, s.title)}
              className="px-3 py-1.5 rounded-full m3-bg-surface-high m3-text-on-surface text-[12px] font-semibold active:scale-95 transition disabled:opacity-50"
              title={s.summary}
            >
              {s.title}
            </button>
          ))}
        </div>
      </Card>
    );
  }

  if (status === 'ambiguous') {
    return (
      <Card>
        <Headline icon="alt_route" text="That could mean two things" />
        <p className="text-[13px] m3-text-on-surface-variant mt-1">
          I will not guess between them. Which did you mean?
        </p>
        <div className="flex flex-col gap-2 mt-3">
          {(answer.choices ?? []).map(c => (
            <button
              key={c.id}
              disabled={busy}
              onClick={() => onRun(c.id, {}, c.title)}
              className="text-left px-3 py-2 rounded-xl m3-bg-surface-high hover:opacity-90 active:scale-[0.99] transition disabled:opacity-50"
            >
              <span className="block text-[13px] font-semibold m3-text-on-surface">{c.title}</span>
              <span className="block text-[11.5px] m3-text-on-surface-variant">{c.summary}</span>
            </button>
          ))}
        </div>
      </Card>
    );
  }

  if (status === 'needs_input' && action) {
    return (
      <Card>
        <Headline icon="edit_note" text={`${action.title} — I need one more thing`} />
        <ParamForm
          specs={answer.needs ?? []}
          busy={busy}
          onSubmit={params => onRun(action.id, { ...answer.trace.params, ...params }, undefined)}
        />
      </Card>
    );
  }

  if (!plan) return null;

  const needsManager = status === 'needs_authorization';
  const pending = status === 'needs_confirmation' || needsManager;

  return (
    <Card>
      <Headline icon={iconFor(answer)} text={plan.headline} />

      {action && (
        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          <span className="text-[10.5px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full m3-bg-surface-high m3-text-on-surface-variant">
            {action.title}
          </span>
          <span className="text-[10.5px] m3-text-on-surface-variant" title={EFFECT_STYLE[action.effect].hint}>
            {EFFECT_STYLE[action.effect].label}
          </span>
        </div>
      )}

      {plan.metrics.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
          {plan.metrics.map(m => (
            <div key={m.label} className="rounded-xl m3-bg-surface-high px-3 py-2">
              <p className="text-[10.5px] m3-text-on-surface-variant truncate" title={m.label}>{m.label}</p>
              <p className="text-[15px] font-bold m3-text-on-surface tabular-nums truncate">{m.value}</p>
            </div>
          ))}
        </div>
      )}

      {plan.findings.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {plan.findings.slice(0, 8).map(f => {
            const s = SEVERITY_STYLE[f.severity];
            return (
              <li key={f.key} className="flex items-start gap-2">
                <span className={`material-symbols-outlined flex-shrink-0 ${s.className}`} style={{ fontSize: 16, marginTop: 1 }}>
                  {s.icon}
                </span>
                <span className="text-[12.5px] m3-text-on-surface leading-snug">{f.title}</span>
              </li>
            );
          })}
          {plan.findings.length > 8 && (
            <li className="text-[11.5px] m3-text-on-surface-variant pl-6">
              and {plan.findings.length - 8} more — see the table below.
            </li>
          )}
        </ul>
      )}

      {plan.changes.length > 0 && <ChangeTable changes={plan.changes} />}

      {plan.tables.map(t => <ResultTable key={t.title} table={t} />)}

      {plan.handoff && (
        <button
          onClick={() => onNavigate(plan.handoff!.route, plan.handoff!.payload)}
          className="mt-3 w-full py-2.5 rounded-xl m3-bg-primary m3-text-on-primary text-[13px] font-semibold active:scale-[0.98] transition"
        >
          {plan.handoff.label}
        </button>
      )}

      {pending && answer.confirm && (
        <ConfirmBar
          prompt={answer.confirm.prompt}
          needsManager={needsManager}
          amount={plan.requiresOverride?.amount ?? 0}
          overrideAction={plan.requiresOverride?.action ?? 'pay_out'}
          busy={busy}
          onApply={onApply}
        />
      )}

      <Basis lines={plan.basis} trace={answer.trace} />
    </Card>
  );
};

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="glass-card rounded-2xl p-4 shadow-sm max-w-full">{children}</div>
);

const Headline: React.FC<{ icon: string; text: string }> = ({ icon, text }) => (
  <div className="flex items-start gap-2">
    <span className="material-symbols-outlined m3-text-primary flex-shrink-0" style={{ fontSize: 20, marginTop: 1 }}>{icon}</span>
    <p className="text-[14px] font-semibold m3-text-on-surface leading-snug">{text}</p>
  </div>
);

const iconFor = (answer: AgentAnswer): string => {
  if (answer.status === 'needs_authorization') return 'lock';
  if (answer.status === 'needs_confirmation') return 'fact_check';
  if (answer.status === 'handoff') return 'open_in_new';
  switch (answer.action?.domain) {
    case 'inventory': return 'inventory_2';
    case 'sales': return 'point_of_sale';
    case 'finance': return 'payments';
    default: return 'insights';
  }
};

/** Before and after, column by column. The whole of what Apply will write. */
const ChangeTable: React.FC<{ changes: PlannedChange[] }> = ({ changes }) => (
  <div className="mt-3 rounded-xl border m3-border-outline-variant overflow-hidden">
    <div className="px-3 py-2 m3-bg-surface-high flex items-center gap-1.5">
      <span className="material-symbols-outlined m3-text-tertiary" style={{ fontSize: 16 }}>edit</span>
      <p className="text-[11.5px] font-bold m3-text-on-surface">
        {changes.length === 1 ? 'This one record will change' : `These ${changes.length} records will change`}
      </p>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-[11.5px]">
        <thead>
          <tr className="m3-text-on-surface-variant text-left">
            <th className="px-3 py-1.5 font-semibold">What</th>
            <th className="px-3 py-1.5 font-semibold">Field</th>
            <th className="px-3 py-1.5 font-semibold">From</th>
            <th className="px-3 py-1.5 font-semibold">To</th>
          </tr>
        </thead>
        <tbody>
          {changes.slice(0, 40).flatMap(c =>
            Object.entries(c.fields).map(([field, [from, to]], i) => (
              <tr key={`${c.id ?? c.subject}-${field}`} className="border-t m3-border-outline-variant">
                <td className="px-3 py-1.5 m3-text-on-surface">{i === 0 ? `${c.operation} · ${c.subject}` : ''}</td>
                <td className="px-3 py-1.5 m3-text-on-surface-variant">{field}</td>
                <td className="px-3 py-1.5 m3-text-on-surface-variant tabular-nums">{from === null ? '—' : String(from)}</td>
                <td className="px-3 py-1.5 font-semibold m3-text-on-surface tabular-nums">{to === null ? '—' : String(to)}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
    {changes.length > 40 && (
      <p className="px-3 py-1.5 text-[11px] m3-text-on-surface-variant">and {changes.length - 40} more records.</p>
    )}
  </div>
);

const ResultTable: React.FC<{ table: AgentTable }> = ({ table }) => {
  const [open, setOpen] = useState(true);

  const downloadPdf = async () => {
    const settings = await loadPdfStoreSettings();
    const doc = createPdf();
    const startY = drawPdfHeader(doc, {
      title: table.title,
      settings,
      logo: await loadStoreLogo(settings),
      meta: ['Produced by the SalePilot business agent'],
    });
    drawPdfTable(doc, { startY, head: [table.headers], body: table.rows.map(r => r.map(c => (c === null ? '' : String(c)))) });
    await drawPdfFooterAsync(doc, settings);
    savePdf(doc, pdfFileName(table.title, settings));
  };

  const downloadExcel = () => {
    const ws = XLSX.utils.aoa_to_sheet([table.headers, ...table.rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `${table.title.replace(/\s+/g, '_')}.xlsx`);
  };

  return (
    <div className="mt-3 rounded-xl border m3-border-outline-variant overflow-hidden">
      <div className="px-3 py-2 m3-bg-surface-high flex items-center gap-2">
        <button onClick={() => setOpen(o => !o)} className="flex items-center gap-1.5 min-w-0 flex-1 text-left">
          <span className="material-symbols-outlined m3-text-on-surface-variant" style={{ fontSize: 16 }}>
            {open ? 'expand_less' : 'expand_more'}
          </span>
          <p className="text-[11.5px] font-bold m3-text-on-surface truncate">{table.title}</p>
          <span className="text-[10.5px] m3-text-on-surface-variant flex-shrink-0">{table.rows.length} rows</span>
        </button>
        <button onClick={() => { void downloadPdf(); }} className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg m3-bg-primary m3-text-on-primary active:scale-95 transition">PDF</button>
        <button onClick={downloadExcel} className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg m3-bg-surface-container m3-text-on-surface active:scale-95 transition">Excel</button>
      </div>
      {open && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="m3-text-on-surface-variant text-left">
                  {table.headers.map(h => <th key={h} className="px-3 py-1.5 font-semibold whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, i) => (
                  <tr key={i} className="border-t m3-border-outline-variant">
                    {row.map((cell, j) => (
                      <td key={j} className={`px-3 py-1.5 whitespace-nowrap ${j === 0 ? 'm3-text-on-surface font-medium' : 'm3-text-on-surface-variant tabular-nums'}`}>
                        {cell === null ? '—' : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table.note && <p className="px-3 py-1.5 text-[11px] m3-text-on-surface-variant border-t m3-border-outline-variant">{table.note}</p>}
        </>
      )}
    </div>
  );
};

/**
 * Apply, and the manager's PIN when one is needed.
 *
 * The PIN is exchanged for a single-use authorisation by the overrides
 * endpoint, and that authorisation id is what is sent with the confirmation —
 * the PIN itself never reaches the agent.
 */
const ConfirmBar: React.FC<{
  prompt: string;
  needsManager: boolean;
  amount: number;
  overrideAction: 'discount' | 'refund' | 'pay_out' | 'no_sale';
  busy: boolean;
  onApply: (overrideId?: string | null) => void;
}> = ({ prompt, needsManager, amount, overrideAction, busy, onApply }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return <p className="mt-3 text-[12px] m3-text-on-surface-variant">Left alone — nothing was changed.</p>;
  }

  const go = async () => {
    setError(null);
    if (!needsManager) { onApply(null); return; }
    if (!pin.trim()) { setError('Enter the manager PIN.'); return; }
    setWorking(true);
    try {
      const granted = await authorizeOverride({ action: overrideAction, amount, pin: pin.trim(), reason: prompt });
      setPin('');
      onApply(granted.id);
    } catch (e: any) {
      setError(e?.body?.message || e?.message || 'That PIN was not accepted.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl m3-bg-surface-high p-3">
      <p className="text-[12.5px] font-semibold m3-text-on-surface">{prompt}</p>
      {needsManager && (
        <div className="mt-2">
          <label className="block text-[11px] m3-text-on-surface-variant mb-1">Manager PIN</label>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
            className="w-full px-3 py-2 rounded-lg m3-bg-surface-lowest border m3-border-outline-variant text-[13px] m3-text-on-surface tracking-[0.3em] outline-none focus:m3-border-primary"
            placeholder="······"
          />
        </div>
      )}
      {error && <p className="mt-2 text-[11.5px] m3-text-error">{error}</p>}
      <div className="flex gap-2 mt-3">
        <button
          disabled={busy || working}
          onClick={() => { void go(); }}
          className="flex-1 py-2 rounded-lg m3-bg-primary m3-text-on-primary text-[12.5px] font-semibold active:scale-[0.98] transition disabled:opacity-50"
        >
          {working ? 'Checking…' : needsManager ? 'Approve and apply' : 'Apply'}
        </button>
        <button
          disabled={busy || working}
          onClick={() => setDismissed(true)}
          className="px-4 py-2 rounded-lg m3-bg-surface-container m3-text-on-surface text-[12.5px] font-semibold active:scale-[0.98] transition disabled:opacity-50"
        >
          Leave it
        </button>
      </div>
    </div>
  );
};

const AppliedCard: React.FC<{ result: AppliedResult; currency: CurrencyContext }> = ({ result }) => (
  <div className="glass-card rounded-2xl p-4 shadow-sm border-l-4 m3-border-primary">
    <div className="flex items-start gap-2">
      <span className="material-symbols-outlined m3-text-primary flex-shrink-0" style={{ fontSize: 20 }}>task_alt</span>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold m3-text-on-surface">{result.headline}</p>
        {result.ids.length > 0 && (
          <p className="text-[11px] m3-text-on-surface-variant mt-0.5 break-all">
            {result.ids.length === 1 ? 'Record: ' : 'Records: '}{result.ids.join(', ')}
          </p>
        )}
      </div>
    </div>
  </div>
);

/**
 * How this was worked out.
 *
 * Collapsed, but always there. It carries the rule, the thresholds and the
 * window the answer used, plus which action ran and how the sentence scored —
 * so a figure that looks wrong can be argued with instead of merely doubted.
 */
const Basis: React.FC<{ lines: string[]; trace: AgentAnswer['trace'] }> = ({ lines, trace }) => {
  const [open, setOpen] = useState(false);
  if (!lines.length && !trace.matched) return null;
  return (
    <div className="mt-3 pt-2 border-t m3-border-outline-variant">
      <button onClick={() => setOpen(o => !o)} className="flex items-center gap-1 text-[11px] font-semibold m3-text-on-surface-variant hover:m3-text-primary transition">
        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>{open ? 'expand_less' : 'expand_more'}</span>
        How this was worked out
      </button>
      {open && (
        <div className="mt-2 space-y-1">
          {lines.map((l, i) => (
            <p key={i} className="text-[11px] m3-text-on-surface-variant leading-relaxed">• {l}</p>
          ))}
          <p className="text-[10.5px] m3-text-outline pt-1 break-all">
            {trace.matched ? `Action ${trace.matched}` : 'No action matched'}
            {trace.score ? ` · match score ${trace.score}` : ''}
            {Object.keys(trace.params).length ? ` · ${JSON.stringify(trace.params)}` : ''}
            {` · as of ${new Date(trace.asOf).toLocaleString()}`}
          </p>
        </div>
      )}
    </div>
  );
};

/** Ask for exactly the parameters the server said were missing. Nothing more. */
const ParamForm: React.FC<{
  specs: ParamSpec[];
  busy: boolean;
  onSubmit: (params: Record<string, unknown>) => void;
}> = ({ specs, busy, onSubmit }) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const ready = specs.every(s => !s.required || (values[s.name] ?? '').trim());

  const coerce = (spec: ParamSpec, raw: string): unknown => {
    if (spec.type === 'days' || spec.type === 'quantity' || spec.type === 'amount') {
      const n = parseFloat(raw);
      return Number.isFinite(n) ? n : null;
    }
    if (spec.type === 'flag') return raw === 'true';
    return raw.trim();
  };

  return (
    <div className="mt-3 space-y-2">
      {specs.map(s => (
        <div key={s.name}>
          <label className="block text-[11px] m3-text-on-surface-variant mb-1">{s.label}</label>
          <input
            value={values[s.name] ?? ''}
            onChange={e => setValues(v => ({ ...v, [s.name]: e.target.value }))}
            inputMode={s.type === 'text' || s.type === 'id' ? 'text' : 'decimal'}
            className="w-full px-3 py-2 rounded-lg m3-bg-surface-lowest border m3-border-outline-variant text-[13px] m3-text-on-surface outline-none focus:m3-border-primary"
          />
        </div>
      ))}
      <button
        disabled={busy || !ready}
        onClick={() => onSubmit(Object.fromEntries(specs.map(s => [s.name, coerce(s, values[s.name] ?? '')])))}
        className="w-full py-2 rounded-lg m3-bg-primary m3-text-on-primary text-[12.5px] font-semibold active:scale-[0.98] transition disabled:opacity-50"
      >
        Continue
      </button>
    </div>
  );
};

/** Everything the agent can do, grouped, with what each one touches. */
const CataloguePanel: React.FC<{
  catalogue: AgentCatalogue;
  onClose: () => void;
  onPick: (actionId: string, title: string) => void;
}> = ({ catalogue, onClose, onPick }) => {
  const groups: { domain: 'inventory' | 'sales' | 'finance'; label: string }[] = [
    { domain: 'inventory', label: 'Stock' },
    { domain: 'sales', label: 'Sales' },
    { domain: 'finance', label: 'Money' },
  ];
  return (
    <div className="absolute inset-0 z-30 m3-bg flex flex-col sp-fade-in">
      <div className="flex items-center justify-between px-4 py-3 border-b m3-border-outline-variant">
        <div>
          <p className="font-bold m3-text-on-surface">What Insights can answer</p>
          <p className="text-[11px] m3-text-on-surface-variant">
            {catalogue.actions.length} actions, and nothing outside this list.
          </p>
        </div>
        <button onClick={onClose} className="p-2 rounded-full m3-text-on-surface-variant hover:m3-bg-surface-high">
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>close</span>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto sp-scroll p-3 space-y-4">
        {groups.map(g => {
          const rows = catalogue.actions.filter(a => a.domain === g.domain);
          if (!rows.length) return null;
          return (
            <section key={g.domain}>
              <h3 className="text-[11px] font-bold uppercase tracking-wide m3-text-on-surface-variant px-1 mb-1.5">{g.label}</h3>
              <div className="space-y-1.5">
                {rows.map(a => (
                  <button
                    key={a.id}
                    onClick={() => onPick(a.id, a.title)}
                    className="w-full text-left p-3 rounded-xl m3-bg-surface-container hover:m3-bg-surface-high transition active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold m3-text-on-surface flex-1 min-w-0 truncate">{a.title}</span>
                      <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                        a.effect === 'observe' ? 'm3-bg-surface-high m3-text-on-surface-variant'
                          : a.effect === 'handoff' ? 'm3-bg-secondary-fixed m3-text-secondary'
                            : 'm3-bg-tertiary-fixed m3-text-tertiary'
                      }`}>
                        {EFFECT_STYLE[a.effect].label}
                      </span>
                    </div>
                    <p className="text-[11.5px] m3-text-on-surface-variant mt-0.5">{a.summary}</p>
                    <p className="text-[10.5px] m3-text-outline mt-1">try: “{a.example}”</p>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------- helpers --------------------------------- */

const errorText = (e: any): string => {
  const status = e?.status;
  const message = e?.body?.message || e?.message;
  if (status === 402) return message || 'The business agent is part of a paid plan. Upgrade to switch it on.';
  if (status === 403) return message || 'You do not have permission for that.';
  if (status === 409) return message || 'That proposal has changed since you read it. Ask again for a fresh plan.';
  if (status === 410) return message || 'That plan is too old to apply. Ask again for current figures.';
  return message || 'Something went wrong. Try again.';
};

/** A handoff carries its payload in the query string the target screen reads. */
const withQuery = (route: string, payload?: Record<string, unknown>): string => {
  const entries = Object.entries(payload ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (!entries.length) return route;
  const qs = entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
  return `${route}?${qs}`;
};

export default AssistantChat;
