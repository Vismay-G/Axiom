import {
  BarChart3,
  GitCompare,
  Grid3X3,
  Maximize2,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useEffect, useState, type KeyboardEvent } from 'react';
import { useBackClose } from '../../hooks/useBackClose';
import type {
  AdvancedSensitivityConfig,
  AnalysisSubTab,
  AssetScenarioState,
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  TornadoShockMap,
  ValuationMethodology,
  WaccInputs,
} from '../../types/valuation';
import {
  createDefaultSensitivityConfig,
  SensitivityMatrixCard,
} from '../SensitivityMatrixCard';

const ReverseDcfPanel = lazy(() =>
  import('./ReverseDcfPanel').then((m) => ({ default: m.ReverseDcfPanel })),
);
const ScenarioAnalysisPanel = lazy(() =>
  import('./ScenarioAnalysisPanel').then((m) => ({
    default: m.ScenarioAnalysisPanel,
  })),
);
const TornadoChartPanel = lazy(() =>
  import('./TornadoChartPanel').then((m) => ({ default: m.TornadoChartPanel })),
);

interface AnalysisWorkbenchCardProps {
  sectionId?: string;
  activeSubTab: AnalysisSubTab;
  onSelectSubTab: (tab: AnalysisSubTab) => void;
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  methodology: ValuationMethodology;
  isEtf: boolean;
  scenarioState: AssetScenarioState;
  onChangeScenarioState: (next: AssetScenarioState) => void;
  sensitivityConfig: AdvancedSensitivityConfig;
  onChangeSensitivityConfig: (next: AdvancedSensitivityConfig) => void;
  onResetSensitivityConfig: () => void;
  tornadoShocks: TornadoShockMap;
  onChangeTornadoShocks: (next: TornadoShockMap) => void;
  onResetTornadoShocks: () => void;
  onApplyAssumptionsPatch: (patch: Partial<DcfAssumptions>) => void;
}

const TABS: Array<{
  id: AnalysisSubTab;
  label: string;
  icon: typeof TrendingUp;
}> = [
  { id: 'reverse_dcf', label: 'Reverse DCF', icon: TrendingUp },
  { id: 'scenarios', label: 'Scenarios', icon: GitCompare },
  { id: 'sensitivity', label: 'Sensitivity', icon: Grid3X3 },
  { id: 'tornado', label: 'Tornado', icon: BarChart3 },
];

