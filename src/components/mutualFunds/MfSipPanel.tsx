import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  computeHistoricalSipAnalysis,
  formatDdMmmYyyy,
  formatInrCompact,
  formatInrGrouped,
  formatNav,
  formatPct2,
} from '../../mutualFunds';
import { shift } from '../../portfolio/analytics';
import type { MutualFundNavPoint, MutualFundProfile } from '../../types/valuation';

interface MfSipPanelProps {
  fund: MutualFundProfile;
  fullHistory: MutualFundNavPoint[];
  onLaunchVirtualSip: (amount: number, mode: 'invest' | 'simulate') => void;
  onJumpToCompare: () => void;
}

export function MfSipPanel({
  fund,
  fullHistory,
  onLaunchVirtualSip,
  onJumpToCompare,
}: MfSipPanelProps) {
  const history = fullHistory.length > fund.history.length ? fullHistory : fund.history;
  const latestDate = history.at(-1)?.date || new Date().toISOString().slice(0, 10);
  const earliestDate = history[0]?.date || shift(latestDate, 36);

  const [frequency, setFrequency] = useState<'Weekly' | 'Monthly' | 'Quarterly'>('Monthly');
  const [sipAmount, setSipAmount] = useState(5000);
  const [lumpSum, setLumpSum] = useState(0);
  const [stepUpPct, setStepUpPct] = useState(0);
  const [yearsBack, setYearsBack] = useState<number>(3);
  const [stampDutyPct, setStampDutyPct] = useState(0.005);
  const [skipDatesRaw, setSkipDatesRaw] = useState('');

  const startDate = useMemo(() => {
    const candidate = shift(latestDate, yearsBack * 12);
    return candidate < earliestDate ? earliestDate : candidate;
  }, [latestDate, earliestDate, yearsBack]);

  const skipDates = useMemo(
    () =>
      skipDatesRaw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)),
    [skipDatesRaw],
  );

  const sipRes = useMemo(
    () =>
      computeHistoricalSipAnalysis({
        navPoints: history,
        startDate,
        endDate: latestDate,
        frequency,
        lumpSum,
        sipAmount,
        annualStepUpPct: stepUpPct,
        stampDutyPct,
        skipDates,
      }),
    [history, startDate, latestDate, frequency, lumpSum, sipAmount, stepUpPct, stampDutyPct, skipDates],
  );

  // Equal-cash-flow Lump Sum comparison (exact same total capital invested at startDate)
  const lumpComparison = useMemo(() => {
    if (sipRes.totalInvested <= 0) return null;
    return computeHistoricalSipAnalysis({
      navPoints: history,
      startDate,
      endDate: latestDate,
      frequency: 'Monthly',
      lumpSum: sipRes.totalInvested,
      sipAmount: 0,
      stampDutyPct,
    });
  }, [history, startDate, latestDate, sipRes.totalInvested, stampDutyPct]);

  // Fixed vs +10% Step-Up comparison
  const stepUpComparison = useMemo(
    () =>
      computeHistoricalSipAnalysis({
        navPoints: history,
        startDate,
        endDate: latestDate,
        frequency,
        lumpSum,
        sipAmount,
        annualStepUpPct: 10,
        stampDutyPct,
      }),
    [history, startDate, latestDate, frequency, lumpSum, sipAmount, stampDutyPct],
  );

  const exportCsv = () => {
    const header = ['#', 'Scheduled', 'NAV Date', 'Amount', 'NAV', 'Charge', 'Units', 'Cumulative Units', 'Value', 'Status'];
    const rows = sipRes.installments.map((r) => [
      r.installmentNo,
      r.scheduledDate,
      r.actualNavDate,
      r.amount.toFixed(2),
      r.nav.toFixed(4),
      r.charge.toFixed(2),
      r.units.toFixed(4),
      r.cumulativeUnits.toFixed(4),
      r.marketValue.toFixed(2),
      r.status,
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fund.name.replace(/[^a-z0-9]+/gi, '_')}_SIP_Schedule.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <section className="axiom-card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="micro-label">Historical SIP Intelligence</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              Actual NAV Backtest ({formatDdMmmYyyy(startDate)} – {formatDdMmmYyyy(latestDate)})
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onLaunchVirtualSip(sipAmount, 'simulate')}
              className="h-9 rounded-xl bg-[var(--accent-solid-bg)] px-3.5 text-xs font-semibold text-[var(--accent-solid-ink)]"
            >
              Open in Historical Simulator
            </button>
            <button
              type="button"
              onClick={onJumpToCompare}
              className="h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
            >
              Compare Funds
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-secondary)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
            Frequency
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as 'Weekly' | 'Monthly' | 'Quarterly')}
              className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]"
            >
              <option value="Weekly">Weekly</option>
              <option value="Monthly">Monthly</option>
              <option value="Quarterly">Quarterly</option>
            </select>
          </label>
          <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
            SIP Amount (₹)
            <input
              type="number"
              min={0}
              step={500}
              value={sipAmount}
              onChange={(e) => setSipAmount(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--ink-primary)]"
            />
          </label>
          <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
            Initial Lump Sum (₹)
            <input
              type="number"
              min={0}
              step={10000}
              value={lumpSum}
              onChange={(e) => setLumpSum(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--ink-primary)]"
            />
          </label>
          <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
            Annual Step-Up %
            <input
              type="number"
              min={0}
              max={50}
              value={stepUpPct}
              onChange={(e) => setStepUpPct(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--ink-primary)]"
            />
          </label>
          <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
            Lookback Horizon
            <select
              value={yearsBack}
              onChange={(e) => setYearsBack(Number(e.target.value))}
              className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]"
            >
              <option value={1}>1 Year</option>
              <option value={3}>3 Years</option>
              <option value={5}>5 Years</option>
              <option value={7}>7 Years</option>
              <option value={10}>10 Years</option>
              <option value={20}>MAX Available</option>
            </select>
          </label>
          <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
            Stamp Duty %
            <input
              type="number"
              min={0}
              step={0.005}
              value={stampDutyPct}
              onChange={(e) => setStampDutyPct(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--ink-primary)]"
            />
          </label>
        </div>

        <label className="mt-3 block text-[11px] font-medium text-[var(--ink-secondary)]">
          Skip specific installment dates (comma-separated YYYY-MM-DD, optional)
          <input
            type="text"
            value={skipDatesRaw}
            onChange={(e) => setSkipDatesRaw(e.target.value)}
            placeholder="e.g. 2025-03-01, 2025-09-01"
            className="mt-1 h-8 w-full max-w-md rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
          />
        </label>

        {/* KPI Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            ['Installments', String(sipRes.totalInstallments)],
            ['Total Invested', formatInrCompact(sipRes.totalInvested)],
            ['Current Value', formatInrCompact(sipRes.currentValue)],
            ['Total Gain', formatInrCompact(sipRes.absoluteProfit)],
            ['Absolute Return', formatPct2(sipRes.absoluteReturnPct, true)],
            ['XIRR', formatPct2(sipRes.xirrPct, true)],
            ['Units', sipRes.unitsAccumulated.toFixed(4)],
            ['Avg Cost / Unit', formatNav(sipRes.avgAcquisitionCost)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">{k}</div>
              <div
                className="mt-1 font-mono text-xs font-bold tabular-nums"
                style={{
                  color:
                    k === 'Total Gain' || k === 'Absolute Return' || k === 'XIRR'
                      ? sipRes.absoluteProfit >= 0
                        ? 'var(--pos-ink)'
                        : 'var(--neg-ink)'
                      : 'var(--ink-primary)',
                }}
              >
                {v}
              </div>
            </div>
          ))}
        </div>

        {/* Equal-Cash-Flow Comparisons */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {lumpComparison && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                SIP vs Upfront Lump Sum (Same Total Capital)
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                <div>
                  <div className="font-sans text-[11px] text-[var(--ink-muted)]">Your SIP</div>
                  <div className="font-bold text-[var(--ink-primary)]">{formatInrCompact(sipRes.currentValue)}</div>
                  <div className="text-[11px] text-[var(--ink-secondary)]">XIRR {formatPct2(sipRes.xirrPct, true)}</div>
                </div>
                <div>
                  <div className="font-sans text-[11px] text-[var(--ink-muted)]">Upfront Lump Sum</div>
                  <div className="font-bold text-[var(--ink-primary)]">{formatInrCompact(lumpComparison.currentValue)}</div>
                  <div className="text-[11px] text-[var(--ink-secondary)]">XIRR {formatPct2(lumpComparison.xirrPct, true)}</div>
                </div>
              </div>
              <p className="mt-2 text-[10px] text-[var(--ink-muted)]">
                Upfront lump sum deploys capital earlier than staggered SIPs; historical winners vary by market regime and do not guarantee future results.
              </p>
            </div>
          )}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Fixed vs +10% Annual Step-Up SIP
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div>
                <div className="font-sans text-[11px] text-[var(--ink-muted)]">Current ({stepUpPct}% step-up)</div>
                <div className="font-bold text-[var(--ink-primary)]">{formatInrCompact(sipRes.currentValue)}</div>
                <div className="text-[11px] text-[var(--ink-secondary)]">Invested {formatInrCompact(sipRes.totalInvested)}</div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-[var(--ink-muted)]">10% Step-Up</div>
                <div className="font-bold text-[var(--ink-primary)]">{formatInrCompact(stepUpComparison.currentValue)}</div>
                <div className="text-[11px] text-[var(--ink-secondary)]">Invested {formatInrCompact(stepUpComparison.totalInvested)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Installment-Level Ledger */}
        <div className="mt-5">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Installment Breakdown (Recent {Math.min(24, sipRes.installments.length)} of {sipRes.installments.length})
          </h3>
          <div className="max-h-72 overflow-auto rounded-2xl border border-[var(--border-hairline)]">
            <table className="w-full min-w-[640px] border-collapse text-xs font-mono tabular-nums">
              <thead className="sticky top-0 bg-[var(--bg-surface)] text-[10px] uppercase text-[var(--ink-muted)]">
                <tr>
                  <th className="px-3 py-2 text-left">#</th>
                  <th className="px-2 py-2 text-left">NAV Date</th>
                  <th className="px-2 py-2 text-right">Amount</th>
                  <th className="px-2 py-2 text-right">NAV</th>
                  <th className="px-2 py-2 text-right">Units</th>
                  <th className="px-2 py-2 text-right">Cum. Value</th>
                  <th className="px-3 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {[...sipRes.installments].reverse().slice(0, 24).map((r) => (
                  <tr key={r.installmentNo} className="border-t border-[var(--border-hairline)]">
                    <td className="px-3 py-1.5 text-[var(--ink-muted)]">{r.installmentNo}</td>
                    <td className="px-2 py-1.5 text-[var(--ink-primary)]">{formatDdMmmYyyy(r.actualNavDate)}</td>
                    <td className="px-2 py-1.5 text-right text-[var(--ink-primary)]">{formatInrGrouped(r.amount)}</td>
                    <td className="px-2 py-1.5 text-right text-[var(--ink-secondary)]">{r.nav ? formatNav(r.nav) : '—'}</td>
                    <td className="px-2 py-1.5 text-right text-[var(--ink-secondary)]">{r.units.toFixed(3)}</td>
                    <td className="px-2 py-1.5 text-right font-semibold text-[var(--ink-primary)]">{formatInrGrouped(r.marketValue)}</td>
                    <td className="px-3 py-1.5 text-right font-sans text-[10px] text-[var(--ink-muted)]">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
