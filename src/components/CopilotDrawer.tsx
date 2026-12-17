import {
  ArrowUpRight,
  CheckCircle2,
  LineChart,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { buildEntryScorecard } from '../engine/explainer';
import {
  formatMoney,
  isEtfOrFund,
  runCopilotScenario,
} from '../engine/valuation';
import type {
  CopilotActionResult,
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';
import { LearnSubtitle, TermLabel } from './TermPopover';

interface CopilotDrawerProps {
  open: boolean;
  onClose: () => void;
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  valuation: ValuationResult;
  onApplyPatch: (patch: Partial<DcfAssumptions>) => void;
  onOpenPriceChart: (ticker: TickerProfile) => void;
}

type CopilotActionId =
  | 'plain_english'
  | 'stress_margin'
  | 'bear_base_bull'
  | 'audit_tv'
  | 'stress_wacc';

export function CopilotDrawer({
  open,
  onClose,
  ticker,
  assumptions,
  waccInputs,
  overrides,
  valuation,
  onApplyPatch,
  onOpenPriceChart,
}: CopilotDrawerProps) {
  const [selectedAction, setSelectedAction] =
    useState<CopilotActionId>('plain_english');
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const isBank = valuation.methodology === 'residual_income';
  const isEtf = isEtfOrFund(ticker);
  const sym = ticker.currencySymbol;

  const footballField = useMemo(() => {
    const spot = Math.max(0.01, ticker.spotPrice);
    const shares = Math.max(0.001, ticker.dilutedShares);

    // Triangulate Peer Multiples in exact quote-currency per-share units:
    // Prefer EV/EBITDA implied equity price if EPS <= 0 or distorted, else blend P/E & EV/EBITDA
    const peerPes = ticker.peers.map((p) => p.pe).filter((v) => v > 0);
    const peerEvEbitdas = ticker.peers.map((p) => p.evEbitda).filter((v) => v > 0);
    const eps = ticker.ltmNetIncome / shares;
    const netCash =
      ticker.cashAndInvestments -
      ticker.totalDebt -
      ticker.minorityInterest -
      ticker.preferredStock;

    let peerLow = spot * 0.8;
    let peerHigh = spot * 1.2;

    if (eps > 0 && ticker.peRatio > 0 && peerPes.length > 0) {
      const peLow = eps * Math.min(...peerPes);
      const peHigh = eps * Math.max(...peerPes);
      if (peLow > spot * 0.15 && peHigh < spot * 5) {
        peerLow = peLow;
        peerHigh = peHigh;
      }
    } else if (ticker.ltmEbitda > 0 && peerEvEbitdas.length > 0) {
      const evLow = Math.max(
        spot * 0.1,
        (ticker.ltmEbitda * Math.min(...peerEvEbitdas) + netCash) / shares,
      );
      const evHigh = Math.max(
        evLow + 1,
        (ticker.ltmEbitda * Math.max(...peerEvEbitdas) + netCash) / shares,
      );
      peerLow = evLow;
      peerHigh = evHigh;
    }

    const rawDcfLow =
      valuation.sensitivity.minPrice > 0
        ? valuation.sensitivity.minPrice
        : valuation.bridge.intrinsicPerShare * 0.85;
    const rawDcfHigh =
      valuation.sensitivity.maxPrice > rawDcfLow
        ? valuation.sensitivity.maxPrice
        : valuation.bridge.intrinsicPerShare * 1.15;

    // Guard axis scaling against extreme low-rate perpetuity corners so all 3 bars remain legible
    const dcfLow = Math.max(spot * 0.1, rawDcfLow);
    const dcfHigh = Math.min(spot * 4.5, Math.max(dcfLow + 1, rawDcfHigh));

    const bars = [
      {
        label: '52-Week Range',
        low: ticker.week52Low,
        high: ticker.week52High,
        fill: 'var(--border-strong)',
      },
      {
        label: 'Peer Multiples',
        low: peerLow,
        high: peerHigh,
        fill: 'var(--ink-secondary)',
      },
      {
        label: 'DCF Sensitivity',
        low: dcfLow,
        high: dcfHigh,
        fill: 'var(--chart-fcff)',
      },
    ];

    const globalMin = Math.min(spot, ...bars.map((b) => b.low)) * 0.9;
    const globalMax = Math.max(spot, ...bars.map((b) => b.high)) * 1.08;
    const span = Math.max(1, globalMax - globalMin);

    return { bars, globalMin, globalMax, span };
  }, [ticker, valuation]);

  const scorecard = useMemo(
    () => buildEntryScorecard(ticker, assumptions, waccInputs, valuation),
    [ticker, assumptions, waccInputs, valuation],
  );

  const analysis: CopilotActionResult | null = useMemo(() => {
    if (selectedAction === 'plain_english') return null;
    return runCopilotScenario(
      selectedAction,
      ticker,
      assumptions,
      waccInputs,
      overrides,
      valuation,
    );
  }, [selectedAction, ticker, assumptions, waccInputs, overrides, valuation]);

  const chips: {
    id: CopilotActionId;
    label: string;
  }[] = [
    { id: 'plain_english', label: 'Explain in Plain English' },
    {
      id: 'stress_margin',
      label: isBank ? 'Stress test -200bps ROE' : 'Stress test -200bps EBIT margin',
    },
    { id: 'bear_base_bull', label: 'Run Bear / Base / Bull scenarios' },
    { id: 'audit_tv', label: 'Audit Terminal Value risk' },
    {
      id: 'stress_wacc',
      label: isBank ? 'Stress test +100bps Ke' : 'Stress test +100bps WACC',
    },
  ];

  const spotPct = Math.min(
    98,
    Math.max(
      2,
      ((ticker.spotPrice - footballField.globalMin) / footballField.span) * 100,
    ),
  );

  const signalStyle =
    scorecard.signalTone === 'positive'
      ? {
          color: 'var(--pos-ink)',
          backgroundColor: 'var(--pos-bg)',
          borderColor: 'var(--pos-border)',
        }
      : scorecard.signalTone === 'negative'
        ? {
            color: 'var(--neg-ink)',
            backgroundColor: 'var(--neg-bg)',
            borderColor: 'var(--neg-border)',
          }
        : {
            color: 'var(--ink-primary)',
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          };

  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.aside
          initial={{ x: 320, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 320, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 34 }}
          className="fixed bottom-0 right-0 top-14 z-40 w-80 shrink-0 overflow-hidden border-l border-[var(--border-hairline)] bg-[var(--bg-panel)] shadow-2xl 2xl:static 2xl:z-auto 2xl:shadow-none"
        >
          <div className="flex h-full w-80 flex-col overflow-y-auto p-4">
            {/* Header */}
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div>
                  <span className="micro-label">Deterministic</span>
                  <h2 className="text-[15px] font-bold text-[var(--ink-primary)]">
                    Axiom Copilot
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {isEtf ? (
              <div className="axiom-subcard rounded-2xl p-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[var(--ink-primary)]" />
                  <span className="text-[13px] font-bold text-[var(--ink-primary)]">
                    ETF / Fund Guardrail
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  This is an ETF/Fund rather than an operating company—DCF cash flow valuation does not apply. Use the Price History chart to track market performance.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenPriceChart(ticker)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-3.5 py-2 text-xs font-bold text-[var(--accent-solid-ink)]"
                >
                  <LineChart className="h-3.5 w-3.5" />
                  <span>Open Price History Chart</span>
                </button>
              </div>
            ) : (
              <>
                {/* Valuation Football Field — spot marker clipped strictly inside each bar track */}
                <div className="axiom-subcard rounded-2xl p-3">
                  <div className="mb-2">
                    <div className="flex items-center justify-between">
                      <span className="micro-label">
                        <TermLabel term="Valuation Football Field">
                          Valuation Football Field
                        </TermLabel>
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--ink-secondary)]">
                        Spot {formatMoney(ticker.spotPrice, sym, 0)}
                      </span>
                    </div>
                    <LearnSubtitle text="Compares 52-week trading price, peer ratios, and DCF range side-by-side." />
                  </div>

                  <div className="mt-2 space-y-3">
                    {footballField.bars.map((bar) => {
                      const leftPct = Math.max(
                        0,
                        ((bar.low - footballField.globalMin) /
                          footballField.span) *
                          100,
                      );
                      const rightPct = Math.min(
                        100,
                        ((bar.high - footballField.globalMin) /
                          footballField.span) *
                          100,
                      );
                      const widthPct = Math.max(4, rightPct - leftPct);

                      return (
                        <div key={bar.label} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-[var(--ink-secondary)]">
                              {bar.label}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--ink-primary)]">
                              {sym}
                              {Math.round(bar.low).toLocaleString('en-US')} – {sym}
                              {Math.round(bar.high).toLocaleString('en-US')}
                            </span>
                          </div>

                          {/* Bar Track (overflow visible only for 3px tick marks above/below bar, never touching labels) */}
                          <div className="relative h-2.5 w-full rounded-full bg-[var(--bg-surface-2)]">
                            <motion.div
                              initial={false}
                              animate={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                              }}
                              transition={{
                                type: 'spring',
                                stiffness: 380,
                                damping: 32,
                              }}
                              className="absolute top-0 h-full rounded-full"
                              style={{ backgroundColor: bar.fill }}
                            />
                            {/* Per-bar vertical dashed Spot tick — strictly confined to bar track */}
                            <div
                              title={`Current Spot: ${formatMoney(ticker.spotPrice, sym)}`}
                              className="pointer-events-none absolute -bottom-[3px] -top-[3px] z-10 w-0 border-l-2 border-dashed border-[var(--ink-primary)]"
                              style={{ left: `${spotPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex justify-end pt-1 font-mono text-[10px] text-[var(--ink-muted)]">
                      <span>┆ Dashed tick = Current Spot</span>
                    </div>
                  </div>
                </div>

                {/* Interactive Analysis Chips */}
                <div className="mt-4">
                  <span className="micro-label">Run Deterministic Analysis</span>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {chips.map((chip) => {
                      const active = selectedAction === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => {
                            setSelectedAction(chip.id);
                            setAppliedId(null);
                          }}
                          className={`rounded-full px-3 py-1.5 text-left text-xs font-medium transition-all ${
                            active
                              ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-90'
                              : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Choreographed Output Card Transitions */}
                <AnimatePresence mode="wait">
                  {selectedAction === 'plain_english' ? (
                    <motion.div
                      key="plain_english"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="axiom-subcard mt-4 flex-1 space-y-2.5 rounded-2xl p-3.5"
                    >
                      {/* At-a-Glance Entry Signal Banner */}
                      <div
                        className="rounded-xl border px-3 py-2"
                        style={signalStyle}
                      >
                        <div className="font-mono text-[10px] uppercase tracking-wider opacity-80">
                          Entry Signal Verdict
                        </div>
                        <div className="mt-0.5 text-[13px] font-bold">
                          {scorecard.signal}
                        </div>
                      </div>

                      {/* The Good vs. The Bad (2-Column Comparison) */}
                      <div className="grid grid-cols-1 gap-2">
                        <div
                          className="rounded-xl border p-2.5"
                          style={{
                            backgroundColor: 'var(--pos-bg)',
                            borderColor: 'var(--pos-border)',
                          }}
                        >
                          <div
                            className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                            style={{ color: 'var(--pos-ink)' }}
                          >
                            <ThumbsUp className="h-3 w-3" />
                            <span>What&apos;s Good</span>
                          </div>
                          <ul className="mt-1.5 space-y-1 text-[11.5px] leading-snug text-[var(--ink-primary)]">
                            {scorecard.whatsGood.map((pt) => (
                              <li key={pt} className="flex items-start gap-1.5">
                                <span
                                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: 'var(--pos-color)' }}
                                />
                                <span>{pt}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div
                          className="rounded-xl border p-2.5"
                          style={{
                            backgroundColor: 'var(--neg-bg)',
                            borderColor: 'var(--neg-border)',
                          }}
                        >
                          <div
                            className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                            style={{ color: 'var(--neg-ink)' }}
                          >
                            <ThumbsDown className="h-3 w-3" />
                            <span>What&apos;s Bad / Watch Out</span>
                          </div>
                          <ul className="mt-1.5 space-y-1 text-[11.5px] leading-snug text-[var(--ink-primary)]">
                            {scorecard.whatsBad.map((pt) => (
                              <li key={pt} className="flex items-start gap-1.5">
                                <span
                                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: 'var(--neg-color)' }}
                                />
                                <span>{pt}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* 4 Crisp Narrative Blocks */}
                      <div className="space-y-1.5">
                        {scorecard.blocks.map((block) => {
                          const headlineColor =
                            block.tone === 'positive'
                              ? 'var(--pos-ink)'
                              : block.tone === 'negative'
                                ? 'var(--neg-ink)'
                                : 'var(--ink-primary)';

                          return (
                            <div
                              key={block.label}
                              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5"
                            >
                              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                                {block.label}
                              </div>
                              <div
                                className="mt-0.5 text-xs font-bold"
                                style={{ color: headlineColor }}
                              >
                                {block.headline}
                              </div>
                              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                                {block.detail}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      <p className="pt-1 text-[10.5px] italic leading-snug text-[var(--ink-muted)]">
                        {scorecard.disclaimer}
                      </p>
                    </motion.div>
                  ) : analysis ? (
                    <motion.div
                      key={analysis.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="axiom-subcard mt-4 flex-1 rounded-2xl p-3.5"
                    >
                      <div className="micro-label">{analysis.subtitle}</div>
                      <h3 className="mt-0.5 text-[13px] font-bold text-[var(--ink-primary)]">
                        {analysis.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {analysis.summary}
                      </p>

                      <div className="mt-3 space-y-1.5">
                        {analysis.metrics.map((m) => {
                          const hasPlus =
                            m.value.includes('(+') || m.value.startsWith('+');
                          const hasMinus =
                            m.value.includes('(-') || m.value.startsWith('-');
                          const valColor = hasPlus
                            ? 'var(--pos-ink)'
                            : hasMinus
                              ? 'var(--neg-ink)'
                              : 'var(--ink-primary)';

                          return (
                            <div
                              key={m.label}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-2 font-mono text-xs"
                            >
                              <span className="text-[var(--ink-muted)]">
                                {m.label}
                              </span>
                              <span
                                className="font-bold"
                                style={{ color: valColor }}
                              >
                                {m.value}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {analysis.suggestedPatch ? (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyPatch(analysis.suggestedPatch!);
                            setAppliedId(analysis.id);
                          }}
                          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-3.5 py-2 text-xs font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.01] active:scale-[0.99]"
                        >
                          {appliedId === analysis.id ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Applied to Model</span>
                            </>
                          ) : (
                            <>
                              <span>Apply to Model</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      ) : null}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </>
            )}
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
