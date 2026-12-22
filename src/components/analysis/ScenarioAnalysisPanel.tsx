import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Info,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildDerivedScenario,
  createInitialScenarioState,
  evaluateScenarios,
  extractScenarioBase,
  scenarioToDcfPatch,
} from '../../engine/scenarios';
import { formatCompactScale, formatMoney } from '../../engine/valuation';
import type {
  AssetScenarioState,
  DcfAssumptions,
  ScenarioAssumptions,
  ScenarioId,
  ScheduleOverrides,
  TickerProfile,
  ValuationMethodology,
  WaccInputs,
} from '../../types/valuation';
import { ContextualNumericEditor } from '../shared/ContextualNumericEditor';
import { TermLabel } from '../TermPopover';

interface ScenarioAnalysisPanelProps {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  methodology: ValuationMethodology;
  scenarioState: AssetScenarioState;
  onChangeScenarioState: (next: AssetScenarioState) => void;
  onApplyToMainValuation: (patch: Partial<DcfAssumptions>) => void;
  expanded?: boolean;
}

type EditableScenarioField = keyof ScenarioAssumptions;

export function ScenarioAnalysisPanel({
  ticker,
  assumptions,
  waccInputs,
  overrides,
  methodology,
  scenarioState,
  onChangeScenarioState,
  onApplyToMainValuation,
  expanded = false,
}: ScenarioAnalysisPanelProps) {
  const [confirmApplyId, setConfirmApplyId] = useState<ScenarioId | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  // Contextual numeric editor target (assumption cell OR probability cell)
  const [activeEdit, setActiveEdit] = useState<
    | {
        kind: 'assumption';
        scenarioId: ScenarioId;
        field: EditableScenarioField;
        label: string;
        unit: '%' | 'x';
        anchorEl: HTMLElement | null;
      }
    | {
        kind: 'probability';
        scenarioId: ScenarioId;
        anchorEl: HTMLElement | null;
      }
    | null
  >(null);

  // Contextual ⋯ action menu beside Bear/Base/Bull header
  const [menuOpenFor, setMenuOpenFor] = useState<{
    id: ScenarioId;
    anchorEl: HTMLElement | null;
  } | null>(null);

  // Review scenario changes popover
  const [reviewScenarioId, setReviewScenarioId] = useState<ScenarioId | null>(null);

  const infoBtnRef = useRef<HTMLButtonElement | null>(null);

  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;
  const isBank = methodology === 'residual_income';

  const result = useMemo(
    () =>
      evaluateScenarios(
        ticker,
        assumptions,
        waccInputs,
        overrides,
        scenarioState,
      ),
    [ticker, assumptions, waccInputs, overrides, scenarioState],
  );

  const updateFieldNumeric = (
    id: ScenarioId,
    field: EditableScenarioField,
    val: number,
  ) => {
    onChangeScenarioState({
      ...scenarioState,
      [id]: {
        ...scenarioState[id],
        [field]: val,
      },
      customEdited: {
        ...scenarioState.customEdited,
        [id]: true,
      },
    });
  };

  const updateProbabilityNumeric = (id: ScenarioId, val: number) => {
    onChangeScenarioState({
      ...scenarioState,
      probabilities: {
        ...scenarioState.probabilities,
        [id]: val,
      },
    });
  };

  const getDefaultScenarioModel = (id: ScenarioId): ScenarioAssumptions => {
    const freshBase = extractScenarioBase(assumptions, waccInputs, methodology);
    return id === 'base'
      ? freshBase
      : buildDerivedScenario(scenarioState.base, id, methodology);
  };

  const handleResetField = (id: ScenarioId, field: EditableScenarioField) => {
    const defaultModel = getDefaultScenarioModel(id);
    onChangeScenarioState({
      ...scenarioState,
      [id]: {
        ...scenarioState[id],
        [field]: defaultModel[field],
      },
    });
  };

  const handleResetScenario = (id: ScenarioId) => {
    const freshBase = extractScenarioBase(assumptions, waccInputs, methodology);
    const nextVal =
      id === 'base'
        ? freshBase
        : buildDerivedScenario(scenarioState.base, id, methodology);
    const defaultProb = id === 'base' ? 50 : 25;
    onChangeScenarioState({
      ...scenarioState,
      [id]: nextVal,
      probabilities: {
        ...scenarioState.probabilities,
        [id]: defaultProb,
      },
      syncedBaseSnapshot:
        id === 'base' ? freshBase : scenarioState.syncedBaseSnapshot,
      customEdited: {
        ...scenarioState.customEdited,
        [id]: false,
      },
    });
    setMenuOpenFor(null);
  };

  const handleResetAll = () => {
    setConfirmApplyId(null);
    setMenuOpenFor(null);
    onChangeScenarioState(
      createInitialScenarioState(assumptions, waccInputs, methodology),
    );
  };

  const handleResyncBase = () => {
    const freshBase = extractScenarioBase(assumptions, waccInputs, methodology);
    onChangeScenarioState({
      ...scenarioState,
      base: freshBase,
      bear: scenarioState.customEdited.bear
        ? scenarioState.bear
        : buildDerivedScenario(freshBase, 'bear', methodology),
      bull: scenarioState.customEdited.bull
        ? scenarioState.bull
        : buildDerivedScenario(freshBase, 'bull', methodology),
      syncedBaseSnapshot: freshBase,
      customEdited: {
        ...scenarioState.customEdited,
        base: false,
      },
    });
  };

  const handleCopyBaseInto = (targetId: Exclude<ScenarioId, 'base'>) => {
    onChangeScenarioState({
      ...scenarioState,
      [targetId]: { ...scenarioState.base },
      customEdited: {
        ...scenarioState.customEdited,
        [targetId]: true,
      },
    });
    setMenuOpenFor(null);
  };

  const handleConfirmApply = (id: ScenarioId) => {
    const sc = scenarioState[id];
    onApplyToMainValuation(scenarioToDcfPatch(sc));
    setConfirmApplyId(null);
    setAppliedBanner(
      `${result.outcomes[id].label} assumptions applied to the main valuation.`,
    );
    window.setTimeout(() => setAppliedBanner(null), 3500);
  };

  const editableRows: Array<{
    key: EditableScenarioField;
    label: string;
    unit: '%' | 'x';
    min: number;
    max: number;
  }> = isBank
    ? [
        { key: 'roe', label: 'Return on equity', unit: '%', min: 1, max: 60 },
        { key: 'retentionRatio', label: 'Retention ratio', unit: '%', min: 0, max: 100 },
        { key: 'wacc', label: 'Cost of equity', unit: '%', min: 3, max: 35 },
        assumptions.terminalMethod === 'multiple'
          ? { key: 'exitMultiple', label: 'Exit P/B multiple', unit: 'x', min: 0.3, max: 15 }
          : { key: 'terminalGrowth', label: 'Terminal growth', unit: '%', min: 0, max: 12 },
        { key: 'taxRate', label: 'Effective tax rate', unit: '%', min: 0, max: 50 },
      ]
    : [
        { key: 'revenueGrowth', label: 'Revenue growth', unit: '%', min: -25, max: 60 },
        { key: 'ebitMargin', label: 'Operating margin', unit: '%', min: 0, max: 75 },
        { key: 'wacc', label: 'WACC', unit: '%', min: 3, max: 35 },
        assumptions.terminalMethod === 'multiple'
          ? { key: 'exitMultiple', label: 'Exit EV/EBITDA', unit: 'x', min: 2, max: 60 }
          : { key: 'terminalGrowth', label: 'Terminal growth', unit: '%', min: 0, max: 12 },
        { key: 'taxRate', label: 'Tax rate', unit: '%', min: 0, max: 55 },
        { key: 'capexPctRev', label: 'CapEx / Revenue', unit: '%', min: 0, max: 50 },
      ];

  const anyCustomEdited =
    scenarioState.customEdited.bear ||
    scenarioState.customEdited.base ||
    scenarioState.customEdited.bull;

  // Floating menu & info popovers
  const { refs: menuRefs, floatingStyles: menuStyles } = useFloating({
    open: menuOpenFor !== null,
    elements: { reference: menuOpenFor?.anchorEl ?? null },
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 12 })],
  });

  const { refs: infoRefs, floatingStyles: infoStyles } = useFloating({
    open: infoOpen,
    elements: { reference: infoBtnRef.current },
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip(), shift({ padding: 12 })],
  });

  useEffect(() => {
    if (!menuOpenFor && !infoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpenFor(null);
        setInfoOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuOpenFor &&
        menuRefs.floating.current &&
        !menuRefs.floating.current.contains(target) &&
        (!menuOpenFor.anchorEl || !menuOpenFor.anchorEl.contains(target))
      ) {
        setMenuOpenFor(null);
      }
      if (
        infoOpen &&
        infoRefs.floating.current &&
        !infoRefs.floating.current.contains(target) &&
        (!infoBtnRef.current || !infoBtnRef.current.contains(target))
      ) {
        setInfoOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpenFor, infoOpen, menuRefs.floating, infoRefs.floating]);

  // Horizontal Valuation Range Chart geometry
  const chartMinMax = useMemo(() => {
    const vals: number[] = [ticker.spotPrice];
    result.ordered.forEach((o) => {
      if (o.isValid) vals.push(o.fairValuePerShare);
    });
    if (result.weightedFairValue !== null) vals.push(result.weightedFairValue);
    const positiveVals = vals.filter((v) => Number.isFinite(v) && v >= 0);
    const rawMin = positiveVals.length > 0 ? Math.min(...positiveVals) : 0;
    const rawMax = positiveVals.length > 0 ? Math.max(...positiveVals) : 100;
    const span = Math.max(1, rawMax - rawMin);
    const min = Math.max(0, rawMin - span * 0.14);
    const max = rawMax + span * 0.14;
    return { min, max, span: Math.max(1, max - min) };
  }, [result, ticker.spotPrice]);

  const mapPct = (val: number) =>
    Math.min(
      96,
      Math.max(4, ((val - chartMinMax.min) / chartMinMax.span) * 100),
    );

  const bearOutcome = result.outcomes.bear;
  const baseOutcome = result.outcomes.base;
  const bullOutcome = result.outcomes.bull;

  const spanLow = Math.min(
    bearOutcome.isValid ? bearOutcome.fairValuePerShare : baseOutcome.fairValuePerShare,
    bullOutcome.isValid ? bullOutcome.fairValuePerShare : baseOutcome.fairValuePerShare,
  );
  const spanHigh = Math.max(
    bearOutcome.isValid ? bearOutcome.fairValuePerShare : baseOutcome.fairValuePerShare,
    bullOutcome.isValid ? bullOutcome.fairValuePerShare : baseOutcome.fairValuePerShare,
  );

  const rangeLeftPct = mapPct(spanLow);
  const rangeRightPct = mapPct(spanHigh);
  const spotPct = mapPct(ticker.spotPrice);
  const weightedPct =
    result.weightedFairValue !== null ? mapPct(result.weightedFairValue) : null;

  // Compute collision-free top/bottom placements for direct marker labels
  const positionedLabels = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      valFormatted: string;
      pct: number;
      color?: string;
    }> = [];
    if (bearOutcome.isValid) {
      items.push({
        id: 'bear',
        label: 'Bear',
        valFormatted: formatMoney(bearOutcome.fairValuePerShare, sym, 0),
        pct: mapPct(bearOutcome.fairValuePerShare),
        color: 'var(--neg-ink)',
      });
    }
    if (baseOutcome.isValid) {
      items.push({
        id: 'base',
        label: 'Base',
        valFormatted: formatMoney(baseOutcome.fairValuePerShare, sym, 0),
        pct: mapPct(baseOutcome.fairValuePerShare),
        color: 'var(--ink-primary)',
      });
    }
    if (bullOutcome.isValid) {
      items.push({
        id: 'bull',
        label: 'Bull',
        valFormatted: formatMoney(bullOutcome.fairValuePerShare, sym, 0),
        pct: mapPct(bullOutcome.fairValuePerShare),
        color: 'var(--pos-ink)',
      });
    }
    items.push({
      id: 'spot',
      label: 'Spot',
      valFormatted: formatMoney(ticker.spotPrice, sym, 0),
      pct: spotPct,
      color: 'var(--ink-muted)',
    });

    items.sort((a, b) => a.pct - b.pct);
    return items.map((item, idx) => ({
      ...item,
      lane: idx % 2 === 0 ? ('top' as const) : ('bottom' as const),
    }));
  }, [bearOutcome, baseOutcome, bullOutcome, ticker.spotPrice, spotPct, sym]);

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[22px]">
            <TermLabel term="Scenario Analysis">Scenario analysis</TermLabel>
          </h3>
          <button
            ref={infoBtnRef}
            type="button"
            onClick={() => setInfoOpen((prev) => !prev)}
            aria-label="Scenario methodology disclosure"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <Info className="h-4 w-4" />
          </button>
          {anyCustomEdited ? (
            <span className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
              Customised
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleResetAll}
          aria-label="Reset all scenarios"
          title="Reset all scenarios to defaults"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Contextual Methodology Disclosure Popover */}
      {infoOpen ? (
        <FloatingPortal>
          <div
            ref={infoRefs.setFloating}
            role="dialog"
            aria-label="Scenario methodology note"
            style={infoStyles}
            className="z-[70] w-[320px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 text-xs leading-relaxed text-[var(--ink-secondary)] shadow-xl"
          >
            <p className="font-semibold text-[var(--ink-primary)]">
              Illustrative model-derived bounds
            </p>
            <p className="mt-1">
              Bear and Bull starting offsets are deterministic spreads around your Base Case assumptions — not Wall Street analyst consensus. Every scenario runs independently through the full {isBank ? 'Residual Income' : 'FCFF'} engine.
            </p>
          </div>
        </FloatingPortal>
      ) : null}

      {/* Base Out-of-Sync Banner */}
      {result.baseOutOfSync ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--ink-primary)]">
            <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
            <span>
              Main model assumptions changed. Resync Base Case without losing your custom Bear/Bull edits.
            </span>
          </div>
          <button
            type="button"
            onClick={handleResyncBase}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-solid-bg)] px-3 font-mono text-[11px] font-semibold text-[var(--accent-solid-ink)]"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Resync Base</span>
          </button>
        </div>
      ) : null}

      {result.overrideDisclosure ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <span>{result.overrideDisclosure}</span>
        </div>
      ) : null}

      {appliedBanner ? (
        <div
          className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: 'var(--pos-bg)',
            borderColor: 'var(--pos-border)',
            color: 'var(--pos-ink)',
          }}
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{appliedBanner}</span>
        </div>
      ) : null}

      {/* Primary Financial Metrics Strip (Borderless Horizontal with Dividers) */}
      <div className="grid grid-cols-2 gap-4 border-y border-[var(--border-divider)] py-4 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[var(--border-divider)]">
        <div className="sm:pr-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">
            <TermLabel term="Probability-Weighted Fair Value">
              Weighted value
            </TermLabel>
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tracking-tight text-[var(--ink-primary)] tabular-nums">
            {result.weightedFairValue !== null
              ? formatMoney(result.weightedFairValue, sym)
              : 'Invalid'}
          </div>
        </div>

        <div className="sm:px-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">
            Market price
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tracking-tight text-[var(--ink-primary)] tabular-nums">
            {formatMoney(ticker.spotPrice, sym)}
          </div>
        </div>

        <div className="sm:px-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">
            Expected upside
          </div>
          <div
            className="mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums"
            style={{
              color:
                result.expectedUpsidePct === null
                  ? 'var(--ink-muted)'
                  : result.expectedUpsidePct >= 0
                    ? 'var(--pos-ink)'
                    : 'var(--neg-ink)',
            }}
          >
            {result.expectedUpsidePct !== null
              ? `${result.expectedUpsidePct >= 0 ? '+' : '−'}${Math.abs(result.expectedUpsidePct).toFixed(1)}%`
              : 'N/A'}
          </div>
        </div>

        <div className="sm:pl-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">
            Valuation range
          </div>
          <div className="mt-1 whitespace-nowrap font-mono text-lg font-semibold text-[var(--ink-primary)] tabular-nums sm:text-xl">
            {formatMoney(result.minFairValue, sym, 0)} –{' '}
            {formatMoney(result.maxFairValue, sym, 0)}
          </div>
        </div>
      </div>

      {/* Probability Sum Validation Warning */}
      {!result.isProbabilityValid ? (
        <div
          className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--neg-bg)',
            borderColor: 'var(--neg-border)',
            color: 'var(--neg-ink)',
          }}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Scenario probabilities currently total{' '}
            <strong>{result.probabilitySum.toFixed(0)}%</strong>. Adjust Bear, Base, and Bull probabilities to total exactly <strong>100%</strong> to compute a valid weighted valuation.
          </span>
        </div>
      ) : null}

      {/* Clean Slim Horizontal Valuation Range */}
      <div className="py-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
          <span className="font-medium">Valuation range</span>
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--neg-color)' }}
              />
              Bear
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--ink-primary)]" />
              Base
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--pos-color)' }}
              />
              Bull
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-0 border-l-2 border-dashed border-[var(--ink-muted)]" />
              Spot
            </span>
            {weightedPct !== null ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rotate-45 bg-[var(--accent-solid-bg)]" />
                Weighted
              </span>
            ) : null}
          </div>
        </div>

        <div
          className={`relative hidden sm:block ${expanded ? 'my-11' : 'my-10'}`}
          role="img"
          aria-label={`Scenario valuation range from ${formatMoney(result.minFairValue, sym)} to ${formatMoney(result.maxFairValue, sym)} versus market price ${formatMoney(ticker.spotPrice, sym)}`}
        >
          {/* Direct Marker Labels Staggered Top / Bottom */}
          {positionedLabels.map((lbl) => (
            <div
              key={lbl.id}
              style={{ left: `${lbl.pct}%` }}
              className={`pointer-events-none absolute -translate-x-1/2 whitespace-nowrap font-mono text-[11px] leading-tight ${
                lbl.lane === 'top' ? '-top-8 text-center' : 'top-5 text-center'
              }`}
            >
              <div style={{ color: lbl.color }}>{lbl.label}</div>
              <div className="font-semibold text-[var(--ink-primary)]">
                {lbl.valFormatted}
              </div>
            </div>
          ))}

          {/* Slim Track */}
          <div className="relative h-2 w-full rounded-full bg-[var(--bg-surface-2)]">
            <div
              className="absolute top-0 h-full rounded-full bg-[var(--ink-muted)]/35"
              style={{
                left: `${rangeLeftPct}%`,
                width: `${Math.max(4, rangeRightPct - rangeLeftPct)}%`,
              }}
            />

            {/* Market Spot Dashed Line */}
            <div
              title={`Market Price: ${formatMoney(ticker.spotPrice, sym)}`}
              className="absolute -bottom-2 -top-2 z-10 w-0 border-l-2 border-dashed border-[var(--ink-muted)]"
              style={{ left: `${spotPct}%` }}
            />

            {/* Bear Marker */}
            {bearOutcome.isValid ? (
              <div
                title={`Bear Case: ${formatMoney(bearOutcome.fairValuePerShare, sym)}`}
                className="absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-canvas)]"
                style={{
                  left: `${mapPct(bearOutcome.fairValuePerShare)}%`,
                  backgroundColor: 'var(--neg-color)',
                }}
              />
            ) : null}

            {/* Base Marker */}
            {baseOutcome.isValid ? (
              <div
                title={`Base Case: ${formatMoney(baseOutcome.fairValuePerShare, sym)}`}
                className="absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--ink-primary)]"
                style={{ left: `${mapPct(baseOutcome.fairValuePerShare)}%` }}
              />
            ) : null}

            {/* Bull Marker */}
            {bullOutcome.isValid ? (
              <div
                title={`Bull Case: ${formatMoney(bullOutcome.fairValuePerShare, sym)}`}
                className="absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-canvas)]"
                style={{
                  left: `${mapPct(bullOutcome.fairValuePerShare)}%`,
                  backgroundColor: 'var(--pos-color)',
                }}
              />
            ) : null}

            {/* Weighted Diamond Marker */}
            {weightedPct !== null && result.weightedFairValue !== null ? (
              <div
                title={`Weighted Value: ${formatMoney(result.weightedFairValue, sym)}`}
                className="absolute top-1/2 z-30 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border-2 border-[var(--bg-canvas)] bg-[var(--accent-solid-bg)]"
                style={{ left: `${weightedPct}%` }}
              />
            ) : null}
          </div>
        </div>

        {/* Mobile Compact Readout */}
        <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs sm:hidden">
          <div className="flex items-center justify-between py-1">
            <span style={{ color: 'var(--neg-ink)' }}>Bear</span>
            <strong className="text-[var(--ink-primary)]">
              {bearOutcome.isValid
                ? formatMoney(bearOutcome.fairValuePerShare, sym, 0)
                : 'N/A'}
            </strong>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-[var(--ink-secondary)]">Base</span>
            <strong className="text-[var(--ink-primary)]">
              {baseOutcome.isValid
                ? formatMoney(baseOutcome.fairValuePerShare, sym, 0)
                : 'N/A'}
            </strong>
          </div>
          <div className="flex items-center justify-between py-1">
            <span style={{ color: 'var(--pos-ink)' }}>Bull</span>
            <strong className="text-[var(--ink-primary)]">
              {bullOutcome.isValid
                ? formatMoney(bullOutcome.fairValuePerShare, sym, 0)
                : 'N/A'}
            </strong>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-[var(--ink-muted)]">Spot</span>
            <strong className="text-[var(--ink-primary)]">
              {formatMoney(ticker.spotPrice, sym, 0)}
            </strong>
          </div>
        </div>
      </div>

      {/* Inline Apply Confirmation Banner */}
      {confirmApplyId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
          <span className="font-medium text-[var(--ink-primary)]">
            Apply <strong>{result.outcomes[confirmApplyId].label}</strong> assumptions to your main valuation model?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleConfirmApply(confirmApplyId)}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--accent-solid-bg)] px-3 font-mono text-[11px] font-semibold text-[var(--accent-solid-ink)]"
            >
              <Check className="h-3 w-3" />
              <span>Confirm Apply</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmApplyId(null)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 font-mono text-[11px] font-medium text-[var(--ink-secondary)]"
            >
              <X className="h-3 w-3" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Review Scenario Changes Modal/Inline Drawer */}
      {reviewScenarioId ? (
        <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 text-xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-[var(--ink-primary)]">
              {result.outcomes[reviewScenarioId].label} changes vs. default bounds
            </span>
            <button
              type="button"
              onClick={() => setReviewScenarioId(null)}
              className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {editableRows.map((row) => {
              const cur = scenarioState[reviewScenarioId][row.key];
              const def = getDefaultScenarioModel(reviewScenarioId)[row.key];
              if (Math.abs(cur - def) < 0.01) return null;
              return (
                <div
                  key={`rev-${row.key}`}
                  className="flex items-center justify-between rounded-lg bg-[var(--bg-panel)] px-2.5 py-1.5 font-mono"
                >
                  <span className="font-sans text-[var(--ink-secondary)]">{row.label}</span>
                  <span>
                    {def.toFixed(1)}
                    {row.unit} → <strong>{cur.toFixed(1)}{row.unit}</strong>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Borderless Scenario Comparison Table with Contextual Editing */}
      <div className="w-full max-w-full overflow-x-auto axiom-table-frame">
        <table className="w-full min-w-[460px] border-collapse text-right font-mono text-[13.5px] tabular-nums">
          <thead>
            <tr className="border-b border-[var(--border-divider)] text-xs text-[var(--ink-muted)]">
              <th className="sticky left-0 z-10 min-w-[164px] bg-[var(--bg-canvas)] py-3 pr-4 text-left font-sans text-xs font-medium uppercase tracking-wider">
                Assumption
              </th>
              {result.ordered.map((sc) => (
                <th key={sc.id} className="min-w-[116px] px-2 py-3">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor:
                          sc.id === 'bear'
                            ? 'var(--neg-color)'
                            : sc.id === 'bull'
                              ? 'var(--pos-color)'
                              : 'var(--ink-primary)',
                      }}
                    />
                    <span className="font-sans text-[13px] font-semibold text-[var(--ink-primary)]">
                      {sc.label}
                    </span>
                    <button
                      type="button"
                      onClick={(e) =>
                        setMenuOpenFor((prev) =>
                          prev?.id === sc.id
                            ? null
                            : { id: sc.id, anchorEl: e.currentTarget },
                        )
                      }
                      aria-label={`${sc.label} scenario actions`}
                      title={`${sc.label} actions`}
                      className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {/* Editable Assumptions */}
            {editableRows.map((row) => (
              <tr
                key={row.key}
                className="border-b border-[var(--border-hairline)]/60"
              >
                <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3 pr-4 text-left font-sans text-[13px] font-normal text-[var(--ink-secondary)]">
                  {row.label}
                </td>
                {result.ordered.map((sc) => {
                  const val = sc.assumptions[row.key];
                  const defVal = getDefaultScenarioModel(sc.id)[row.key];
                  const isModified = Math.abs(val - defVal) >= 0.01;
                  const formatted =
                    row.key === 'wacc'
                      ? `${val.toFixed(2)}%`
                      : `${val.toFixed(1)}${row.unit === 'x' ? '×' : '%'}`;

                  return (
                    <td key={`${row.key}-${sc.id}`} className="px-1.5 py-2">
                      <button
                        type="button"
                        onClick={(e) =>
                          setActiveEdit({
                            kind: 'assumption',
                            scenarioId: sc.id,
                            field: row.key,
                            label: row.label,
                            unit: row.unit,
                            anchorEl: e.currentTarget,
                          })
                        }
                        className="group/sc relative inline-flex w-full min-h-[34px] items-center justify-end gap-1 rounded-lg px-2 py-1 text-right text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <Pencil
                          className="h-2.5 w-2.5 shrink-0 text-[var(--ink-muted)] opacity-0 transition-opacity group-hover/sc:opacity-70"
                          aria-hidden="true"
                        />
                        <span className={isModified ? 'font-semibold' : 'font-medium'}>
                          {formatted}
                        </span>
                        {isModified ? (
                          <span
                            title="Modified from default scenario offset"
                            className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--ink-primary)]"
                          />
                        ) : null}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}

            {/* Editable Probability Row */}
            <tr className="border-b border-[var(--border-strong)]/80">
              <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3 pr-4 text-left font-sans text-[13px] font-medium text-[var(--ink-primary)]">
                Probability
              </td>
              {result.ordered.map((sc) => (
                <td key={`prob-${sc.id}`} className="px-1.5 py-2">
                  <button
                    type="button"
                    onClick={(e) =>
                      setActiveEdit({
                        kind: 'probability',
                        scenarioId: sc.id,
                        anchorEl: e.currentTarget,
                      })
                    }
                    aria-label={`${sc.label} probability`}
                    className="group/sc inline-flex w-full min-h-[34px] items-center justify-end gap-1 rounded-lg px-2 py-1 text-right font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <Pencil
                      className="h-2.5 w-2.5 shrink-0 text-[var(--ink-muted)] opacity-0 transition-opacity group-hover/sc:opacity-70"
                      aria-hidden="true"
                    />
                    <span>{sc.probability}%</span>
                  </button>
                </td>
              ))}
            </tr>

            {/* Calculated Valuation Outputs */}
            <tr className="border-b border-[var(--border-hairline)]/60">
              <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3 pr-4 text-left font-sans text-[13px] text-[var(--ink-secondary)]">
                {isBank ? 'Book anchor + PV' : 'Enterprise value'}
              </td>
              {result.ordered.map((sc) => (
                <td
                  key={`ev-${sc.id}`}
                  className="px-3.5 py-3 text-[var(--ink-secondary)]"
                >
                  {sc.isValid
                    ? formatCompactScale(sc.enterpriseValue, sym, unit)
                    : 'N/A'}
                </td>
              ))}
            </tr>

            <tr className="border-b border-[var(--border-hairline)]/60">
              <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3 pr-4 text-left font-sans text-[13px] text-[var(--ink-secondary)]">
                Equity value
              </td>
              {result.ordered.map((sc) => (
                <td
                  key={`eq-${sc.id}`}
                  className="px-3.5 py-3 text-[var(--ink-secondary)]"
                >
                  {sc.isValid
                    ? formatCompactScale(sc.equityValue, sym, unit)
                    : 'N/A'}
                </td>
              ))}
            </tr>

            <tr className="border-b border-[var(--border-hairline)]/60">
              <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3.5 pr-4 text-left font-sans text-sm font-semibold text-[var(--ink-primary)]">
                Fair value / share
              </td>
              {result.ordered.map((sc) => (
                <td
                  key={`fv-${sc.id}`}
                  className="px-3.5 py-3.5 text-sm font-semibold text-[var(--ink-primary)]"
                  title={sc.invalidReason}
                >
                  {sc.isValid ? formatMoney(sc.fairValuePerShare, sym) : 'N/A'}
                </td>
              ))}
            </tr>

            <tr>
              <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3 pr-4 text-left font-sans text-[13px] font-medium text-[var(--ink-secondary)]">
                Upside / Downside
              </td>
              {result.ordered.map((sc) => (
                <td
                  key={`up-${sc.id}`}
                  className="px-3.5 py-3 font-semibold"
                  style={{
                    color: !sc.isValid
                      ? 'var(--ink-muted)'
                      : sc.upsidePct >= 0
                        ? 'var(--pos-ink)'
                        : 'var(--neg-ink)',
                  }}
                >
                  {sc.isValid
                    ? `${sc.upsidePct >= 0 ? '+' : '−'}${Math.abs(sc.upsidePct).toFixed(1)}%`
                    : 'N/A'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Contextual ⋯ Menu Popover */}
      {menuOpenFor ? (
        <FloatingPortal>
          <div
            ref={menuRefs.setFloating}
            role="menu"
            aria-label={`${result.outcomes[menuOpenFor.id].label} options`}
            style={menuStyles}
            className="z-[70] w-56 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 text-xs shadow-xl"
          >
            {menuOpenFor.id !== 'base' ? (
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  handleCopyBaseInto(menuOpenFor.id as Exclude<ScenarioId, 'base'>)
                }
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Copy className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>Copy Base Case assumptions</span>
              </button>
            ) : null}

            <button
              type="button"
              role="menuitem"
              onClick={() => handleResetScenario(menuOpenFor.id)}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              <span>Reset this scenario</span>
            </button>

            {scenarioState.customEdited[menuOpenFor.id] ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setReviewScenarioId(menuOpenFor.id);
                  setMenuOpenFor(null);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Info className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>Review changes</span>
              </button>
            ) : null}

            <div className="my-1 h-px bg-[var(--border-divider)]" />

            <button
              type="button"
              role="menuitem"
              disabled={!result.outcomes[menuOpenFor.id].isValid}
              onClick={() => {
                setConfirmApplyId(menuOpenFor.id);
                setMenuOpenFor(null);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              <span>Apply to main valuation</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            </button>
          </div>
        </FloatingPortal>
      ) : null}

      {/* Shared Contextual Numeric Editor for Assumptions & Probabilities */}
      <ContextualNumericEditor
        open={activeEdit !== null}
        anchorEl={activeEdit?.anchorEl ?? null}
        title={
          activeEdit
            ? activeEdit.kind === 'probability'
              ? `${result.outcomes[activeEdit.scenarioId].label} · Probability`
              : `${result.outcomes[activeEdit.scenarioId].label} · ${activeEdit.label}`
            : ''
        }
        subtitle={
          activeEdit?.kind === 'probability'
            ? `Current total across scenarios: ${result.probabilitySum.toFixed(0)}% (target 100%)`
            : undefined
        }
        unitLabel={
          activeEdit
            ? activeEdit.kind === 'probability'
              ? '%'
              : activeEdit.unit === 'x'
                ? '×'
                : '%'
            : ''
        }
        initialValue={
          activeEdit
            ? activeEdit.kind === 'probability'
              ? scenarioState.probabilities[activeEdit.scenarioId]
              : scenarioState[activeEdit.scenarioId][activeEdit.field]
            : 0
        }
        decimals={activeEdit?.kind === 'assumption' && activeEdit.field === 'wacc' ? 2 : 1}
        min={
          activeEdit
            ? activeEdit.kind === 'probability'
              ? 0
              : editableRows.find((r) => r.key === activeEdit.field)?.min
            : undefined
        }
        max={
          activeEdit
            ? activeEdit.kind === 'probability'
              ? 100
              : editableRows.find((r) => r.key === activeEdit.field)?.max
            : undefined
        }
        baselineLabel={
          activeEdit?.kind === 'probability' ? 'Default weight' : 'Default offset'
        }
        baselineFormatted={
          activeEdit
            ? activeEdit.kind === 'probability'
              ? `${activeEdit.scenarioId === 'base' ? 50 : 25}%`
              : `${getDefaultScenarioModel(activeEdit.scenarioId)[activeEdit.field].toFixed(
                  activeEdit.field === 'wacc' ? 2 : 1,
                )}${activeEdit.unit === 'x' ? '×' : '%'}`
            : undefined
        }
        hasOverride={
          activeEdit
            ? activeEdit.kind === 'probability'
              ? scenarioState.probabilities[activeEdit.scenarioId] !==
                (activeEdit.scenarioId === 'base' ? 50 : 25)
              : Math.abs(
                  scenarioState[activeEdit.scenarioId][activeEdit.field] -
                    getDefaultScenarioModel(activeEdit.scenarioId)[activeEdit.field],
                ) >= 0.01
            : false
        }
        onApply={(val) => {
          if (!activeEdit) return;
          if (activeEdit.kind === 'probability') {
            updateProbabilityNumeric(activeEdit.scenarioId, val);
          } else {
            updateFieldNumeric(activeEdit.scenarioId, activeEdit.field, val);
          }
          setActiveEdit(null);
        }}
        onRestore={() => {
          if (!activeEdit) return;
          if (activeEdit.kind === 'probability') {
            updateProbabilityNumeric(
              activeEdit.scenarioId,
              activeEdit.scenarioId === 'base' ? 50 : 25,
            );
          } else {
            handleResetField(activeEdit.scenarioId, activeEdit.field);
          }
          setActiveEdit(null);
        }}
        onCancel={() => setActiveEdit(null)}
      />
    </div>
  );
}
