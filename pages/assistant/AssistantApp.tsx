import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser } from '../../services/authService';
import { useTheme, THEME_PREFERENCE_ICON, THEME_PREFERENCE_LABEL } from '../../contexts/ThemeContext';
import { useAppSwitcher } from '../../contexts/AppSwitcherContext';
import type { User, Product, Sale, Customer, StoreSettings } from '../../types';
import { currencyFromSettings, greetingWord, type CurrencyContext } from './insights';
import {
  getAgentMonitor, SEVERITY_STYLE, type Finding, type MonitorReport,
} from '../../services/agentService';
import AssistantChat from './AssistantChat';
import StandaloneTopBar from '../../components/standalone/StandaloneTopBar';
import './assistant.css';
import SidebarBrand from '../../components/standalone/SidebarBrand';

/**
 * The Business Assistant, as a deterministic agent.
 *
 * The dashboard used to show three cards derived on the client from whatever
 * sales, product and customer rows the host had already loaded — a second
 * opinion, computed differently from anything the server would say, which is
 * how a shop ends up being told two things about one figure.
 *
 * It now shows the agent's own monitor sweep: every read-only rule run server
 * side against the shop's records, with the thresholds that shop has set. The
 * cards are findings, each one openable as the rule that produced it, so
 * "6 products are low" and the low-stock answer are the same arithmetic rather
 * than two approximations of it.
 */

type View = 'dashboard' | 'chat';

interface AssistantAppProps {
  /** Provided by the Dashboard shell (authenticated session). */
  user?: User | null;
  /** When true, the assistant isn't on the plan — show an upgrade gate. */
  locked?: boolean;
  /** Active section, derived from the route (/assistant vs /assistant/chat). */
  section?: View;
  /** Shared, already-loaded data from the host. Only the currency is read now;
   *  the figures come from the agent so client and server cannot disagree. */
  products?: Product[];
  sales?: Sale[];
  customers?: Customer[];
  storeSettings?: StoreSettings | null;
  onNavigate?: (section: View) => void;
  onExit?: () => void;
  onLogout?: () => void;
}

const DOMAIN_ICON: Record<string, string> = {
  inventory: 'inventory_2',
  sales: 'point_of_sale',
  finance: 'payments',
};

const ruleLabel = (rule: string): string =>
  rule.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

