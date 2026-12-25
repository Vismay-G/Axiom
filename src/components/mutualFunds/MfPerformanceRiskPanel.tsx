import { Maximize2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  BENCHMARK_PROXY_OPTIONS,
  computeHistoricalSipAnalysis,
  computeMfPerformanceAndRisk,
  computeRollingReturns,
  filterNavByRange,
  formatDdMmmYyyy,
  formatInrCompact,
  formatNav,
  formatPct2,
  formatPp,
  formatRatio,
  isNavDateSynchronized,
  isPassiveFund,
  suggestBenchmarkForCategory,
  type MfRangeKey,
  type MfSchemeMetadataOverride,
} from '../../mutualFunds';
import type { MutualFundNavPoint, MutualFundProfile } from '../../types/valuation';
import { ConceptLabel } from '../TermPopover';

type ChartMode =
  | 'nav'
  | 'cum_ret'
  | 'grow_10k'
  | 'grow_1l'
  | 'benchmark'
  | 'rolling'
  | 'drawdown'
  | 'sip';

const RANGES: MfRangeKey[] = ['1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', '10Y', 'MAX', 'Custom'];
const CHART_MODES: ReadonlyArray<{ id: ChartMode; label: string }> = [
  { id: 'nav', label: 'NAV' },
  { id: 'cum_ret', label: 'Cumulative %' },
  { id: 'grow_10k', label: '₹10,000' },
  { id: 'grow_1l', label: '₹1,00,000' },
  { id: 'benchmark', label: 'vs Benchmark' },
  { id: 'rolling', label: 'Rolling Returns' },
  { id: 'drawdown', label: 'Drawdown' },
  { id: 'sip', label: 'SIP Value' },
];

interface MfPerformanceRiskPanelProps {
  fund: MutualFundProfile;
  fullHistory: MutualFundNavPoint[];
  loadingHistory: boolean;
  metadataOverride?: MfSchemeMetadataOverride | null;
  mode: 'performance' | 'risk';
}

