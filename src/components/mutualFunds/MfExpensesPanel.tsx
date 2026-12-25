import { useEffect, useMemo, useState } from 'react';
import {
  compareDirectVsRegularHistorical,
  computeExpenseDrag,
  formatDdMmmYyyy,
  formatInrCompact,
  formatNav,
  formatPct2,
  formatPp,
} from '../../mutualFunds';
import { fetchMutualFundDetail } from '../../services/api';
import type { MutualFundNavPoint, MutualFundProfile } from '../../types/valuation';

interface MfExpensesPanelProps {
  fund: MutualFundProfile;
  fullHistory: MutualFundNavPoint[];
  variants: Array<{
    id: string;
    schemeCode: string;
    schemeName: string;
    plan: string;
    option: string;
    latestNav: number | null;
    navDate: string | null;
  }>;
}

const HORIZON_PRESETS = [1, 3, 5, 10, 15, 20, 25, 30] as const;

export function MfExpensesPanel({ fund, fullHistory, variants }: MfExpensesPanelProps) {
  const [pairedFund, setPairedFund] = useState<MutualFundProfile | null>(null);
  const [pairedLoading, setPairedLoading] = useState(false);

  // Interactive Expense Drag Calculator state
  const [initialInvestment, setInitialInvestment] = useState(500000);
  const [monthlySip, setMonthlySip] = useState(10000);
  const [annualStepUpPct, setAnnualStepUpPct] = useState(0);
  const [grossAnnualReturnPct, setGrossAnnualReturnPct] = useState(12);
  const [directTerPct, setDirectTerPct] = useState(0.6);
  const [regularTerPct, setRegularTerPct] = useState(1.4);
  const [horizonYears, setHorizonYears] = useState(10);
  const [timing, setTiming] = useState<'beginning' | 'end'>('end');

  const counterpart = useMemo(() => {
    const wantedPlan = fund.plan === 'Direct' ? 'Regular' : 'Direct';
    const baseOption = fund.name.toLowerCase().includes('idcw') ? 'idcw' : 'growth';
    return (
      variants.find(
        (v) =>
          v.plan.toLowerCase() === wantedPlan.toLowerCase() &&
          v.option.toLowerCase().includes(baseOption),
      ) || variants.find((v) => v.plan.toLowerCase() === wantedPlan.toLowerCase())
    );
  }, [variants, fund.plan, fund.name]);

  useEffect(() => {
    if (!counterpart?.id) {
      setPairedFund(null);
      return;
    }
    let alive = true;
    setPairedLoading(true);
    void fetchMutualFundDetail(counterpart.id)
      .then((res) => {
        if (alive && res) setPairedFund(res);
      })
      .catch(() => {
        if (alive) setPairedFund(null);
      })
      .finally(() => {
        if (alive) setPairedLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [counterpart?.id]);

  const directVsReg = useMemo(() => {
    if (!pairedFund) return null;
    const isDirect = fund.plan === 'Direct';
    const dFund = isDirect ? fund : pairedFund;
    const rFund = isDirect ? pairedFund : fund;
    const dPts = isDirect && fullHistory.length > dFund.history.length ? fullHistory : dFund.history;
    const rPts = !isDirect && fullHistory.length > rFund.history.length ? fullHistory : rFund.history;
    return compareDirectVsRegularHistorical({
      directScheme: { id: dFund.id, name: dFund.name, latestNav: dFund.latestNav, navDate: dFund.navDate, terPct: null },
      regularScheme: { id: rFund.id, name: rFund.name, latestNav: rFund.latestNav, navDate: rFund.navDate, terPct: null },
      directNavPoints: dPts,
      regularNavPoints: rPts,
      initialInvestment,
      monthlySip,
    });
  }, [fund, pairedFund, fullHistory, initialInvestment, monthlySip]);

  const drag = useMemo(
    () =>
      computeExpenseDrag({
        initialInvestment,
        monthlySip,
        annualStepUpPct,
        grossAnnualReturnPct,
        directTerPct,
        regularTerPct,
        horizonYears,
        contributionTiming: timing,
      }),
    [initialInvestment, monthlySip, annualStepUpPct, grossAnnualReturnPct, directTerPct, regularTerPct, horizonYears, timing],
  );

  // SVG wealth curve for Gross / Direct / Regular
  const renderDragChart = () => {
    const w = 760;
    const h = 230;
    const padL = 62;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(1, ...drag.yearly.map((y) => y.grossValue));
    const xOf = (i: number) => padL + (i / Math.max(1, drag.yearly.length - 1)) * plotW;
    const yOf = (v: number) => padT + plotH - (v / maxV) * plotH;
    const build = (pick: (y: (typeof drag.yearly)[number]) => number) =>
      drag.yearly
        .map((y, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(pick(y)).toFixed(1)}`)
        .join(' ');
    return (
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
        <div className="mb-2 flex flex-wrap gap-4 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
            <span className="h-2 w-4 rounded bg-[#64748B]" /> Gross (0% TER)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
            <span className="h-2 w-4 rounded bg-[#16A34A]" /> Direct ({directTerPct.toFixed(2)}%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
            <span className="h-2 w-4 rounded bg-[#DC2626]" /> Regular ({regularTerPct.toFixed(2)}%)
          </span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="block w-full" style={{ height: `${h}px` }}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const v = maxV * (1 - f);
            const y = padT + f * plotH;
            return (
              <g key={f}>
                <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="var(--grid-line)" strokeDasharray="3 4" />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono">
                  {formatInrCompact(v)}
                </text>
              </g>
            );
          })}
          <path d={build((y) => y.grossValue)} fill="none" stroke="#64748B" strokeWidth="1.6" strokeDasharray="4 3" />
          <path d={build((y) => y.directValue)} fill="none" stroke="#16A34A" strokeWidth="2.2" />
          <path d={build((y) => y.regularValue)} fill="none" stroke="#DC2626" strokeWidth="2.2" />
          <text x={padL} y={h - 6} fontSize="10" fill="var(--ink-muted)" className="font-mono">Year 1</text>
          <text x={w - padR} y={h - 6} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono">
            Year {horizonYears}
          </text>
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Actual Historical Direct vs Regular Comparison */}
      <section className="axiom-card rounded-3xl p-5 sm:p-6">
        <div className="mb-3">
          <span className="micro-label">Section 1 · Actual Historical NAV Comparison</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            Direct Plan vs Regular Plan (Independent NAV Histories)
          </h2>
        </div>

        {pairedLoading ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs text-[var(--ink-muted)]">
            Loading paired scheme variant from AMFI/MFapi…
          </div>
        ) : !directVsReg || directVsReg.directFinalValue == null ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs text-[var(--ink-secondary)]">
            {counterpart
              ? 'Insufficient synchronized NAV overlap between Direct and Regular variants.'
              : 'No verified paired Direct/Regular variant found in the same scheme family. Use the hypothetical Expense Ratio & Fee Drag Simulator below to explore expense impact.'}
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-[var(--ink-secondary)]">
              Synchronized period: <strong className="font-mono text-[var(--ink-primary)]">{formatDdMmmYyyy(directVsReg.fromDate)}</strong> to{' '}
              <strong className="font-mono text-[var(--ink-primary)]">{formatDdMmmYyyy(directVsReg.toDate)}</strong> · Initial ₹{initialInvestment.toLocaleString('en-IN')} + ₹{monthlySip.toLocaleString('en-IN')}/mo SIP.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase text-[var(--ink-muted)]">
                    <th className="py-2 text-left font-sans">Metric</th>
                    <th className="px-2 py-2 text-right font-sans">Direct Plan</th>
                    <th className="px-2 py-2 text-right font-sans">Regular Plan</th>
                    <th className="px-2 py-2 text-right font-sans">Difference (Direct − Regular)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[var(--border-hairline)]">
                    <td className="py-2 font-sans text-[var(--ink-secondary)]">Latest NAV</td>
                    <td className="px-2 py-2 text-right">{formatNav(directVsReg.directScheme.latestNav)}</td>
                    <td className="px-2 py-2 text-right">{formatNav(directVsReg.regularScheme.latestNav)}</td>
                    <td className="px-2 py-2 text-right">—</td>
                  </tr>
                  <tr className="border-b border-[var(--border-hairline)]">
                    <td className="py-2 font-sans text-[var(--ink-secondary)]">Total Contributions</td>
                    <td className="px-2 py-2 text-right">{formatInrCompact(directVsReg.totalContributions)}</td>
                    <td className="px-2 py-2 text-right">{formatInrCompact(directVsReg.totalContributions)}</td>
                    <td className="px-2 py-2 text-right">₹0</td>
                  </tr>
                  <tr className="border-b border-[var(--border-hairline)]">
                    <td className="py-2 font-sans font-semibold text-[var(--ink-primary)]">Ending Market Value</td>
                    <td className="px-2 py-2 text-right font-bold text-[var(--ink-primary)]">{formatInrCompact(directVsReg.directFinalValue)}</td>
                    <td className="px-2 py-2 text-right text-[var(--ink-primary)]">{formatInrCompact(directVsReg.regularFinalValue)}</td>
                    <td className="px-2 py-2 text-right font-bold" style={{ color: (directVsReg.wealthDifference ?? 0) >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
                      {formatInrCompact(directVsReg.wealthDifference)}
                    </td>
                  </tr>
                  <tr className="border-b border-[var(--border-hairline)]">
                    <td className="py-2 font-sans text-[var(--ink-secondary)]">Total Gain</td>
                    <td className="px-2 py-2 text-right">{formatInrCompact(directVsReg.directGain)}</td>
                    <td className="px-2 py-2 text-right">{formatInrCompact(directVsReg.regularGain)}</td>
                    <td className="px-2 py-2 text-right">{formatInrCompact(directVsReg.wealthDifference)}</td>
                  </tr>
                  <tr className="border-b border-[var(--border-hairline)]">
                    <td className="py-2 font-sans text-[var(--ink-secondary)]">SIP XIRR</td>
                    <td className="px-2 py-2 text-right">{formatPct2(directVsReg.directXirrPct, true)}</td>
                    <td className="px-2 py-2 text-right">{formatPct2(directVsReg.regularXirrPct, true)}</td>
                    <td className="px-2 py-2 text-right">
                      {directVsReg.directXirrPct != null && directVsReg.regularXirrPct != null
                        ? formatPp(directVsReg.directXirrPct - directVsReg.regularXirrPct)
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-sans text-[var(--ink-secondary)]">Annualized NAV Return</td>
                    <td className="px-2 py-2 text-right">{formatPct2(directVsReg.directAnnualizedPct, true)}</td>
                    <td className="px-2 py-2 text-right">{formatPct2(directVsReg.regularAnnualizedPct, true)}</td>
                    <td className="px-2 py-2 text-right">{formatPp(directVsReg.cagrDiffPp)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-3 space-y-1 text-[11px] text-[var(--ink-muted)]">
              {directVsReg.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
              <p className="text-[var(--ink-secondary)]">
                <strong>Switch disclosure:</strong> {directVsReg.switchDisclosure}
              </p>
            </div>
          </>
        )}
      </section>

      {/* 2. Hypothetical Expense Ratio & Fee Drag Calculator */}
      <section className="axiom-card space-y-4 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="micro-label">Section 2 · Hypothetical Projection (Not Historical)</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              Expense Ratio &amp; Long-Term Fee Drag Calculator
            </h2>
          </div>
          <div className="flex flex-wrap gap-1">
            {HORIZON_PRESETS.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setHorizonYears(yr)}
                className={`rounded-lg px-2 py-1 font-mono text-[10px] font-semibold ${
                  horizonYears === yr
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {yr}Y
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Initial (₹)
            <input type="number" min={0} step={25000} value={initialInvestment} onChange={(e) => setInitialInvestment(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Monthly SIP (₹)
            <input type="number" min={0} step={1000} value={monthlySip} onChange={(e) => setMonthlySip(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Step-Up %
            <input type="number" min={0} max={50} value={annualStepUpPct} onChange={(e) => setAnnualStepUpPct(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Gross Return %
            <input type="number" min={0} max={30} step={0.5} value={grossAnnualReturnPct} onChange={(e) => setGrossAnnualReturnPct(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Direct TER %
            <input type="number" min={0} max={5} step={0.05} value={directTerPct} onChange={(e) => setDirectTerPct(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Regular TER %
            <input type="number" min={0} max={5} step={0.05} value={regularTerPct} onChange={(e) => setRegularTerPct(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Timing
            <select value={timing} onChange={(e) => setTiming(e.target.value as 'beginning' | 'end')} className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]">
              <option value="end">End of Month</option>
              <option value="beginning">Start of Month</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Total Contributed', formatInrCompact(drag.totalContributions)],
            ['Gross Value (0% TER)', formatInrCompact(drag.grossFinalValue)],
            ['Direct Plan Value', formatInrCompact(drag.directFinalValue)],
            ['Regular Plan Value', formatInrCompact(drag.regularFinalValue)],
            ['Wealth Gap (D − R)', formatInrCompact(drag.wealthDifference)],
            ['Regular Lost Comp.', formatInrCompact(drag.regularLostCompounding)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">{k}</div>
              <div className="mt-1 font-mono text-sm font-bold text-[var(--ink-primary)] tabular-nums">{v}</div>
            </div>
          ))}
        </div>

        {renderDragChart()}

        <div className="flex flex-wrap gap-4 text-[11px] text-[var(--ink-secondary)]">
          <span>
            Direct eff. return: <strong className="font-mono text-[var(--ink-primary)]">{drag.directEffectiveAnnualReturnPct.toFixed(2)}%</strong> · Fees deducted: <strong className="font-mono">{formatInrCompact(drag.directExpensesDeducted)}</strong>
          </span>
          <span>
            Regular eff. return: <strong className="font-mono text-[var(--ink-primary)]">{drag.regularEffectiveAnnualReturnPct.toFixed(2)}%</strong> · Fees deducted: <strong className="font-mono">{formatInrCompact(drag.regularExpensesDeducted)}</strong>
          </span>
        </div>
        <p className="text-[11px] text-[var(--ink-muted)]">{drag.methodologyNote}</p>
      </section>
    </div>
  );
}