const AssistantApp: React.FC<AssistantAppProps> = ({
  user: userProp,
  locked = false,
  section,
  storeSettings,
  onNavigate,
  onExit,
}) => {
  const navigate = useNavigate();
  const { preference, cycleTheme } = useTheme();
  const { openAppSwitcher } = useAppSwitcher();

  const [user, setUser] = useState<User | null>(userProp ?? getCurrentUser());
  const [report, setReport] = useState<MonitorReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>(section ?? 'dashboard');
  const [dashInput, setDashInput] = useState('');
  const [pendingQuery, setPendingQuery] = useState<string | undefined>();
  const [pendingAction, setPendingAction] = useState<string | undefined>();
  const findingsRef = useRef<HTMLDivElement>(null);

  const currency: CurrencyContext = useMemo(
    () => currencyFromSettings(storeSettings ?? null),
    [storeSettings],
  );

  useEffect(() => {
    if (userProp) { setUser(userProp); return; }
    if (!getCurrentUser()) navigate('/login', { replace: true });
  }, [userProp, navigate]);

  // One source for every figure on this screen: the agent's own sweep.
  useEffect(() => {
    if (locked) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    getAgentMonitor()
      .then(r => { if (active) { setReport(r); setLoadError(null); } })
      .catch(e => {
        console.error('[assistant] monitor failed', e);
        if (active) setLoadError(e?.body?.message || e?.message || 'Could not run the checks.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [locked]);

  useEffect(() => {
    if (section && section !== view) setView(section);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  const firstName = useMemo(() => user?.name?.split(' ')[0] || '', [user]);
  const initial = (user?.name?.trim()?.[0] || 'S').toUpperCase();

  const setSection = (next: View) => {
    setView(next);
    onNavigate?.(next);
  };
  const openChat = (query?: string) => {
    setPendingAction(undefined);
    setPendingQuery(query);
    setSection('chat');
  };
  const openAction = (actionId: string) => {
    setPendingQuery(undefined);
    setPendingAction(actionId);
    setSection('chat');
  };
  const goHome = () => setSection('dashboard');

  const submitDashInput = (e: React.FormEvent) => {
    e.preventDefault();
    const q = dashInput.trim();
    if (!q) return;
    setDashInput('');
    openChat(q);
  };

  const goFindings = () => {
    setSection('dashboard');
    requestAnimationFrame(() => findingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const handleExit = () => (onExit ? onExit() : navigate('/'));

  if (!user) return null;

  if (locked) {
    return (
      <div className="sp-assistant h-full flex flex-col items-center justify-center text-center px-6 overflow-hidden">
        <div className="max-w-md sp-fade-in">
          <span className="material-symbols-outlined m3-text-primary" style={{ fontSize: 56 }}>rule_settings</span>
          <h1 className="text-2xl font-bold m3-text-on-surface mt-3 mb-1">Insights</h1>
          <span className="inline-block text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full m3-bg-secondary-fixed m3-text-secondary mb-4">Paid plan</span>
          <p className="m3-text-on-surface-variant mb-6 leading-relaxed">
            Ask about stock, sales and the money in plain words and get the same answer every time, straight from
            your records — low stock, expiring batches, till shortfalls, duplicate sales, overdue invoices — and let
            it draft the purchase orders.
          </p>
          <button
            onClick={() => navigate('/subscription')}
            className="w-full py-3 rounded-xl m3-bg-primary m3-text-on-primary font-semibold active:scale-95 transition hover:opacity-90"
          >
            Upgrade
          </button>
          <button
            onClick={handleExit}
            className="w-full py-3 mt-2 rounded-xl m3-text-on-surface-variant hover:m3-bg-surface-high font-semibold transition"
          >
            Back to app
          </button>
        </div>
      </div>
    );
  }

  const findings = report?.findings ?? [];
  const critical = report?.bySeverity.critical ?? 0;
  const warning = report?.bySeverity.warning ?? 0;
  const info = report?.bySeverity.info ?? 0;
  const failedRules = (report?.ran ?? []).filter(r => r.error);

  const summary = loadError
    ? loadError
    : findings.length === 0
      ? 'Nothing needs your attention: every check passed on your current records.'
      : `${findings.length} thing${findings.length === 1 ? '' : 's'} to look at — ${critical} critical, ${warning} worth a look, ${info} for information.`;

  return (
    <div className="sp-assistant h-full flex overflow-hidden">
      {/* Desktop sidebar rail */}
      <aside className="hidden md:flex flex-col w-60 flex-shrink-0 m3-bg-surface border-r m3-border-outline-variant">
        <SidebarBrand label="Insights" className="sp-brand--inset" />
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto sp-scroll">
          <RailItem icon="dashboard" label="Watchlist" active={view === 'dashboard'} onClick={goHome} />
          <RailItem icon="forum" label="Ask a question" active={view === 'chat'} onClick={() => openChat()} />
          <RailItem icon="rule" label="Findings" onClick={goFindings} />
        </nav>
        <div className="px-3 py-3 space-y-1 border-t m3-border-outline-variant flex-shrink-0">
          <RailItem icon="apps" label="SalePilot Apps" onClick={openAppSwitcher} />
          <RailItem icon={THEME_PREFERENCE_ICON[preference]} label={THEME_PREFERENCE_LABEL[preference]} onClick={cycleTheme} />
          <button
            onClick={() => navigate('/account')}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:m3-bg-surface-high transition mt-1"
            title="Profile"
          >
            <span className="w-9 h-9 rounded-full overflow-hidden border-2 m3-border-primary flex items-center justify-center m3-bg-primary-fixed m3-text-primary font-bold flex-shrink-0">
              {user.profilePicture ? <img src={user.profilePicture} alt={user.name} className="w-full h-full object-cover" /> : <span>{initial}</span>}
            </span>
            <span className="min-w-0 text-left">
              <span className="block text-sm font-semibold m3-text-on-surface truncate">{user.name}</span>
              <span className="block text-[11px] m3-text-on-surface-variant capitalize truncate">{user.role}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 min-h-0 flex flex-col">
        <StandaloneTopBar
          label="Insights"
          currentRoute="assistant"
          navItems={[
            { icon: 'dashboard', label: 'Watchlist', active: view === 'dashboard', onClick: goHome },
            { icon: 'forum', label: 'Ask', active: view === 'chat', onClick: () => openChat() },
            { icon: 'rule', label: 'Findings', active: false, onClick: goFindings },
          ]}
          onExit={handleExit}
          rightExtra={
            <button
              onClick={() => navigate('/account')}
              className="w-10 h-10 rounded-full overflow-hidden border-2 m3-border-primary flex items-center justify-center m3-bg-primary-fixed m3-text-primary font-bold"
              title="Profile"
            >
              {user.profilePicture ? (
                <img src={user.profilePicture} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <span>{initial}</span>
              )}
            </button>
          }
        />

        <div className="flex-1 min-h-0 flex flex-col">
          {view === 'chat' ? (
            <div className="flex-1 min-h-0">
              <AssistantChat
                userName={firstName}
                currency={currency}
                initialQuery={pendingQuery}
                onConsumedInitialQuery={() => setPendingQuery(undefined)}
                initialActionId={pendingAction}
                onConsumedInitialAction={() => setPendingAction(undefined)}
              />
            </div>
          ) : (
            <>
              <main className="flex-1 overflow-y-auto sp-scroll px-4 md:px-8 py-6 max-w-7xl mx-auto w-full">
                <section className="mb-6">
                  <h2 className="text-2xl md:text-[32px] font-bold m3-text-on-surface mb-1">
                    {greetingWord()}{firstName ? `, ${firstName}` : ''}.
                  </h2>
                  {loading ? (
                    <div className="h-5 w-3/4 rounded m3-bg-surface-high animate-pulse mt-2" />
                  ) : (
                    <p className={`text-base md:text-lg max-w-2xl leading-relaxed ${loadError ? 'm3-text-error' : 'm3-text-on-surface-variant'}`}>
                      {summary}
                    </p>
                  )}
                  {report && (
                    <p className="text-[11px] m3-text-outline mt-1">
                      {report.ran.length} checks run against your records · as of {new Date(report.asOf).toLocaleString()}
                    </p>
                  )}
                </section>

                {/* Severity strip */}
                {!loading && !loadError && (
                  <div className="grid grid-cols-3 gap-3 mb-6">
                    <Tally label="Critical" value={critical} tone="m3-text-error" icon="error" />
                    <Tally label="Worth a look" value={warning} tone="m3-text-tertiary" icon="warning" />
                    <Tally label="For information" value={info} tone="m3-text-on-surface-variant" icon="info" />
                  </div>
                )}

                {/* The findings themselves */}
                <div ref={findingsRef} className="mb-8">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-bold m3-text-on-surface">What the checks found</h3>
                    {report && report.byRule.length > 0 && (
                      <span className="text-[11px] m3-text-on-surface-variant">
                        {report.byRule.length} rule{report.byRule.length === 1 ? '' : 's'} with something to say
                      </span>
                    )}
                  </div>

                  {loading ? (
                    <div className="space-y-2">
                      {[0, 1, 2, 3].map(i => <div key={i} className="glass-card rounded-2xl h-20 animate-pulse" />)}
                    </div>
                  ) : findings.length === 0 && !loadError ? (
                    <div className="glass-card rounded-2xl p-6 text-center">
                      <span className="material-symbols-outlined m3-text-primary" style={{ fontSize: 36 }}>task_alt</span>
                      <p className="text-sm font-semibold m3-text-on-surface mt-2">Everything checks out</p>
                      <p className="text-[12.5px] m3-text-on-surface-variant mt-1">
                        No low stock, no expiring batches, no till shortfalls, no duplicate sales, nothing overdue.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {findings.slice(0, 12).map(f => (
                        <FindingRow key={f.key} finding={f} onOpen={openAction} />
                      ))}
                      {findings.length > 12 && (
                        <p className="text-[12px] m3-text-on-surface-variant px-1">
                          and {findings.length - 12} more — open a rule to see all of them.
                        </p>
                      )}
                    </div>
                  )}

                  {failedRules.length > 0 && (
                    <div className="mt-3 rounded-xl m3-bg-error-container px-3 py-2">
                      <p className="text-[11.5px] m3-text-error">
                        {failedRules.length} check{failedRules.length === 1 ? '' : 's'} could not run:{' '}
                        {failedRules.map(r => r.actionId).join(', ')}. The rest still ran.
                      </p>
                    </div>
                  )}
                </div>

                {/* Rule tally */}
                {report && report.byRule.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-6">
                    {report.byRule.map(r => (
                      <span key={r.rule} className="px-2.5 py-1 rounded-full m3-bg-surface-high text-[11.5px] m3-text-on-surface-variant">
                        {ruleLabel(r.rule)} · <strong className="m3-text-on-surface">{r.count}</strong>
                      </span>
                    ))}
                  </div>
                )}

                <button
                  onClick={() => openChat()}
                  className="relative w-full h-36 rounded-2xl overflow-hidden m3-bg-surface-high flex items-center justify-center group active:scale-[0.99] transition"
                >
                  <div className="text-center px-6">
                    <p className="text-sm font-semibold m3-text-primary mb-1">Ask the agent</p>
                    <p className="text-[12px] m3-text-on-surface-variant">
                      It answers from your records, the same way every time, and shows its working.
                    </p>
                  </div>
                </button>
              </main>

              {/* Composer */}
              <div className="flex-shrink-0 px-4 md:px-8 pb-2 max-w-4xl mx-auto w-full">
                <form
                  onSubmit={submitDashInput}
                  className="ai-input-glow flex items-center m3-bg-surface-lowest border m3-border-outline-variant rounded-full p-2 shadow-lg h-14 transition"
                >
                  <span className="material-symbols-outlined m3-text-primary pl-3 pr-2" style={{ fontSize: 22 }}>rule_settings</span>
                  <input
                    value={dashInput}
                    onChange={(e) => setDashInput(e.target.value)}
                    placeholder="What is low on stock? Is any till short?"
                    className="flex-1 bg-transparent border-none focus:ring-0 outline-none text-[15px] m3-text-on-surface m3-placeholder"
                  />
                  <button
                    type="submit"
                    className="w-10 h-10 flex items-center justify-center m3-bg-primary m3-text-on-primary rounded-full mr-0.5 hover:scale-105 transition active:scale-90"
                    title="Ask"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_upward</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const Tally: React.FC<{ label: string; value: number; tone: string; icon: string }> = ({ label, value, tone, icon }) => (
  <div className="glass-card rounded-2xl px-4 py-3">
    <div className="flex items-center gap-1.5">
      <span className={`material-symbols-outlined ${tone}`} style={{ fontSize: 16 }}>{icon}</span>
      <p className="text-[11px] m3-text-on-surface-variant truncate">{label}</p>
    </div>
    <p className={`text-2xl font-bold tabular-nums ${value > 0 ? tone : 'm3-text-on-surface-variant'}`}>{value}</p>
  </div>
);

const FindingRow: React.FC<{ finding: Finding; onOpen: (actionId: string) => void }> = ({ finding, onOpen }) => {
  const style = SEVERITY_STYLE[finding.severity];
  const target = finding.source ?? finding.suggests;
  return (
    <div className="glass-card rounded-2xl px-4 py-3 flex items-start gap-3 sp-fade-in">
      <span className={`material-symbols-outlined flex-shrink-0 ${style.className}`} style={{ fontSize: 20, marginTop: 1 }}>
        {style.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium m3-text-on-surface leading-snug">{finding.title}</p>
        <p className="text-[11px] m3-text-on-surface-variant mt-0.5">{ruleLabel(finding.rule)}</p>
      </div>
      {target && (
        <button
          onClick={() => onOpen(target)}
          className="flex-shrink-0 self-center px-3 py-1.5 rounded-lg m3-bg-surface-high m3-text-on-surface text-[11.5px] font-semibold active:scale-95 transition"
        >
          <span className="material-symbols-outlined align-middle mr-0.5" style={{ fontSize: 14 }}>
            {DOMAIN_ICON[target.split('.')[0]] ?? 'open_in_new'}
          </span>
          Open
        </button>
      )}
    </div>
  );
};

const RailItem: React.FC<{ icon: string; label: string; active?: boolean; onClick: () => void }> = ({
  icon,
  label,
  active = false,
  onClick,
}) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition active:scale-[0.98] ${
      active ? 'm3-bg-primary-fixed m3-text-primary' : 'm3-text-on-surface-variant hover:m3-bg-surface-high'
    }`}
  >
    <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{icon}</span>
    {label}
  </button>
);

export default AssistantApp;
