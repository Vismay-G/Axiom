import { Info } from 'lucide-react';
import { formatCompactScale } from '../../engine/valuation';
import { ConceptLabel } from '../../components/TermPopover';
import type { SnapshotModel } from '../types/snapshot';

interface StatRowItem {
  id: string;
  label: string;
  value: string;
  tipTitle: string;
  tipDef: string;
  tipBadge?: string;
}

function buildEquityStats(model: Extract<SnapshotModel, { kind: 'equity' }>): StatRowItem[] {
  const t = model.rawTicker;
  const isBank = model.category === 'bank_nbfc';
  const shares = Math.max(0.001, t.dilutedShares);
  const sym = t.currencySymbol;
  const unit = t.unitLabel;

  const mcap = t.marketCap && t.marketCap > 0 ? t.marketCap : t.spotPrice * t.dilutedShares;
  const reportingPeriod = t.provenance?.reportingPeriod || 'FY';
  const hasTrailingEps = t.trailingEps != null && Number.isFinite(t.trailingEps) && t.trailingEps !== 0;
  const eps = hasTrailingEps ? t.trailingEps! : t.ltmNetIncome / shares;
  const epsLabel = hasTrailingEps
    ? 'EPS (TTM)'
    : /^\d{4}$/.test(reportingPeriod)
      ? `EPS (FY${reportingPeriod})`
      : 'EPS (Annual)';
  const roe =
    t.roePct !== undefined && t.roePct !== null
      ? t.roePct
      : t.currentBookValue > 0
        ? (t.ltmNetIncome / t.currentBookValue) * 100
        : null;
  const opMargin =
    t.operatingMarginPct !== undefined && t.operatingMarginPct !== null
      ? t.operatingMarginPct
      : t.ltmRevenue > 0
        ? (t.ltmEbit / t.ltmRevenue) * 100
        : null;
  const revGrowth =
    t.revenueGrowthPct !== undefined && t.revenueGrowthPct !== null
      ? t.revenueGrowthPct
      : t.historical.length >= 2 && t.historical[t.historical.length - 2].revenue > 0
        ? ((t.historical[t.historical.length - 1].revenue -
            t.historical[t.historical.length - 2].revenue) /
            t.historical[t.historical.length - 2].revenue) *
          100
        : null;
  const capitalEmployed = t.currentBookValue + t.totalDebt;
  const roce = isBank
    ? null
    : t.rocePct !== undefined
      ? t.rocePct
      : capitalEmployed > 0 && t.ltmEbit !== 0
        ? (t.ltmEbit / capitalEmployed) * 100
        : null;
  const debtToEquity =
    !isBank && t.currentBookValue > 0 ? t.totalDebt / t.currentBookValue : null;

  const rangeStr =
    t.week52Low > 0 && t.week52High > 0
      ? `${sym}${t.week52Low.toLocaleString('en-US', { maximumFractionDigits: 0 })} – ${sym}${t.week52High.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
      : 'N/A';

  if (isBank) {
    return [
      {
        id: 'mcap',
        label: 'Market cap',
        value: mcap > 0 ? formatCompactScale(mcap, sym, unit) : 'N/A',
        tipTitle: 'Market Capitalisation',
        tipDef: 'Total market value of all diluted equity shares (Spot Price × Diluted Shares).',
      },
      {
        id: 'pe',
        label: 'P/E (TTM)',
        value: t.ltmNetIncome > 0 && t.peRatio > 0 ? `${t.peRatio.toFixed(1)}×` : 'N/A',
        tipTitle: 'Price-to-Earnings (Trailing)',
        tipDef: 'Share price relative to trailing 12-month earnings per share. Marked N/A if earnings are negative.',
      },
      {
        id: 'pb',
        label: 'Price / Book',
        value: t.pbRatio > 0 ? `${t.pbRatio.toFixed(2)}×` : 'N/A',
        tipTitle: 'Price-to-Book Ratio (P/B)',
        tipDef: 'Primary bank valuation multiple comparing share price against net book equity per share.',
      },
      {
        id: 'roe',
        label: 'ROE (TTM)',
        value: roe !== null ? `${roe.toFixed(1)}%` : 'N/A',
        tipTitle: 'Return on Equity',
        tipDef: 'Trailing net income divided by shareholders’ equity — measures core banking profitability.',
      },
      {
        id: 'roa',
        label: 'ROA (TTM)',
        value: t.roaPct !== undefined && t.roaPct !== null ? `${t.roaPct.toFixed(2)}%` : 'N/A',
        tipTitle: 'Return on Assets',
        tipDef: 'Net profit generated per unit of total bank assets.',
      },
      {
        id: 'revgrowth',
        label: 'Revenue growth',
        value: revGrowth !== null ? `${revGrowth >= 0 ? '+' : ''}${revGrowth.toFixed(1)}%` : 'N/A',
        tipTitle: 'Revenue Growth (YoY)',
        tipDef: 'Year-over-year percentage change in net interest and fee revenue.',
      },
      {
        id: 'range52',
        label: '52-week range',
        value: rangeStr,
        tipTitle: '52-Week Trading Range',
        tipDef: 'Lowest and highest closing/intraday prices observed over the past 52 weeks.',
      },
    ];
  }

  return [
    {
      id: 'mcap',
      label: 'Market cap',
      value: mcap > 0 ? formatCompactScale(mcap, sym, unit) : 'N/A',
      tipTitle: 'Market Capitalisation',
      tipDef: 'Total equity market value (Spot Price × Diluted Shares).',
    },
    {
      id: 'pe',
      label: 'P/E (TTM)',
      value:
        (hasTrailingEps ? t.trailingEps! > 0 : t.ltmNetIncome > 0) && t.peRatio > 0
          ? `${t.peRatio.toFixed(1)}×`
          : 'N/A',
      tipTitle: 'Price-to-Earnings (Trailing)',
      tipDef: 'Share price divided by trailing 12-month EPS. Omitted when earnings are negative.',
    },
    {
      id: 'eps',
      label: epsLabel,
      value: Number.isFinite(eps) ? `${sym}${eps.toFixed(2)}` : 'N/A',
      tipTitle: hasTrailingEps ? 'Earnings Per Share (TTM)' : `Earnings Per Share (${epsLabel})`,
      tipDef: hasTrailingEps
        ? 'Trailing 12-month diluted EPS reported by market data feed (matches TTM P/E).'
        : 'Annual net income attributable to equity divided by diluted shares.',
    },
    {
      id: 'evebitda',
      label: 'EV / EBITDA',
      value: t.evEbitdaRatio > 0 ? `${t.evEbitdaRatio.toFixed(1)}×` : 'N/A',
      tipTitle: 'Enterprise Value / EBITDA',
      tipDef: 'Capital-structure-neutral valuation multiple comparing Enterprise Value to operating cash earnings.',
    },
    {
      id: 'roe',
      label: 'ROE (TTM)',
      value: roe !== null ? `${roe.toFixed(1)}%` : 'N/A',
      tipTitle: 'Return on Equity',
      tipDef: 'Net income generated as a percentage of shareholders’ equity.',
    },
    {
      id: 'roce',
      label: 'ROCE',
      value: roce !== null ? `${roce.toFixed(1)}%` : 'N/A',
      tipTitle: 'Return on Capital Employed',
      tipDef: 'Operating profit (EBIT) divided by Capital Employed (Book Equity + Total Debt).',
    },
    {
      id: 'opmargin',
      label: 'Operating margin',
      value: opMargin !== null ? `${opMargin.toFixed(1)}%` : 'N/A',
      tipTitle: 'Operating Margin (EBIT %)',
      tipDef: 'Operating profit (EBIT) expressed as a percentage of revenue.',
    },
    {
      id: 'de',
      label: 'Debt / Equity',
      value: debtToEquity !== null ? `${debtToEquity.toFixed(2)}×` : 'N/A',
      tipTitle: 'Debt-to-Equity Ratio',
      tipDef: 'Total financial debt divided by book value of equity — measures balance-sheet leverage.',
    },
    {
      id: 'revgrowth',
      label: 'Revenue growth',
      value: revGrowth !== null ? `${revGrowth >= 0 ? '+' : ''}${revGrowth.toFixed(1)}%` : 'N/A',
      tipTitle: 'Revenue Growth (YoY)',
      tipDef: 'Latest annual top-line revenue percentage change.',
    },
    {
      id: 'range52',
      label: '52-week range',
      value: rangeStr,
      tipTitle: '52-Week Trading Range',
      tipDef: 'Low-to-high price band recorded over the trailing 52 weeks.',
    },
  ];
}

function buildFundStats(model: Extract<SnapshotModel, { kind: 'fund' }>): StatRowItem[] {
  const f = model.rawFund;
  const p1 = model.performance.find((p) => p.period === '1Y');
  const p3 = model.performance.find((p) => p.period === '3Y');
  const p5 = model.performance.find((p) => p.period === '5Y');
  return [
    {
      id: 'nav',
      label: f.plan === 'ETF' ? 'Market price' : 'Latest NAV',
      value: model.latestNavFormatted,
      tipTitle: 'Net Asset Value (NAV)',
      tipDef: 'Per-unit market value of fund holdings minus expenses as of the latest reporting date.',
    },
    {
      id: 'ret1y',
      label: '1Y return',
      value: p1?.formatted || 'N/A',
      tipTitle: '1-Year Trailing Return',
      tipDef: 'Annualised NAV return over the past 12 months.',
    },
    {
      id: 'cagr3y',
      label: '3Y CAGR',
      value: p3?.formatted || 'N/A',
      tipTitle: '3-Year Compound Annual Growth Rate',
      tipDef: 'Smoothed annual return compounded over the trailing 3 years.',
    },
    {
      id: 'cagr5y',
      label: '5Y CAGR',
      value: p5?.formatted || 'N/A',
      tipTitle: '5-Year Compound Annual Growth Rate',
      tipDef: 'Smoothed annual return compounded over the trailing 5 years.',
    },
    {
      id: 'plan',
      label: 'Share class / Plan',
      value: f.plan,
      tipTitle: 'Direct vs. Regular Plan',
      tipDef: 'Direct plans avoid distributor commissions (~0.6–1.2% lower annual expense drag than Regular plans).',
    },
    {
      id: 'cat',
      label: 'Category',
      value: f.category || 'Mutual Fund',
      tipTitle: 'Fund Classification',
      tipDef: 'Regulatory scheme category defining equity, debt, or hybrid allocation mandate.',
    },
  ];
}

function buildCryptoStats(model: Extract<SnapshotModel, { kind: 'crypto' }>): StatRowItem[] {
  return model.keyMetrics.map((m) => ({
    id: m.id,
    label: m.label,
    value: m.value,
    tipTitle: m.label,
    tipDef: m.plainExplanation,
    tipBadge: m.evidenceRef,
  }));
}

interface SnapshotKeyStatisticsProps {
  model: SnapshotModel;
}

export function SnapshotKeyStatistics({ model }: SnapshotKeyStatisticsProps) {
  const items =
    model.kind === 'equity'
      ? buildEquityStats(model)
      : model.kind === 'fund'
        ? buildFundStats(model)
        : buildCryptoStats(model);

  return (
    <section
      id="snapshot-fundamentals"
      className="scroll-mt-14 border-t border-[var(--border-divider)] pt-7"
    >
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[22px] font-semibold tracking-tight text-[var(--ink-primary)]">
          Key statistics
        </h2>
        <span className="text-xs text-[var(--ink-muted)]">
          Hover or tap <Info className="inline h-3 w-3" /> for definitions &amp; formulas
        </span>
      </div>

      {/* Borderless 3-column desktop / 2-column mobile statistic rows */}
      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex min-h-[46px] items-center justify-between gap-3 border-b border-[var(--border-hairline)]/80 py-2.5"
          >
            <ConceptLabel
              title={item.tipTitle}
              definition={item.tipDef}
              badgeText={item.tipBadge}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-normal text-[var(--ink-secondary)]"
            >
              <span>{item.label}</span>
              <Info className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] opacity-65" />
            </ConceptLabel>
            <span className="shrink-0 whitespace-nowrap font-mono text-[14px] font-semibold text-[var(--ink-primary)] tabular-nums">
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
