import React from 'react';
import { useNavigate } from 'react-router-dom';
import '../../pages/assistant/assistant.css';
import StandaloneTopBar from './StandaloneTopBar';

interface StandaloneShellProps {
  title: string;
  /** Extra class on the root for app-specific scoped CSS (e.g. 'sp-audit'). */
  scopeClass?: string;
  /** Optional action buttons, opposite Back in the row under the bar. */
  headerActions?: React.ReactNode;
  onBack?: () => void;
  children: React.ReactNode;
}

/**
 * Shared chrome for the "simple" standalone apps (Audit, Notifications,
 * Profile, …): the shared top bar + scrollable content. Reuses the
 * Material-3 theme tokens/utilities from assistant.css (the root carries
 * `sp-assistant`), so every standalone app looks consistent with the
 * POS / Assistant theme.
 */
const StandaloneShell: React.FC<StandaloneShellProps> = ({
  title,
  scopeClass,
  headerActions,
  onBack,
  children,
}) => {
  const navigate = useNavigate();

  return (
    <div className={`sp-assistant ${scopeClass || ''} h-full flex flex-col overflow-hidden`}>
      <h1 className="sr-only">{title}</h1>
      <StandaloneTopBar label={title} />
      <div className="flex-shrink-0 flex items-center justify-between gap-2 px-2 md:px-6 pt-2">
        <button
          type="button"
          onClick={() => (onBack ? onBack() : navigate(-1))}
          className="inline-flex items-center gap-1 h-10 pl-2 pr-3 rounded-full text-sm font-semibold m3-text-on-surface-variant hover:m3-bg-surface-high transition active:scale-95"
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">arrow_back</span>
          Back
        </button>
        {headerActions}
      </div>

      {/* Content */}
      <main className="flex-1 min-h-0 overflow-y-auto sp-scroll">
        {children}
      </main>

    </div>
  );
};

export default StandaloneShell;