export function AnalysisWorkbenchCard({
  sectionId = 'axiom-analysis-workbench',
  activeSubTab,
  onSelectSubTab,
  ticker,
  assumptions,
  waccInputs,
  overrides,
  methodology,
  isEtf,
  scenarioState,
  onChangeScenarioState,
  sensitivityConfig,
  onChangeSensitivityConfig,
  onResetSensitivityConfig,
  tornadoShocks,
  onChangeTornadoShocks,
  onResetTornadoShocks,
  onApplyAssumptionsPatch,
}: AnalysisWorkbenchCardProps) {
  const [expanded, setExpanded] = useState(false);

  useBackClose(expanded, () => setExpanded(false));

  useEffect(() => {
    if (!expanded || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const handleTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSelectSubTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelectSubTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  };

  const renderTabBar = (layoutPrefix: string) => (
    <div
      role="tablist"
      aria-label="Analysis tools"
      className="grid w-full grid-cols-2 gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 sm:inline-flex sm:w-auto sm:rounded-full"
    >
      {TABS.map((tab, idx) => {
        const Icon = tab.icon;
        const active = activeSubTab === tab.id;
        return (
          <button
            key={`${layoutPrefix}-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelectSubTab(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, idx)}
            className={`relative inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] sm:rounded-full ${
              active
                ? 'font-bold text-[var(--accent-solid-ink)]'
                : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {active ? (
              <motion.span
                layoutId={`${layoutPrefix}-pill`}
                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                className="absolute inset-0 rounded-lg bg-[var(--accent-solid-bg)] sm:rounded-full"
              />
            ) : null}
            <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  const renderActivePanel = (isExpandedView: boolean) => {
    if (isEtf) {
      return (
        <div className="axiom-subcard rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>ETF / Fund Guardrail Active</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
            {ticker.symbol} is classified as an ETF or Fund rather than an operating company or financial institution. Corporate Reverse DCF, Scenario DCF, Sensitivity, and Tornado cash-flow tools are disabled to prevent misleading valuation results.
          </p>
        </div>
      );
    }

    return (
      <Suspense
        fallback={
          <div className="axiom-subcard rounded-2xl p-8 text-center font-mono text-xs text-[var(--ink-muted)]">
            Loading analytical tool...
          </div>
        }
      >
        {activeSubTab === 'reverse_dcf' ? (
          <ReverseDcfPanel
            ticker={ticker}
            assumptions={assumptions}
            waccInputs={waccInputs}
            overrides={overrides}
            expanded={isExpandedView}
          />
        ) : activeSubTab === 'scenarios' ? (
          <ScenarioAnalysisPanel
            ticker={ticker}
            assumptions={assumptions}
            waccInputs={waccInputs}
            overrides={overrides}
            methodology={methodology}
            scenarioState={scenarioState}
            onChangeScenarioState={onChangeScenarioState}
            onApplyToMainValuation={onApplyAssumptionsPatch}
            expanded={isExpandedView}
          />
        ) : activeSubTab === 'sensitivity' ? (
          <SensitivityMatrixCard
            embedded
            expanded={isExpandedView}
            ticker={ticker}
            assumptions={assumptions}
            waccInputs={waccInputs}
            overrides={overrides}
            methodology={methodology}
            config={sensitivityConfig}
            onChangeConfig={onChangeSensitivityConfig}
            onResetConfig={onResetSensitivityConfig}
            onApplyCellToModel={onApplyAssumptionsPatch}
          />
        ) : (
          <TornadoChartPanel
            ticker={ticker}
            assumptions={assumptions}
            waccInputs={waccInputs}
            overrides={overrides}
            methodology={methodology}
            shocks={tornadoShocks}
            onChangeShocks={onChangeTornadoShocks}
            onResetShocks={onResetTornadoShocks}
            expanded={isExpandedView}
          />
        )}
      </Suspense>
    );
  };

  return (
    <>
      <section
        id={sectionId}
        className="axiom-card rounded-3xl p-4 sm:p-6"
      >
        {/* Clean Mockup Top Controls: [Reverse DCF | Scenarios | Sensitivity | Tornado]   [Expand ⛶] */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          {renderTabBar('analysis-workbench')}

          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Expand analytical workbench"
            title="Expand full-screen analytical workbench"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Expand</span>
          </button>
        </div>

        {renderActivePanel(false)}
      </section>

      {/* Distraction-Free Expanded Analytical Modal (92-95% Desktop, Full-Screen Mobile) */}
      <AnimatePresence>
        {expanded ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setExpanded(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-0 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Expanded ${ticker.symbol} Analytical Workbench`}
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 6 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                paddingTop: 'env(safe-area-inset-top, 0px)',
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              }}
              className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-panel)] shadow-2xl sm:h-[92vh] sm:w-[94vw] sm:max-w-[1620px] sm:rounded-3xl sm:border sm:border-[var(--border-strong)]"
            >
              {/* Modal Header */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-[var(--ink-muted)]">
                      {ticker.symbol} · {ticker.exchange}
                    </span>
                    <h2 className="truncate text-sm font-bold text-[var(--ink-primary)] sm:text-base">
                      {ticker.name} — Analytical Workbench
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  {renderTabBar('analysis-expanded')}
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    aria-label="Close expanded analytical workbench"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mx-auto max-w-[1380px]">
                  {renderActivePanel(true)}
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

export { createDefaultSensitivityConfig };