export function MfPerformanceRiskPanel({
  fund,
  fullHistory,
  loadingHistory,
  metadataOverride,
  mode,
}: MfPerformanceRiskPanelProps) {
  const [range, setRange] = useState<MfRangeKey>('5Y');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [chartMode, setChartMode] = useState<ChartMode>('grow_10k');
  const [rollingWindow, setRollingWindow] = useState<'1M' | '3M' | '6M' | '1Y' | '3Y' | '5Y'>('3Y');
  const [thresholdPct, setThresholdPct] = useState(12);
  const [riskFreePct, setRiskFreePct] = useState(6.5);
  const [benchSymbol, setBenchSymbol] = useState<string>(
    () => suggestBenchmarkForCategory(fund.category, fund.name) || '^NSEI',
  );
  const [benchPoints, setBenchPoints] = useState<Array<{ date: string; value: number }>>([]);
  const [benchLoading, setBenchLoading] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const suggested = suggestBenchmarkForCategory(fund.category, fund.name);
    if (suggested) setBenchSymbol(suggested);
  }, [fund.id, fund.category, fund.name]);

  useEffect(() => {
    if (!benchSymbol || benchSymbol === 'NONE') {
      setBenchPoints([]);
      return;
    }
    let alive = true;
    setBenchLoading(true);
    fetch(`/api/prices?full=1&symbol=${encodeURIComponent(benchSymbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { points?: Array<[string, number]> } | null) => {
        if (!alive) return;
        const pts = (json?.points || [])
          .filter(([d, v]) => d && Number.isFinite(v) && v > 0)
          .map(([date, value]) => ({ date: date.slice(0, 10), value }));
        setBenchPoints(pts);
      })
      .catch(() => {
        if (alive) setBenchPoints([]);
      })
      .finally(() => {
        if (alive) setBenchLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [benchSymbol]);

  const effectiveHistory = fullHistory.length > fund.history.length ? fullHistory : fund.history;
  const ranged = useMemo(
    () => filterNavByRange(effectiveHistory, range, customStart, customEnd),
    [effectiveHistory, range, customStart, customEnd],
  );

  const summary = useMemo(
    () =>
      computeMfPerformanceAndRisk(
        ranged,
        benchPoints.length > 1 ? benchPoints : undefined,
        riskFreePct,
      ),
    [ranged, benchPoints, riskFreePct],
  );

  const rollingMonths =
    rollingWindow === '1M'
      ? 1
      : rollingWindow === '3M'
        ? 3
        : rollingWindow === '6M'
          ? 6
          : rollingWindow === '1Y'
            ? 12
            : rollingWindow === '3Y'
              ? 36
              : 60;

  const rolling = useMemo(
    () =>
      computeRollingReturns(effectiveHistory, rollingMonths, 0, {
        benchmarkPoints: benchPoints.length > 1 ? benchPoints : undefined,
        thresholdPct,
        label: rollingWindow,
      }),
    [effectiveHistory, rollingMonths, benchPoints, thresholdPct, rollingWindow],
  );

  const sipCurve = useMemo(() => {
    if (ranged.length < 2) return null;
    return computeHistoricalSipAnalysis({
      navPoints: ranged,
      startDate: ranged[0].date,
      endDate: ranged[ranged.length - 1].date,
      frequency: 'Monthly',
      sipAmount: 5000,
      stampDutyPct: 0,
    });
  }, [ranged]);

  const syncInfo = isNavDateSynchronized(
    effectiveHistory.at(-1)?.date,
    benchPoints.at(-1)?.date,
  );
  const benchMeta = BENCHMARK_PROXY_OPTIONS.find((b) => b.symbol === benchSymbol);
  const passive = isPassiveFund(fund.name, fund.category);

  // Build chart series
  const chartData = useMemo(() => {
    if (chartMode === 'rolling') {
      return rolling.points.slice(-600).map((p) => ({
        date: p.date,
        primary: p.fundReturnPct,
        secondary: p.benchmarkReturnPct,
        labelPrimary: `${rollingWindow} Rolling`,
        labelSecondary: 'Benchmark',
        format: (v: number) => formatPct2(v, true),
      }));
    }
    if (chartMode === 'sip' && sipCurve) {
      return sipCurve.series.map((p) => ({
        date: p.date,
        primary: p.value,
        secondary: p.invested,
        labelPrimary: 'SIP Value',
        labelSecondary: 'Invested',
        format: (v: number) => formatInrCompact(v),
      }));
    }
    if (ranged.length < 2) return [];
    const baseNav = ranged[0].nav;
    const benchMap = new Map(benchPoints.map((b) => [b.date, b.value]));
    const firstBenchDate = ranged.find((p) => benchMap.has(p.date))?.date;
    const baseBench = firstBenchDate ? benchMap.get(firstBenchDate) || null : null;
    let peak = baseNav;

    const sampled =
      ranged.length > 420
        ? ranged.filter((_, idx) => idx % Math.ceil(ranged.length / 420) === 0 || idx === ranged.length - 1)
        : ranged;

    return sampled.map((pt) => {
      peak = Math.max(peak, pt.nav);
      const bVal = benchMap.get(pt.date);
      if (chartMode === 'nav') {
        return {
          date: pt.date,
          primary: pt.nav,
          secondary: null,
          labelPrimary: 'NAV',
          labelSecondary: '',
          format: (v: number) => formatNav(v, fund.currencySymbol),
        };
      }
      if (chartMode === 'cum_ret') {
        return {
          date: pt.date,
          primary: (pt.nav / baseNav - 1) * 100,
          secondary: baseBench && bVal ? (bVal / baseBench - 1) * 100 : null,
          labelPrimary: 'Fund Return',
          labelSecondary: 'Benchmark',
          format: (v: number) => formatPct2(v, true),
        };
      }
      if (chartMode === 'drawdown') {
        return {
          date: pt.date,
          primary: (pt.nav / peak - 1) * 100,
          secondary: null,
          labelPrimary: 'Drawdown',
          labelSecondary: '',
          format: (v: number) => formatPct2(v, true),
        };
      }
      const mult = chartMode === 'grow_1l' ? 100000 : 10000;
      return {
        date: pt.date,
        primary: (pt.nav / baseNav) * mult,
        secondary: baseBench && bVal ? (bVal / baseBench) * mult : null,
        labelPrimary: 'Fund',
        labelSecondary: 'Benchmark',
        format: (v: number) => formatInrCompact(v),
      };
    });
  }, [chartMode, ranged, benchPoints, rolling, rollingWindow, sipCurve, fund.currencySymbol]);

  const renderSvgChart = (heightPx = 270) => {
    if (chartData.length < 2) {
      return (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs text-[var(--ink-muted)]">
          {loadingHistory ? 'Loading full historical NAV series…' : 'Insufficient NAV points for this range.'}
        </div>
      );
    }
    const w = 780;
    const h = heightPx;
    const padL = 58;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const allVals = chartData.flatMap((d) =>
      d.secondary != null ? [d.primary, d.secondary] : [d.primary],
    );
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const span = Math.max(1e-6, maxV - minV);
    const lo = minV - span * 0.06;
    const hi = maxV + span * 0.06;

    const xOf = (i: number) => padL + (i / (chartData.length - 1)) * plotW;
    const yOf = (v: number) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;

    const pathP = chartData
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(d.primary).toFixed(1)}`)
      .join(' ');
    const secPts = chartData
      .map((d, i) => (d.secondary != null ? { x: xOf(i), y: yOf(d.secondary) } : null))
      .filter(Boolean) as Array<{ x: number; y: number }>;
    const pathS = secPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const isNeg = chartMode === 'drawdown' || (chartData.at(-1)!.primary < chartData[0].primary && chartMode !== 'nav' && chartMode !== 'sip');
    const primaryStroke = isNeg ? 'var(--neg-color)' : 'var(--pos-color)';
    const active = hoverIdx != null && chartData[hoverIdx] ? chartData[hoverIdx] : chartData.at(-1)!;
    const activeIdx = hoverIdx != null && chartData[hoverIdx] ? hoverIdx : chartData.length - 1;

    return (
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span className="text-[var(--ink-muted)]">{formatDdMmmYyyy(active.date)}</span>
            <span className="font-semibold" style={{ color: primaryStroke }}>
              {active.labelPrimary}: {active.format(active.primary)}
            </span>
            {active.secondary != null && (
              <span className="font-medium text-[var(--ink-secondary)]">
                {active.labelSecondary}: {active.format(active.secondary)}
              </span>
            )}
          </div>
          {benchMeta && (chartMode === 'benchmark' || chartMode === 'grow_10k' || chartMode === 'grow_1l' || chartMode === 'cum_ret' || chartMode === 'rolling') && (
            <span className="text-[10px] text-[var(--ink-muted)]">
              Benchmark: {benchMeta.label}
            </span>
          )}
        </div>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="block w-full select-none"
          style={{ height: `${h}px` }}
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.min(1, Math.max(0, (e.clientX - rect.left - (padL / w) * rect.width) / ((plotW / w) * rect.width)));
            setHoverIdx(Math.round(frac * (chartData.length - 1)));
          }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const v = hi - f * (hi - lo);
            const y = padT + f * plotH;
            return (
              <g key={f}>
                <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="var(--grid-line)" strokeDasharray="3 4" />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono">
                  {active.format(v)}
                </text>
              </g>
            );
          })}
          {pathS && (
            <path d={pathS} fill="none" stroke="#64748B" strokeWidth="1.6" strokeDasharray="4 3" />
          )}
          <path d={pathP} fill="none" stroke={primaryStroke} strokeWidth="2.2" />
          <line
            x1={xOf(activeIdx)}
            x2={xOf(activeIdx)}
            y1={padT}
            y2={padT + plotH}
            stroke="var(--border-strong)"
            strokeDasharray="2 3"
          />
          <circle cx={xOf(activeIdx)} cy={yOf(active.primary)} r="3.5" fill={primaryStroke} />
          <text x={padL} y={h - 6} fontSize="10" fill="var(--ink-muted)" className="font-mono">
            {formatDdMmmYyyy(chartData[0].date)}
          </text>
          <text x={w - padR} y={h - 6} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono">
            {formatDdMmmYyyy(chartData.at(-1)!.date)}
          </text>
        </svg>
      </div>
    );
  };

  if (mode === 'risk') {
    const rm = summary.riskMetrics;
    const isDebt = /debt|liquid|gilt|money market|floater|bond|duration|credit/i.test(fund.category);
    const dm = metadataOverride?.debtMetrics;

    return (
      <div className="space-y-5">
        <section className="axiom-card rounded-3xl p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="micro-label">AXIOM-Calculated Risk Analytics</span>
              <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                Volatility, Drawdown &amp; Benchmark Sensitivity ({range})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                Rf %
                <input
                  type="number"
                  step="0.25"
                  value={riskFreePct}
                  onChange={(e) => setRiskFreePct(Number(e.target.value) || 0)}
                  className="h-8 w-16 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)]"
                />
              </label>
              <select
                aria-label="Benchmark selector"
                value={benchSymbol}
                onChange={(e) => setBenchSymbol(e.target.value)}
                className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]"
              >
                {BENCHMARK_PROXY_OPTIONS.map((b) => (
                  <option key={b.symbol} value={b.symbol}>
                    {b.label}
                  </option>
                ))}
                <option value="NONE">No Benchmark</option>
              </select>
            </div>
          </div>

          <div className="mb-4 flex flex-wrap gap-1">
            {(['1Y', '3Y', '5Y', '10Y', 'MAX'] as MfRangeKey[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  range === r
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          {!syncInfo.synced && benchPoints.length > 0 && (
            <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-[var(--ink-primary)]">
              <strong>Date alignment:</strong> {syncInfo.note} Comparative metrics below use strictly synchronized EOD dates ({summary.observations} observations).
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[
              { label: 'Annualized Volatility', val: formatPct2(rm?.annualizedVolPct), tip: 'Sample standard deviation of period returns annualized to yearly scale.' },
              { label: 'Downside Deviation', val: formatPct2(rm?.downsideDevPct), tip: 'Volatility of negative excess returns relative to the risk-free rate.' },
              { label: 'Sharpe Ratio', val: formatRatio(rm?.sharpe), tip: 'Excess return earned per unit of total volatility.' },
              { label: 'Sortino Ratio', val: formatRatio(rm?.sortino), tip: 'Excess return earned per unit of downside deviation.' },
              { label: 'Max Drawdown', val: formatPct2(summary.maxDrawdownPct), tip: 'Largest peak-to-trough percentage decline in NAV during the period.' },
              { label: 'Recovery Duration', val: summary.maxRecoveryDays != null ? `${summary.maxRecoveryDays} days` : '—', tip: 'Elapsed days from peak through trough back to prior high.' },
              { label: 'Beta (vs Bench)', val: formatRatio(rm?.beta), tip: 'Sensitivity of fund returns to benchmark movements.' },
              { label: 'Alpha (Annualized)', val: formatPct2(rm?.annualAlphaPct, true), tip: 'Return above or below CAPM expectation relative to benchmark.' },
              { label: 'Information Ratio', val: formatRatio(rm?.informationRatio), tip: 'Annualized active return divided by tracking error.' },
              { label: 'Tracking Error', val: formatPct2(rm?.trackingErrorPct), tip: 'Annualized standard deviation of active returns vs benchmark.' },
              { label: 'Upside Capture', val: formatPct2(rm?.upsideCapturePct), tip: 'Average fund return during positive benchmark periods.' },
              { label: 'Downside Capture', val: formatPct2(rm?.downsideCapturePct), tip: 'Average fund return during negative benchmark periods.' },
              { label: 'Correlation', val: formatRatio(rm?.correlation), tip: 'Linear co-movement with the selected benchmark (−1 to +1).' },
              { label: 'Historical VaR (95%)', val: formatPct2(rm?.var95Pct), tip: '95th-percentile worst historical period loss.' },
              { label: 'Historical VaR (99%)', val: formatPct2(rm?.var99Pct), tip: '99th-percentile tail historical loss.' },
              ...(passive
                ? [
                    {
                      label: 'Tracking Difference',
                      val: formatPp(rm?.trackingDifferencePp),
                      tip: 'Annualized fund return minus benchmark return (key metric for index funds/ETFs).',
                    },
                  ]
                : []),
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
              >
                <ConceptLabel
                  title={item.label}
                  definition={item.tip}
                  className="text-[11px] font-medium text-[var(--ink-muted)]"
                >
                  {item.label}
                </ConceptLabel>
                <div className="mt-1 font-mono text-base font-bold text-[var(--ink-primary)] tabular-nums">
                  {item.val}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-[var(--ink-muted)]">
            Metric source: <strong>AXIOM-calculated</strong> from historical daily NAVs ({summary.fromDate ? formatDdMmmYyyy(summary.fromDate) : '—'} to {summary.toDate ? formatDdMmmYyyy(summary.toDate) : '—'}). Benchmark uses price index proxy ({benchMeta?.label || 'None'}) unless a TRI series is supplied.
          </p>
        </section>

        {/* Debt Analytics — Strictly no fabrication */}
        <section className="axiom-card rounded-3xl p-5 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="micro-label">Fixed-Income &amp; Debt Analytics</span>
              <h3 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                Published Portfolio Debt Metrics {isDebt ? '' : '(If Applicable)'}
              </h3>
            </div>
            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-muted)]">
              {dm ? `Verified ${dm.effectiveDate || ''}` : 'Unavailable'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ['Yield to Maturity (YTM)', dm?.ytmPct != null ? formatPct2(dm.ytmPct) : 'Unavailable'],
              ['Modified Duration', dm?.modifiedDurationYears != null ? `${dm.modifiedDurationYears.toFixed(2)} yrs` : 'Unavailable'],
              ['Macaulay Duration', dm?.macaulayDurationYears != null ? `${dm.macaulayDurationYears.toFixed(2)} yrs` : 'Unavailable'],
              ['Average Maturity', dm?.averageMaturityYears != null ? `${dm.averageMaturityYears.toFixed(2)} yrs` : 'Unavailable'],
              ['Sovereign Exposure', dm?.sovereignExposurePct != null ? formatPct2(dm.sovereignExposurePct) : 'Unavailable'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="text-[10px] font-medium text-[var(--ink-muted)]">{k}</div>
                <div className="mt-1 font-mono text-sm font-bold text-[var(--ink-primary)] tabular-nums">{v}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-[var(--ink-muted)]">
            AXIOM never fabricates YTM, duration, or maturity from NAV history alone. YTM is not a guaranteed investor return. Add verified AMC factsheet metrics in Fund Management to populate these fields.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Performance & Interactive Chart */}
      <section className="axiom-card rounded-3xl p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="micro-label">Historical NAV &amp; Returns</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              Performance Trajectory ({effectiveHistory.length.toLocaleString('en-IN')} observations)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Comparison benchmark"
              value={benchSymbol}
              onChange={(e) => setBenchSymbol(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]"
            >
              {BENCHMARK_PROXY_OPTIONS.map((b) => (
                <option key={b.symbol} value={b.symbol}>
                  {b.label}
                </option>
              ))}
              <option value="NONE">No Benchmark</option>
            </select>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Fullscreen chart"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Range Presets */}
        <div className="mb-3 flex flex-wrap items-center gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                range === r
                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {r}
            </button>
          ))}
          {range === 'Custom' && (
            <div className="ml-1 flex items-center gap-1.5 text-xs">
              <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-[11px]" />
              <span>to</span>
              <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-[11px]" />
            </div>
          )}
        </div>

        {/* Chart Modes */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {CHART_MODES.map((cm) => (
            <button
              key={cm.id}
              type="button"
              onClick={() => setChartMode(cm.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                chartMode === cm.id
                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {cm.label}
            </button>
          ))}
        </div>

        {renderSvgChart(270)}

        {!syncInfo.synced && benchPoints.length > 0 && !benchLoading && (
          <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
            {syncInfo.note} Mutual fund EOD NAVs are only compared on synchronized dates.
          </p>
        )}

        {/* Performance KPI Summary */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Period Return', formatPct2(summary.absoluteReturnPct, true), summary.absoluteReturnPct],
            [summary.isAnnualized ? 'CAGR (Annualized)' : 'Annualized', summary.isAnnualized ? formatPct2(summary.cagrPct, true) : 'N/A (<1Y)', summary.cagrPct],
            ['Benchmark', formatPct2(summary.benchmarkReturnPct, true), summary.benchmarkReturnPct],
            ['Excess Return', formatPp(summary.excessReturnPp), summary.excessReturnPp],
            ['Best Year', summary.bestPeriod ? `${summary.bestPeriod.label}: ${formatPct2(summary.bestPeriod.returnPct, true)}` : '—', summary.bestPeriod?.returnPct],
            ['Worst Year', summary.worstPeriod ? `${summary.worstPeriod.label}: ${formatPct2(summary.worstPeriod.returnPct, true)}` : '—', summary.worstPeriod?.returnPct],
          ].map(([k, v, raw]) => (
            <div key={k as string} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] font-medium text-[var(--ink-muted)]">{k}</div>
              <div
                className="mt-1 font-mono text-sm font-bold tabular-nums"
                style={{
                  color:
                    typeof raw === 'number'
                      ? raw > 0
                        ? 'var(--pos-ink)'
                        : raw < 0
                          ? 'var(--neg-ink)'
                          : 'var(--ink-primary)'
                      : 'var(--ink-primary)',
                }}
              >
                {v}
              </div>
            </div>
          ))}
        </div>

        {/* Calendar Year & Indian FY Returns */}
        {(summary.calendarYearReturns.length > 0 || summary.financialYearReturns.length > 0) && (
          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Calendar-Year Returns
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-divider)] text-[10px] text-[var(--ink-muted)]">
                      <th className="py-1.5 text-left">Year</th>
                      <th className="py-1.5 text-right">Fund</th>
                      <th className="py-1.5 text-right">Benchmark</th>
                      <th className="py-1.5 text-right">Excess</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...summary.calendarYearReturns].reverse().slice(0, 8).map((row) => (
                      <tr key={row.year} className="border-b border-[var(--border-hairline)] font-mono tabular-nums">
                        <td className="py-1.5 font-sans font-medium text-[var(--ink-primary)]">{row.year}</td>
                        <td className="py-1.5 text-right" style={{ color: row.returnPct >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
                          {formatPct2(row.returnPct, true)}
                        </td>
                        <td className="py-1.5 text-right text-[var(--ink-secondary)]">
                          {formatPct2(row.benchmarkPct, true)}
                        </td>
                        <td className="py-1.5 text-right text-[var(--ink-primary)]">
                          {row.benchmarkPct != null ? formatPp(row.returnPct - row.benchmarkPct) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Indian Financial Year (Apr–Mar)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-divider)] text-[10px] text-[var(--ink-muted)]">
                      <th className="py-1.5 text-left">FY</th>
                      <th className="py-1.5 text-right">Fund</th>
                      <th className="py-1.5 text-right">Benchmark</th>
                      <th className="py-1.5 text-right">Excess</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...summary.financialYearReturns].reverse().slice(0, 8).map((row) => (
                      <tr key={row.fy} className="border-b border-[var(--border-hairline)] font-mono tabular-nums">
                        <td className="py-1.5 font-sans font-medium text-[var(--ink-primary)]">{row.fy}</td>
                        <td className="py-1.5 text-right" style={{ color: row.returnPct >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
                          {formatPct2(row.returnPct, true)}
                        </td>
                        <td className="py-1.5 text-right text-[var(--ink-secondary)]">
                          {formatPct2(row.benchmarkPct, true)}
                        </td>
                        <td className="py-1.5 text-right text-[var(--ink-primary)]">
                          {row.benchmarkPct != null ? formatPp(row.returnPct - row.benchmarkPct) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Rolling Returns & Consistency */}
      <section className="axiom-card rounded-3xl p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="micro-label">Rolling Returns &amp; Consistency</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              {rollingWindow} Rolling Window Distribution
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['1M', '3M', '6M', '1Y', '3Y', '5Y'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setRollingWindow(w)}
                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  rollingWindow === w
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {w}
              </button>
            ))}
            <label className="ml-2 inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
              Threshold
              <input
                type="number"
                value={thresholdPct}
                onChange={(e) => setThresholdPct(Number(e.target.value) || 0)}
                className="h-7 w-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 font-mono text-xs text-[var(--ink-primary)]"
              />
              %
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            ['Observations', rolling.observationCount.toLocaleString('en-IN')],
            ['Average', formatPct2(rolling.meanPct, true)],
            ['Median', formatPct2(rolling.medianPct, true)],
            ['Best', formatPct2(rolling.maxPct, true)],
            ['Worst', formatPct2(rolling.minPct, true)],
            ['Std Dev', formatPct2(rolling.stdDevPct)],
            ['Positive %', formatPct2(rolling.positivePct)],
            [`≥ ${thresholdPct}%`, formatPct2(rolling.thresholdBeatPct)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
              <div className="text-[10px] text-[var(--ink-muted)]">{k}</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums">{v}</div>
            </div>
          ))}
        </div>

        {rolling.benchmarkOutperformancePct != null && (
          <p className="mt-3 text-xs text-[var(--ink-secondary)]">
            Outperformed <strong className="text-[var(--ink-primary)]">{benchMeta?.label}</strong> in{' '}
            <strong className="font-mono text-[var(--ink-primary)]">
              {rolling.benchmarkOutperformancePct.toFixed(1)}%
            </strong>{' '}
            of observed {rollingWindow} overlapping windows.
          </p>
        )}

        {/* Distribution Histogram */}
        {rolling.histogram.length > 0 && (
          <div className="mt-4 grid grid-cols-8 items-end gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 pt-6">
            {rolling.histogram.map((b, i) => {
              const maxFreq = Math.max(1, ...rolling.histogram.map((x) => x.frequencyPct));
              const hPct = Math.max(4, (b.frequencyPct / maxFreq) * 100);
              return (
                <div key={i} className="flex flex-col items-center gap-1" title={`${b.label} (${b.count} windows, ${b.frequencyPct.toFixed(1)}%)`}>
                  <span className="font-mono text-[9px] text-[var(--ink-muted)]">{b.frequencyPct.toFixed(0)}%</span>
                  <div className="flex h-20 w-full items-end">
                    <div
                      className="w-full rounded-t-md"
                      style={{
                        height: `${hPct}%`,
                        backgroundColor: b.minPct < 0 ? 'var(--neg-color)' : 'var(--accent-solid-bg)',
                        opacity: 0.85,
                      }}
                    />
                  </div>
                  <span className="truncate font-mono text-[9px] text-[var(--ink-muted)]">{b.label}</span>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-2.5 text-[11px] text-[var(--ink-muted)]">{rolling.methodologyNote}</p>
      </section>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-5xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                {fund.name} — Performance Chart ({range})
              </h3>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSvgChart(420)}
          </div>
        </div>
      )}
    </div>
  );
}
