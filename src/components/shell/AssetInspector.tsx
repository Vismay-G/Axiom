import {
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Link2,
  ListPlus,
  MoreHorizontal,
  NotebookPen,
  Sparkles,
  Star,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatTokenPrice, formatUsdCompact } from '../../engine/crypto';
import { isFinancialInstitution } from '../../engine/residualIncome';
import { resolveMarketStatus } from '../../intelligence/marketStatus';
import type {
  AssetWorkspace,
  CryptoProfile,
  MutualFundProfile,
  TickerProfile,
  ValuationResult,
} from '../../types/valuation';
import {
  formatCompactSupply,
  formatNavValue,
  formatPriceValue,
  formatScaledMarketCap,
  formatSignedPriceChange,
} from '../../workspace/financialFormat';
import {
  DEFAULT_RESEARCH_STATUSES,
  type CustomWatchlist,
  type ResearchProfile,
  type SavedValuationModel,
} from '../../workspace/types';
import { InstrumentLogo } from './InstrumentLogo';

export interface PortfolioExposureInfo {
  realValueText: string | null;
  realWeightPct: number | null;
  realUnrealizedText: string | null;
  realUnrealizedPositive?: boolean;
  virtualValueText: string | null;
  virtualWeightPct: number | null;
  virtualUnrealizedText: string | null;
  virtualUnrealizedPositive?: boolean;
  indirectFundValueText?: string | null;
}

interface AssetInspectorProps {
  workspace: AssetWorkspace;
  activeTicker: TickerProfile;
  activeValuation: ValuationResult;
  activeFund: MutualFundProfile;
  activeCrypto: CryptoProfile;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  watchlists: CustomWatchlist[];
  onAddToWatchlist: (wlId: string) => void;
  onShare: () => void;
  onCreateAlert: () => void;
  onCreateNote: () => void;
  onOpenCopilot?: () => void;
  onOpenSnapshot: () => void;
  onOpenVirtual: (intent: 0 | 1 | 2) => void;
  onEditValuation: () => void;
  researchProfile?: ResearchProfile;
  customStatuses: string[];
  onUpdateResearch: (patch: Partial<ResearchProfile>) => void;
  preferredModel?: SavedValuationModel | null;
  associatedModelsCount: number;
  linkedNotesCount: number;
  portfolioExposure?: PortfolioExposureInfo;
  fundMeta?: {
    aumText?: string | null;
    expenseRatioText?: string | null;
    fundManager?: string | null;
    riskometer?: string | null;
    benchmark?: string | null;
    topHoldings?: Array<{ name: string; weightPct: number }>;
  };
  openSectionsState?: Record<string, boolean>;
  onToggleSectionState?: (key: string) => void;
  onClose?: () => void;
}

function RangeBar({
  label,
  low,
  high,
  current,
  format,
  rightTag,
}: {
  label: string;
  low: number;
  high: number;
  current: number;
  format: (n: number) => string;
  rightTag?: string;
}) {
  const span = Math.max(1e-6, high - low);
  const pct = Math.min(100, Math.max(0, ((current - low) / span) * 100));
  return (
    <div className="col-span-2 border-t border-[var(--border-divider)] py-2">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--ink-muted)]">{label}</span>
        <span className="font-mono font-medium tabular-nums text-[var(--ink-primary)]">
          {rightTag || `${format(current)} now`}
        </span>
      </div>
      <div className="relative h-[3px] w-full rounded-full bg-[var(--border-strong)]">
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ink-primary)] ring-2 ring-[var(--bg-panel)]"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="mt-1 flex items-center justify-between font-mono text-[10.5px] tabular-nums text-[var(--ink-muted)]">
        <span>{format(low)}</span>
        <span>{format(high)}</span>
      </div>
    </div>
  );
}

