import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  evaluateIncomeGoal,
  runPassiveIncomeForecast,
  simulateDripComparison,
} from '../../calendar/forecastEngine';
import { formatMoney } from '../../calendar/storage';
import type { IncomeGoal } from '../../calendar/types';
import { MetricTile } from './calendarUi';

interface CalendarForecastTabProps {
  currency: string;
  trailingAnnualIncome: number;
  confirmedUpcomingYear1: number;
  goals: IncomeGoal[];
  onSaveGoals: (goals: IncomeGoal[]) => void;
}

export function CalendarForecastTab({
  currency,
  trailingAnnualIncome,
  confirmedUpcomingYear1,
  goals,
  onSaveGoals,
}: CalendarForecastTabProps) {
  const [section, setSection] = useState<'forecast' | 'drip' | 'goals'>('forecast');

  // Forecast assumptions
  const [horizonYears, setHorizonYears] = useState(5);
  const [startingRunRate, setStartingRunRate] = useState(Math.max(12000, Math.round(trailingAnnualIncome)));
  const [divGrowthPct, setDivGrowthPct] = useState(7);
  const [addAnnualInv, setAddAnnualInv] = useState(120000);
  const [reinvest, setReinvest] = useState(true);
  const [reinvYieldPct, setReinvYieldPct] = useState(3.5);
  const [inflationPct, setInflationPct] = useState(5);
  const [withholdingPct, setWithholdingPct] = useState(10);

  const scenarios = useMemo(
    () =>
      runPassiveIncomeForecast({
        horizonYears,
        startingAnnualRunRate: startingRunRate,
        confirmedUpcomingYear1: Math.min(confirmedUpcomingYear1, startingRunRate),
        dividendGrowthPct: divGrowthPct,
        additionalAnnualInvestment: addAnnualInv,
        reinvestDividends: reinvest,
        expectedReinvestmentYieldPct: reinvYieldPct,
        inflationPct,
        withholdingTaxPct: withholdingPct,
      }),
    [horizonYears, startingRunRate, confirmedUpcomingYear1, divGrowthPct, addAnnualInv, reinvest, reinvYieldPct, inflationPct, withholdingPct],
  );

  const baseScenario = scenarios[1];
  const maxYearVal = Math.max(1, ...scenarios.flatMap((s) => s.years.map((y) => y.netAnnualIncome)));

  // DRIP Simulator inputs
  const [dripInitial, setDripInitial] = useState(100000);
  const [dripPrice, setDripPrice] = useState(200);
  const [dripEndPrice, setDripEndPrice] = useState(310);
  const [dripDps, setDripDps] = useState(8);
  const [dripYears, setDripYears] = useState(5);
  const [dripFractional, setDripFractional] = useState(false);
  const [dripFeePct, setDripFeePct] = useState(0);

  const dripResults = useMemo(() => {
    const events = [];
    for (let y = 1; y <= dripYears; y++) {
      const p = dripPrice + ((dripEndPrice - dripPrice) * y) / dripYears;
      events.push({
        paymentDate: `${2021 + y}-06-15`,
        dividendPerShare: Number((dripDps * Math.pow(1.06, y - 1)).toFixed(2)),
        reinvestmentPrice: Number(p.toFixed(2)),
      });
    }
    return simulateDripComparison({
      startDate: '2021-01-01',
      endDate: `${2021 + dripYears}-12-31`,
      initialInvestment: dripInitial,
      initialPrice: dripPrice,
      endingPrice: dripEndPrice,
      events,
      allowFractional: dripFractional,
      feePct: dripFeePct,
    });
  }, [dripInitial, dripPrice, dripEndPrice, dripDps, dripYears, dripFractional, dripFeePct]);

  // Goal creator
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalMonthly, setNewGoalMonthly] = useState('25000');
  const [newGoalYield, setNewGoalYield] = useState('4');

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const monthly = Number(newGoalMonthly);
    const yld = Number(newGoalYield);
    if (!Number.isFinite(monthly) || monthly <= 0 || !Number.isFinite(yld) || yld <= 0) return;
    onSaveGoals([
      ...goals,
      {
        id: crypto.randomUUID(),
        name: newGoalName.trim() || `${formatMoney(monthly, currency)}/mo Goal`,
        targetMonthlyIncome: monthly,
        currency,
        assumedAnnualYieldPct: yld,
        inflationPct: 5,
        horizonYears: 10,
        createdAt: new Date().toISOString(),
      },
    ]);
    setNewGoalName('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-1 w-fit">
        {(
          [
            ['forecast', 'Passive Income Forecast'],
            ['drip', 'DRIP Reinvestment Simulator'],
            ['goals', 'Income Goals'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              section === id
                ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'forecast' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile label="Base Year 1 Net" value={formatMoney(baseScenario.year1Net, currency)} sub={`Avg ${formatMoney(baseScenario.year1Net / 12, currency)}/mo`} badge="Base" />
            <MetricTile label={`Year ${horizonYears} Net`} value={formatMoney(baseScenario.finalYearNet, currency)} sub={`Real: ${formatMoney(baseScenario.finalYearRealNet, currency)}`} tone="positive" />
            <MetricTile label="Cumulative Net" value={formatMoney(baseScenario.cumulativeNet, currency)} sub={`${horizonYears}-year projection`} />
            <MetricTile label="Reinvestment Lift" value={formatMoney(baseScenario.totalReinvestmentIncrement, currency)} sub={reinvest ? 'Compounding enabled' : 'Reinvestment off'} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="axiom-card space-y-3 rounded-2xl p-4 text-xs xl:col-span-4">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">Forecast Assumptions</h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Scenarios are mathematical projections — never guaranteed. Confirmed Year 1 payouts ({formatMoney(confirmedUpcomingYear1, currency)}) are separated from run-rate extrapolation to prevent double-counting.
              </p>
              <label className="block">
                <span className="text-[11px] text-[var(--ink-secondary)]">Horizon (Years): <strong className="font-mono">{horizonYears}Y</strong></span>
                <div className="mt-1 flex gap-1">
                  {[1, 3, 5, 10].map((y) => (
                    <button key={y} type="button" onClick={() => setHorizonYears(y)} className={`flex-1 rounded-md py-1 font-mono text-[11px] font-semibold ${horizonYears === y ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'border border-[var(--border-hairline)] text-[var(--ink-secondary)]'}`}>{y}Y</button>
                  ))}
                </div>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label>
                  <span className="text-[10px] text-[var(--ink-muted)]">Annual Run-Rate</span>
                  <input type="number" value={startingRunRate} onChange={(e) => setStartingRunRate(Number(e.target.value) || 0)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs" />
                </label>
                <label>
                  <span className="text-[10px] text-[var(--ink-muted)]">Div Growth (%/yr)</span>
                  <input type="number" step="0.5" value={divGrowthPct} onChange={(e) => setDivGrowthPct(Number(e.target.value) || 0)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs" />
                </label>
                <label>
                  <span className="text-[10px] text-[var(--ink-muted)]">Added Inv. / Yr</span>
                  <input type="number" value={addAnnualInv} onChange={(e) => setAddAnnualInv(Number(e.target.value) || 0)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs" />
                </label>
                <label>
                  <span className="text-[10px] text-[var(--ink-muted)]">Reinv. Yield (%)</span>
                  <input type="number" step="0.25" value={reinvYieldPct} onChange={(e) => setReinvYieldPct(Number(e.target.value) || 0)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs" />
                </label>
                <label>
                  <span className="text-[10px] text-[var(--ink-muted)]">Inflation (%)</span>
                  <input type="number" step="0.5" value={inflationPct} onChange={(e) => setInflationPct(Number(e.target.value) || 0)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs" />
                </label>
                <label>
                  <span className="text-[10px] text-[var(--ink-muted)]">Withholding (%)</span>
                  <input type="number" step="1" value={withholdingPct} onChange={(e) => setWithholdingPct(Number(e.target.value) || 0)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-xs" />
                </label>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-[11px] font-medium text-[var(--ink-primary)]">
                <input type="checkbox" checked={reinvest} onChange={(e) => setReinvest(e.target.checked)} className="accent-[var(--accent-solid-bg)]" />
                Reinvest net dividends automatically
              </label>
            </div>

            <div className="axiom-card rounded-2xl p-4 xl:col-span-8">
              <h3 className="mb-3 text-sm font-bold text-[var(--ink-primary)]">Conservative / Base / Optimistic Projection</h3>
              <div className="space-y-3">
                {baseScenario.years.map((yr, idx) => {
                  const cons = scenarios[0].years[idx].netAnnualIncome;
                  const opt = scenarios[2].years[idx].netAnnualIncome;
                  return (
                    <div key={yr.year} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="font-semibold text-[var(--ink-primary)]">Year {yr.year}</span>
                        <div className="flex gap-3 text-[11px]">
                          <span className="text-[var(--ink-muted)]">Low {formatMoney(cons, currency, true)}</span>
                          <span className="font-bold text-[var(--pos-ink)]">Base {formatMoney(yr.netAnnualIncome, currency, true)}</span>
                          <span className="text-[var(--ink-secondary)]">High {formatMoney(opt, currency, true)}</span>
                        </div>
                      </div>
                      <div className="relative h-3 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                        <div style={{ width: `${(opt / maxYearVal) * 100}%` }} className="absolute inset-y-0 left-0 rounded-full bg-[var(--pos-bg)] border border-[var(--pos-border)]" />
                        <div style={{ width: `${(yr.netAnnualIncome / maxYearVal) * 100}%`, backgroundColor: 'var(--pos-color)' }} className="absolute inset-y-0 left-0 rounded-full" />
                        <div style={{ width: `${(cons / maxYearVal) * 100}%` }} className="absolute inset-y-0 left-0 rounded-full bg-[#111113]/35 dark:bg-white/25" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : section === 'drip' ? (
        <div className="space-y-4">
          <div className="axiom-card grid grid-cols-2 gap-3 rounded-2xl p-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <label>
              <span className="text-[10px] text-[var(--ink-muted)]">Initial Capital</span>
              <input type="number" value={dripInitial} onChange={(e) => setDripInitial(Math.max(100, Number(e.target.value) || 0))} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)]">Start Price</span>
              <input type="number" value={dripPrice} onChange={(e) => setDripPrice(Math.max(1, Number(e.target.value) || 1))} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)]">End Price</span>
              <input type="number" value={dripEndPrice} onChange={(e) => setDripEndPrice(Math.max(1, Number(e.target.value) || 1))} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)]">Year-1 DPS</span>
              <input type="number" step="0.5" value={dripDps} onChange={(e) => setDripDps(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)]">Years</span>
              <input type="number" min="1" max="15" value={dripYears} onChange={(e) => setDripYears(Math.max(1, Math.min(15, Number(e.target.value) || 1)))} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ink-muted)]">Fee (%)</span>
              <input type="number" step="0.1" min="0" value={dripFeePct} onChange={(e) => setDripFeePct(Math.max(0, Number(e.target.value) || 0))} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono" />
            </label>
            <label className="col-span-2 inline-flex cursor-pointer items-center gap-2 text-[11px] text-[var(--ink-primary)]">
              <input type="checkbox" checked={dripFractional} onChange={(e) => setDripFractional(e.target.checked)} className="accent-[var(--accent-solid-bg)]" />
              Allow fractional share reinvestment (whole shares preserve residual cash)
            </label>
          </div>

          <div className="axiom-card overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <tr>
                    <th className="px-3 py-2.5">Strategy</th>
                    <th className="px-3 py-2.5 text-right">Initial Units</th>
                    <th className="px-3 py-2.5 text-right">Added Units</th>
                    <th className="px-3 py-2.5 text-right">Div. Received</th>
                    <th className="px-3 py-2.5 text-right">Residual Cash</th>
                    <th className="px-3 py-2.5 text-right">Ending Value</th>
                    <th className="px-3 py-2.5 text-right">vs Cash</th>
                    <th className="px-3 py-2.5 text-right">XIRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {dripResults.map((r) => (
                    <tr key={r.mode} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-3 py-2.5 font-semibold text-[var(--ink-primary)]">{r.label}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{r.initialUnits}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{r.additionalUnits}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatMoney(r.totalDividendsReceived, currency)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--ink-muted)]">{formatMoney(r.residualCash, currency)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-[var(--ink-primary)]">{formatMoney(r.endingValue, currency)}</td>
                      <td className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${r.incrementalWealth > 0 ? 'text-[var(--pos-ink)]' : 'text-[var(--ink-muted)]'}`}>
                        {r.incrementalWealth > 0 ? '+' : ''}{formatMoney(r.incrementalWealth, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                        {r.xirrPct !== null ? `${r.xirrPct.toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <form onSubmit={handleAddGoal} className="axiom-card flex flex-wrap items-end gap-3 rounded-2xl p-4 text-xs">
            <label className="min-w-[160px] flex-1">
              <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Goal Name</span>
              <input value={newGoalName} onChange={(e) => setNewGoalName(e.target.value)} placeholder="e.g., Monthly Living Expenses" className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3" />
            </label>
            <label className="w-36">
              <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Target / Month</span>
              <input type="number" min="1" value={newGoalMonthly} onChange={(e) => setNewGoalMonthly(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono" />
            </label>
            <label className="w-28">
              <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Assumed Yield %</span>
              <input type="number" step="0.25" min="0.5" value={newGoalYield} onChange={(e) => setNewGoalYield(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono" />
            </label>
            <button type="submit" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-4 text-xs font-semibold text-[var(--accent-solid-ink)]">
              <Plus className="h-3.5 w-3.5" /> Add Goal
            </button>
          </form>

          <p className="text-[11px] text-[var(--ink-muted)]">
            Required Capital = Target Annual Income ÷ Assumed Annual Yield. These figures are mathematical scenarios only — yields are never guaranteed and AXIOM does not recommend individual securities.
          </p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {goals.map((g) => {
              const prog = evaluateIncomeGoal({
                targetMonthlyIncome: g.targetMonthlyIncome,
                assumedAnnualYieldPct: g.assumedAnnualYieldPct,
                currentTrailingAnnualIncome: trailingAnnualIncome,
                inflationPct: g.inflationPct,
                horizonYears: g.horizonYears,
              });
              return (
                <div key={g.id} className="axiom-card space-y-3 rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[var(--ink-primary)]">{g.name}</h4>
                      <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                        Target {formatMoney(prog.targetMonthly, g.currency)}/mo ({formatMoney(prog.targetAnnual, g.currency)}/yr) @ {g.assumedAnnualYieldPct}% yield
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSaveGoals(goals.filter((x) => x.id !== g.id))}
                      aria-label="Remove goal"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--neg-ink)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between font-mono text-[11px]">
                      <span className="text-[var(--ink-secondary)]">Progress: {prog.progressPct}%</span>
                      <span className="text-[var(--ink-muted)]">Gap: {formatMoney(prog.remainingAnnualGap, g.currency)}/yr</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                      <div style={{ width: `${prog.progressPct}%`, backgroundColor: 'var(--pos-color)' }} className="h-full rounded-full" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Est. Capital Required</div>
                      <div className="font-mono font-bold tabular-nums text-[var(--ink-primary)]">{formatMoney(prog.requiredCapital, g.currency)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Inflation-Adj ({g.horizonYears}Y @ {g.inflationPct}%)</div>
                      <div className="font-mono font-semibold tabular-nums text-[var(--ink-secondary)]">{formatMoney(prog.inflationAdjustedRequiredCapital, g.currency)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