export function AssetInspector({
  workspace,
  activeTicker,
  activeValuation,
  activeFund,
  activeCrypto,
  isFavorite,
  onToggleFavorite,
  watchlists,
  onAddToWatchlist,
  onShare,
  onCreateAlert,
  onCreateNote,
  onOpenCopilot,
  onOpenSnapshot,
  onOpenVirtual,
  onEditValuation,
  researchProfile,
  customStatuses,
  onUpdateResearch,
  preferredModel,
  associatedModelsCount,
  linkedNotesCount,
  portfolioExposure,
  fundMeta,
  openSectionsState,
  onToggleSectionState,
}: AssetInspectorProps) {
  const [localSections, setLocalSections] = useState<Record<string, boolean>>({
    details: true,
    stats: true,
    valuation: true,
    research: false,
    exposure: false,
  });
  const openSections = openSectionsState ?? localSections;
  const toggle = (key: string) => {
    if (onToggleSectionState) onToggleSectionState(key);
    else setLocalSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [wlPickerOpen, setWlPickerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);

  // Close menus on outside click or Escape
  useEffect(() => {
    if (!wlPickerOpen && !moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) {
        setWlPickerOpen(false);
        setMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWlPickerOpen(false);
        setMoreOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [moreOpen, wlPickerOpen]);

  const isFund = workspace === 'mutual_funds';
  const isCrypto = workspace === 'crypto';
  const isEquity = !isFund && !isCrypto;

  const instrumentId = isFund
    ? activeFund.id
    : isCrypto
      ? activeCrypto.symbol
      : activeTicker.symbol;
  const displayName = isFund
    ? activeFund.name
    : isCrypto
      ? activeCrypto.name
      : activeTicker.name;
  const displaySym = isFund
    ? activeFund.source === 'amfi'
      ? `AMFI ${activeFund.schemeCode}`
      : activeFund.symbol
    : isCrypto
      ? activeCrypto.symbol
      : activeTicker.symbol;
  const exchangeLabel = isFund
    ? `${activeFund.plan} · ${activeFund.category}`
    : isCrypto
      ? 'CRYPTO · 24/7'
      : `${activeTicker.exchange} · ${activeTicker.currency}`;

  const curSym = isFund
    ? activeFund.currencySymbol
    : isCrypto
      ? activeCrypto.currencySymbol
      : activeTicker.currencySymbol;

  const spotPrice = isFund
    ? activeFund.latestNav
    : isCrypto
      ? activeCrypto.spotPrice
      : activeTicker.spotPrice;
  const dayPct = isFund
    ? activeFund.dayChangePct
    : isCrypto
      ? activeCrypto.dayChangePct
      : activeTicker.dayChangePct;
  const prevClose = spotPrice / (1 + dayPct / 100 || 1);
  const absChange = spotPrice - prevClose;

  const marketStatus = useMemo(
    () =>
      resolveMarketStatus({
        isCrypto,
        country: isCrypto
          ? 'CRYPTO'
          : workspace === 'indian_stocks' || isFund
            ? 'IN'
            : 'US',
        providerState: isEquity ? activeTicker.marketState : undefined,
      }),
    [activeTicker.marketState, isCrypto, isEquity, isFund, workspace],
  );

  const fmtPrice = (n: number) => {
    if (isCrypto) return formatTokenPrice(n);
    if (isFund) return formatNavValue(n, curSym, activeFund.source === 'amfi');
    return formatPriceValue(n, curSym, 2);
  };

  const changeInfo = formatSignedPriceChange(
    absChange,
    dayPct,
    curSym,
    isFund && activeFund.source === 'amfi' ? 4 : 2,
  );

  const allStatuses = useMemo(
    () => Array.from(new Set([...DEFAULT_RESEARCH_STATUSES, ...customStatuses])),
    [customStatuses],
  );

  const fairValue = preferredModel?.calculatedFairValue ?? activeValuation.bridge.intrinsicPerShare;
  const fvUpside =
    isEquity && activeTicker.spotPrice > 0
      ? ((fairValue - activeTicker.spotPrice) / activeTicker.spotPrice) * 100
      : null;

  const distFrom52wHigh =
    isEquity && activeTicker.week52High > 0
      ? ((activeTicker.spotPrice - activeTicker.week52High) / activeTicker.week52High) * 100
      : isCrypto && activeCrypto.week52High > 0
        ? ((activeCrypto.spotPrice - activeCrypto.week52High) / activeCrypto.week52High) * 100
        : null;

  // Honest EPS & P/E basis: prefer Yahoo trailingEps to match Yahoo trailingPE; otherwise explicitly label annual FY basis
  const reportingPeriod = activeTicker.provenance?.reportingPeriod || 'FY';
  const hasTrailingEps =
    isEquity &&
    activeTicker.trailingEps != null &&
    Number.isFinite(activeTicker.trailingEps) &&
    activeTicker.trailingEps !== 0;
  const fyEps =
    isEquity && activeTicker.dilutedShares > 0 && Number.isFinite(activeTicker.ltmNetIncome)
      ? activeTicker.ltmNetIncome / activeTicker.dilutedShares
      : null;
  const displayEps = hasTrailingEps ? activeTicker.trailingEps! : fyEps;
  const displayEpsLabel = hasTrailingEps
    ? 'EPS (TTM)'
    : /^\d{4}$/.test(reportingPeriod)
      ? `EPS (FY${reportingPeriod})`
      : 'EPS (Annual)';

  // Correct ROCE calculation fallback: exclude financial institutions and match API formula (BV + Debt)
  const displayRoce = useMemo(() => {
    if (!isEquity || isFinancialInstitution(activeTicker)) return null;
    if (activeTicker.rocePct !== undefined) {
      return activeTicker.rocePct != null && Number.isFinite(activeTicker.rocePct)
        ? activeTicker.rocePct
        : null;
    }
    const capitalEmployed = activeTicker.currentBookValue + activeTicker.totalDebt;
    if (capitalEmployed > 0 && Number.isFinite(activeTicker.ltmEbit)) {
      return (activeTicker.ltmEbit / capitalEmployed) * 100;
    }
    return null;
  }, [activeTicker, isEquity]);

  // Fixed P0 market cap scaling: activeTicker.marketCap is ALREADY in Cr / M units — NEVER divide by 1e7 / 1e9 again!
  const scaledEquityMarketCap =
    activeTicker.marketCap && activeTicker.marketCap > 0
      ? activeTicker.marketCap
      : activeTicker.dilutedShares > 0
        ? activeTicker.spotPrice * activeTicker.dilutedShares
        : null;

  const memberWatchlists = useMemo(
    () =>
      watchlists.filter((w) =>
        w.items.some((i) => i.id.toUpperCase() === instrumentId.toUpperCase()),
      ),
    [instrumentId, watchlists],
  );

  const summaryLong = isEquity && (activeTicker.businessSummary?.length || 0) > 155;

  return (
    <div className="axiom-thin-scroll flex h-full min-h-0 flex-col overflow-y-auto bg-[var(--bg-panel)] px-3 py-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <InstrumentLogo symbol={displaySym} name={displayName} assetClass={workspace} size="md" />
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onShare}
            title="Copy share link"
            aria-label="Copy share link"
            className="axiom-icon-btn h-7 w-7"
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className="axiom-icon-btn h-7 w-7"
          >
            <Star
              className="watchlist-star h-3.5 w-3.5"
              fill={isFavorite ? 'currentColor' : 'none'}
            />
          </button>
        </div>
      </div>

      <h2
        title={displayName}
        className="mt-2 break-words text-[15px] font-semibold leading-snug tracking-tight text-[var(--ink-primary)]"
      >
        {displayName}
      </h2>
      <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[10.5px] text-[var(--ink-muted)]">
        <span>{displaySym}</span>
        <span>·</span>
        <span className="truncate">{exchangeLabel}</span>
      </div>

      {/* Price Block — clean minus/plus, consistent alignment, zero arrow clutter */}
      <div className="mt-2.5 font-mono tabular-nums">
        <div className="text-[22px] font-semibold leading-tight tracking-tight text-[var(--ink-primary)]">
          {fmtPrice(spotPrice)}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px]">
          <span
            className="font-medium"
            style={{ color: changeInfo.isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
          >
            {changeInfo.absText}
          </span>
          <span
            className="font-medium"
            style={{ color: changeInfo.isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
          >
            {changeInfo.pctText}
          </span>
          <span className="font-sans text-[10.5px] text-[var(--ink-muted)]">
            {isFund ? `NAV ${activeFund.navDate}` : 'today'}
          </span>
        </div>
      </div>

      <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[var(--ink-muted)]">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{
            backgroundColor:
              marketStatus.code === 'open' || marketStatus.code === 'always_open'
                ? 'var(--pos-color)'
                : 'var(--ink-muted)',
          }}
        />
        <span>{marketStatus.label}</span>
      </div>

      {/* Quick Actions */}
      <div ref={actionsRef} className="relative mt-2.5 flex items-center gap-1">
        {isEquity && onOpenCopilot ? (
          <button
            type="button"
            onClick={onOpenCopilot}
            className="axiom-btn axiom-btn-secondary h-7 flex-1 justify-center gap-1.5 text-[11.5px]"
          >
            <Sparkles className="h-3 w-3 text-[var(--ink-secondary)]" />
            <span>Copilot</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenVirtual(0)}
            className="axiom-btn axiom-btn-secondary h-7 flex-1 justify-center gap-1.5 text-[11.5px]"
          >
            <BriefcaseBusiness className="h-3 w-3 text-[var(--ink-secondary)]" />
            <span>Simulate</span>
          </button>
        )}
        <button
          type="button"
          onClick={onCreateAlert}
          title="Create alert"
          aria-label="Create alert"
          className="axiom-icon-btn h-7 w-7 border border-[var(--border-hairline)]"
        >
          <Bell className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onCreateNote}
          title="Add research note"
          aria-label="Add research note"
          className="axiom-icon-btn h-7 w-7 border border-[var(--border-hairline)]"
        >
          <NotebookPen className="h-3.5 w-3.5" />
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setWlPickerOpen((p) => !p);
            }}
            title="Add to watchlist"
            aria-label="Add to watchlist"
            aria-expanded={wlPickerOpen}
            className="axiom-icon-btn h-7 w-7 border border-[var(--border-hairline)]"
          >
            <ListPlus className="h-3.5 w-3.5" />
          </button>
          {wlPickerOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-8 z-40 w-48 rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-lg"
            >
              <div className="px-2 py-1 text-[10.5px] font-semibold text-[var(--ink-muted)]">
                Add to watchlist
              </div>
              {watchlists.map((wl) => {
                const exists = wl.items.some(
                  (i) => i.id.toUpperCase() === instrumentId.toUpperCase(),
                );
                return (
                  <button
                    key={wl.id}
                    type="button"
                    onClick={() => {
                      if (!exists) onAddToWatchlist(wl.id);
                      setWlPickerOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-[4px] px-2 py-1.5 text-left text-[11.5px] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="truncate">{wl.name}</span>
                    {exists ? (
                      <span className="text-[10px] text-[var(--pos-ink)]">Added</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setWlPickerOpen(false);
              setMoreOpen((p) => !p);
            }}
            title="More actions"
            aria-label="More actions"
            aria-expanded={moreOpen}
            className="axiom-icon-btn h-7 w-7 border border-[var(--border-hairline)]"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
          {moreOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-8 z-40 w-48 rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 text-[12px] shadow-lg"
            >
              <button type="button" onClick={() => { onOpenSnapshot(); setMoreOpen(false); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><ArrowUpRight className="h-3.5 w-3.5" />Open Snapshot view</button>
              <button type="button" onClick={() => { onOpenVirtual(0); setMoreOpen(false); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><BriefcaseBusiness className="h-3.5 w-3.5" />Invest virtually</button>
              <button type="button" onClick={() => { onOpenVirtual(1); setMoreOpen(false); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Historical simulation</button>
              <button type="button" onClick={() => { onOpenVirtual(2); setMoreOpen(false); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Compare investment</button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Section: Details */}
      <div className="mt-3.5 border-t border-[var(--border-divider)] pt-2">
        <button
          type="button"
          onClick={() => toggle('details')}
          className="flex w-full items-center gap-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          {openSections.details ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>Details</span>
        </button>
        {openSections.details ? (
          <div className="mt-1.5 space-y-1.5 text-[11.5px]">
            {isEquity ? (
              <>
                {activeTicker.businessSummary ? (
                  <div>
                    <p className={`leading-relaxed text-[var(--ink-secondary)] ${descExpanded ? '' : 'line-clamp-3'}`}>
                      {activeTicker.businessSummary}
                    </p>
                    {summaryLong ? (
                      <button
                        type="button"
                        onClick={() => setDescExpanded((p) => !p)}
                        className="mt-0.5 text-[10.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      >
                        {descExpanded ? 'Read less' : 'Read full description'}
                      </button>
                    ) : null}
                  </div>
                ) : null}
                <dl className="grid grid-cols-[78px_1fr] gap-y-1 text-[11.5px]">
                  <dt className="text-[var(--ink-muted)]">Sector</dt>
                  <dd className="font-medium text-[var(--ink-primary)]">{activeTicker.sector || '—'}</dd>
                  <dt className="text-[var(--ink-muted)]">Industry</dt>
                  <dd className="font-medium text-[var(--ink-primary)]">{activeTicker.industry || '—'}</dd>
                  <dt className="text-[var(--ink-muted)]">Exchange</dt>
                  <dd className="font-medium text-[var(--ink-primary)]">{activeTicker.exchange}</dd>
                  {activeTicker.website ? (
                    <>
                      <dt className="text-[var(--ink-muted)]">Website</dt>
                      <dd className="min-w-0 truncate">
                        <a
                          href={activeTicker.website.startsWith('http') ? activeTicker.website : `https://${activeTicker.website}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <span className="truncate">{activeTicker.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        </a>
                      </dd>
                    </>
                  ) : null}
                  {showMoreDetails ? (
                    <>
                      <dt className="text-[var(--ink-muted)]">Units</dt>
                      <dd className="font-mono text-[var(--ink-primary)]">{activeTicker.currency} ({activeTicker.unitLabel})</dd>
                      <dt className="text-[var(--ink-muted)]">Benchmark</dt>
                      <dd className="font-medium text-[var(--ink-primary)]">{activeTicker.sovereignBenchmarkLabel}</dd>
                      <dt className="text-[var(--ink-muted)]">Period</dt>
                      <dd className="font-mono text-[var(--ink-secondary)]">{reportingPeriod}</dd>
                      <dt className="text-[var(--ink-muted)]">Source</dt>
                      <dd className="text-[var(--ink-secondary)]">{activeTicker.provenance?.quoteProvider || (activeTicker.isSeed ? 'Bundled reference' : 'Live feed')}</dd>
                    </>
                  ) : null}
                </dl>
                <button
                  type="button"
                  onClick={() => setShowMoreDetails((p) => !p)}
                  className="text-[10.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  {showMoreDetails ? 'Show less' : 'Show more'}
                </button>
              </>
            ) : isFund ? (
              <dl className="grid grid-cols-[78px_1fr] gap-y-1 text-[11.5px]">
                <dt className="text-[var(--ink-muted)]">AMC</dt>
                <dd className="font-medium text-[var(--ink-primary)]">{activeFund.amc || '—'}</dd>
                <dt className="text-[var(--ink-muted)]">Category</dt>
                <dd className="font-medium text-[var(--ink-primary)]">{activeFund.category || '—'}</dd>
                <dt className="text-[var(--ink-muted)]">Plan</dt>
                <dd className="font-medium text-[var(--ink-primary)]">{activeFund.plan}</dd>
                {fundMeta?.fundManager ? (
                  <>
                    <dt className="text-[var(--ink-muted)]">Manager</dt>
                    <dd className="font-medium text-[var(--ink-primary)]">{fundMeta.fundManager}</dd>
                  </>
                ) : null}
                {fundMeta?.benchmark ? (
                  <>
                    <dt className="text-[var(--ink-muted)]">Benchmark</dt>
                    <dd className="font-medium text-[var(--ink-primary)]">{fundMeta.benchmark}</dd>
                  </>
                ) : null}
                {fundMeta?.riskometer ? (
                  <>
                    <dt className="text-[var(--ink-muted)]">Risk</dt>
                    <dd className="font-medium text-[var(--ink-primary)]">{fundMeta.riskometer}</dd>
                  </>
                ) : null}
              </dl>
            ) : (
              <dl className="grid grid-cols-[78px_1fr] gap-y-1 text-[11.5px]">
                <dt className="text-[var(--ink-muted)]">Pair</dt>
                <dd className="font-mono font-medium text-[var(--ink-primary)]">{activeCrypto.symbol}</dd>
                <dt className="text-[var(--ink-muted)]">Network</dt>
                <dd className="font-medium text-[var(--ink-primary)]">{activeCrypto.exchange}</dd>
                <dt className="text-[var(--ink-muted)]">Supply Cap</dt>
                <dd className="font-mono font-medium text-[var(--ink-primary)]">
                  {activeCrypto.maxSupply ? activeCrypto.maxSupply.toLocaleString('en-US') : 'Uncapped'}
                </dd>
                <dt className="text-[var(--ink-muted)]">Last Updated</dt>
                <dd className="text-[var(--ink-secondary)]">
                  {activeCrypto.lastUpdated ? activeCrypto.lastUpdated.slice(0, 10) : 'Reference'}
                </dd>
              </dl>
            )}
          </div>
        ) : null}
      </div>

      {/* Section: Key Stats */}
      <div className="mt-3 border-t border-[var(--border-divider)] pt-2">
        <button
          type="button"
          onClick={() => toggle('stats')}
          className="flex w-full items-center gap-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          {openSections.stats ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>Key stats</span>
        </button>
        {openSections.stats ? (
          <div className="mt-1.5 grid grid-cols-2 rounded-[7px] border border-[var(--border-divider)] bg-[var(--bg-panel)] px-2">
            {isEquity ? (
              <>
                <div className="border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">Prev close</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {fmtPrice(prevClose)}
                  </div>
                </div>
                <div className="py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">Market cap</div>
                  <div
                    title={
                      scaledEquityMarketCap && activeTicker.unitLabel === 'Cr'
                        ? `₹${Math.round(scaledEquityMarketCap).toLocaleString('en-IN')} Cr (${(scaledEquityMarketCap / 100_000).toFixed(2)} Lakh Cr)`
                        : undefined
                    }
                    className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]"
                  >
                    {formatScaledMarketCap(scaledEquityMarketCap, activeTicker.unitLabel, curSym)}
                  </div>
                </div>

                <RangeBar
                  label="52-week range"
                  low={activeTicker.week52Low}
                  high={activeTicker.week52High}
                  current={activeTicker.spotPrice}
                  format={fmtPrice}
                  rightTag={distFrom52wHigh !== null ? `${distFrom52wHigh.toFixed(1)}% off high` : undefined}
                />

                <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">P/E (TTM)</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeTicker.peRatio > 0 &&
                    (hasTrailingEps ? activeTicker.trailingEps! > 0 : activeTicker.ltmNetIncome > 0)
                      ? `${activeTicker.peRatio.toFixed(1)}×`
                      : '—'}
                  </div>
                </div>
                <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">P/B ratio</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeTicker.pbRatio > 0 ? `${activeTicker.pbRatio.toFixed(2)}×` : '—'}
                  </div>
                </div>
                <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">ROE</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeTicker.roePct != null ? `${activeTicker.roePct.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">ROCE</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {displayRoce != null ? `${displayRoce.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">{displayEpsLabel}</div>
                  <div
                    title={
                      hasTrailingEps && fyEps !== null
                        ? `TTM EPS ${curSym}${activeTicker.trailingEps!.toFixed(2)} (matches TTM P/E). Annual FY EPS: ${curSym}${fyEps.toFixed(2)}`
                        : 'Derived from latest annual net income / shares'
                    }
                    className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]"
                  >
                    {displayEps !== null ? formatPriceValue(displayEps, curSym, 2) : '—'}
                  </div>
                </div>
                <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">Beta</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeTicker.defaultWacc.beta.toFixed(2)}
                  </div>
                </div>
                {activeTicker.dividendYieldPct != null || activeTicker.forwardPe != null ? (
                  <>
                    <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">Div. yield</div>
                      <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                        {activeTicker.dividendYieldPct != null ? `${activeTicker.dividendYieldPct.toFixed(2)}%` : '—'}
                      </div>
                    </div>
                    <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">Forward P/E</div>
                      <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                        {activeTicker.forwardPe != null ? `${activeTicker.forwardPe.toFixed(1)}×` : '—'}
                      </div>
                    </div>
                  </>
                ) : null}
              </>
            ) : isFund ? (
              <>
                <div className="border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">Latest NAV</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">{fmtPrice(activeFund.latestNav)}</div>
                </div>
                <div className="py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">1Y CAGR</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeFund.cagr1Y != null ? `${activeFund.cagr1Y.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">3Y CAGR</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeFund.cagr3Y != null ? `${activeFund.cagr3Y.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">5Y CAGR</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeFund.cagr5Y != null ? `${activeFund.cagr5Y.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">Expense ratio</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {fundMeta?.expenseRatioText || '—'}
                  </div>
                </div>
                <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">AUM</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {fundMeta?.aumText || '—'}
                  </div>
                </div>
                {fundMeta?.topHoldings && fundMeta.topHoldings.length > 0 ? (
                  <div className="col-span-2 border-t border-[var(--border-divider)] py-1.5">
                    <div className="mb-1 text-[10px] text-[var(--ink-muted)]">Top disclosed holdings</div>
                    <div className="space-y-0.5">
                      {fundMeta.topHoldings.slice(0, 4).map((h) => (
                        <div key={h.name} className="flex items-center justify-between text-[11px]">
                          <span className="truncate pr-2 text-[var(--ink-secondary)]">{h.name}</span>
                          <span className="font-mono font-medium tabular-nums text-[var(--ink-primary)]">{h.weightPct.toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <div className="border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">Market cap</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeCrypto.marketCap > 0 ? formatUsdCompact(activeCrypto.marketCap) : '—'}
                  </div>
                </div>
                <div className="py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">24h volume</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeCrypto.volume24h > 0 ? formatUsdCompact(activeCrypto.volume24h) : '—'}
                  </div>
                </div>
                <RangeBar
                  label="52-week range"
                  low={activeCrypto.week52Low}
                  high={activeCrypto.week52High}
                  current={activeCrypto.spotPrice}
                  format={formatTokenPrice}
                  rightTag={distFrom52wHigh !== null ? `${distFrom52wHigh.toFixed(1)}% off high` : undefined}
                />
                <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">ATH</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeCrypto.athPrice > 0 ? formatTokenPrice(activeCrypto.athPrice) : '—'}
                  </div>
                </div>
                <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">From ATH</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--neg-ink)]">
                    {Number.isFinite(activeCrypto.drawdownFromAthPct) ? `${activeCrypto.drawdownFromAthPct.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="border-t border-r border-[var(--border-divider)] py-1.5 pr-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">Circ. supply</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {formatCompactSupply(activeCrypto.circulatingSupply)}
                  </div>
                </div>
                <div className="border-t border-[var(--border-divider)] py-1.5 pl-2">
                  <div className="text-[10px] text-[var(--ink-muted)]">FDV</div>
                  <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-primary)]">
                    {activeCrypto.fdv > 0 ? formatUsdCompact(activeCrypto.fdv) : '—'}
                  </div>
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>

      {/* Section: Valuation Summary (Equities) */}
      {isEquity && activeTicker.quoteType !== 'ETF' ? (
        <div className="mt-3 border-t border-[var(--border-divider)] pt-2">
          <button
            type="button"
            onClick={() => toggle('valuation')}
            className="flex w-full items-center justify-between text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <span className="flex items-center gap-1">
              {openSections.valuation ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>Valuation summary</span>
            </span>
            <span className="max-w-[110px] truncate font-mono text-[10px] text-[var(--ink-muted)]">
              {preferredModel ? preferredModel.name : 'Active'}
            </span>
          </button>
          {openSections.valuation ? (
            <div className="mt-1.5 rounded-[7px] border border-[var(--border-divider)] bg-[var(--bg-surface)] p-2 text-[11.5px]">
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="font-sans text-[var(--ink-muted)]">Intrinsic value</span>
                <span className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                  {fmtPrice(fairValue)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between font-mono tabular-nums">
                <span className="font-sans text-[var(--ink-muted)]">Implied upside</span>
                <span
                  className="font-semibold"
                  style={{ color: (fvUpside ?? 0) >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
                >
                  {fvUpside !== null ? `${fvUpside >= 0 ? '+' : '−'}${Math.abs(fvUpside).toFixed(1)}%` : '—'}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between font-mono tabular-nums">
                <span className="font-sans text-[var(--ink-muted)]">
                  {activeValuation.methodology === 'residual_income' ? 'Cost of Equity' : 'WACC'}
                </span>
                <span className="text-[var(--ink-primary)]">
                  {(preferredModel?.effectiveDiscountRate ?? activeValuation.effectiveDiscountRate).toFixed(2)}%
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between border-t border-[var(--border-divider)] pt-1.5">
                <span className="text-[10px] text-[var(--ink-muted)]">
                  {associatedModelsCount} saved model{associatedModelsCount === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={onEditValuation}
                  className="text-[11px] font-medium text-[var(--ink-primary)] underline underline-offset-2 hover:opacity-80"
                >
                  Edit model
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Section: Personal Research */}
      <div className="mt-3 border-t border-[var(--border-divider)] pt-2">
        <button
          type="button"
          onClick={() => toggle('research')}
          className="flex w-full items-center justify-between text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <span className="flex items-center gap-1">
            {openSections.research ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Personal research</span>
          </span>
          <span className="max-w-[96px] truncate font-mono text-[10px] text-[var(--ink-muted)]">
            {researchProfile?.status || 'Unreviewed'}
          </span>
        </button>
        {openSections.research ? (
          <div className="mt-1.5 space-y-2 text-[11.5px]">
            <label className="block">
              <span className="text-[10px] text-[var(--ink-muted)]">Research status</span>
              <select
                value={researchProfile?.status || 'Unreviewed'}
                onChange={(e) => onUpdateResearch({ status: e.target.value })}
                className="mt-0.5 h-7 w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[11.5px] text-[var(--ink-primary)]"
              >
                {allStatuses.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>

            <div>
              <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--ink-muted)]">
                <span>Personal conviction (1–5)</span>
                <span className="font-mono text-[var(--ink-primary)]">
                  {researchProfile?.conviction ? `${researchProfile.conviction}/5` : 'Unset'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = (researchProfile?.conviction ?? 0) === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onUpdateResearch({ conviction: active ? null : n })}
                      className={`h-6 rounded-[4px] border font-mono text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-[var(--ink-primary)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-[var(--ink-muted)]">Target entry</span>
                <input
                  type="number"
                  value={researchProfile?.targetEntryPrice ?? ''}
                  placeholder="—"
                  onChange={(e) =>
                    onUpdateResearch({
                      targetEntryPrice: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  className="mt-0.5 h-7 w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] text-[var(--ink-primary)]"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[var(--ink-muted)]">Personal FV</span>
                <input
                  type="number"
                  value={researchProfile?.personalFairValue ?? ''}
                  placeholder="—"
                  onChange={(e) =>
                    onUpdateResearch({
                      personalFairValue: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  className="mt-0.5 h-7 w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] text-[var(--ink-primary)]"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] text-[var(--ink-muted)]">Next review date</span>
              <input
                type="date"
                value={researchProfile?.nextReviewDate ?? ''}
                onChange={(e) =>
                  onUpdateResearch({ nextReviewDate: e.target.value || null })
                }
                className="mt-0.5 h-7 w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] text-[var(--ink-primary)]"
              />
            </label>

            <label className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={researchProfile?.syncReviewToCalendar !== false}
                onChange={(e) => onUpdateResearch({ syncReviewToCalendar: e.target.checked })}
              />
              <span>Show review date in Calendar</span>
            </label>

            <div className="flex items-center justify-between border-t border-[var(--border-divider)] pt-1.5 text-[10.5px] text-[var(--ink-muted)]">
              <span>{linkedNotesCount} linked note{linkedNotesCount === 1 ? '' : 's'}</span>
              <span>{memberWatchlists.length} watchlist{memberWatchlists.length === 1 ? '' : 's'}</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Section: Portfolio Exposure (Real & Virtual strictly separated) */}
      <div className="mt-3 border-t border-[var(--border-divider)] pt-2 pb-3">
        <button
          type="button"
          onClick={() => toggle('exposure')}
          className="flex w-full items-center gap-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          {openSections.exposure ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>Portfolio exposure</span>
        </button>
        {openSections.exposure ? (
          <div className="mt-1.5 space-y-1.5 text-[11px]">
            <div className="rounded-[6px] border border-[var(--border-divider)] bg-[var(--bg-surface)] p-2">
              <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                Real portfolio
              </div>
              {portfolioExposure?.realValueText ? (
                <div className="mt-0.5 flex items-baseline justify-between font-mono tabular-nums">
                  <span className="font-semibold text-[var(--ink-primary)]">{portfolioExposure.realValueText}</span>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    {portfolioExposure.realWeightPct != null ? `${portfolioExposure.realWeightPct.toFixed(1)}% wt` : ''}
                  </span>
                </div>
              ) : (
                <div className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">Not held in real portfolio</div>
              )}
              {portfolioExposure?.realUnrealizedText ? (
                <div
                  className="mt-0.5 font-mono text-[10.5px] tabular-nums"
                  style={{ color: portfolioExposure.realUnrealizedPositive ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
                >
                  Unrealized P&amp;L: {portfolioExposure.realUnrealizedText}
                </div>
              ) : null}
            </div>

            <div className="rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)] p-2">
              <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                Virtual / simulator
              </div>
              {portfolioExposure?.virtualValueText ? (
                <div className="mt-0.5 flex items-baseline justify-between font-mono tabular-nums">
                  <span className="font-semibold text-[var(--ink-primary)]">{portfolioExposure.virtualValueText}</span>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    {portfolioExposure.virtualWeightPct != null ? `${portfolioExposure.virtualWeightPct.toFixed(1)}% wt` : ''}
                  </span>
                </div>
              ) : (
                <div className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">No virtual position</div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
