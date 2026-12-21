import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import type {
  GlobalLiveMatch,
  GlobalSavedAsset,
} from '../../components/GlobalSearchModal';
import type { WatchlistEntryItem } from '../../components/terminal/WatchlistPopoverSheet';
import { formatUsdCompact } from '../../engine/crypto';
import type {
  AnalysisSubTab,
  AssetWorkspace,
  CryptoProfile,
  MutualFundProfile,
  TickerProfile,
} from '../../types/valuation';
import type { SnapshotModel } from '../types/snapshot';
import { formatFundCurrency } from '../utils/formatters';
import {
  SnapshotCryptoPrimary,
  SnapshotCryptoSecondary,
} from './SnapshotCryptoSection';
import { SnapshotDataSources } from './SnapshotDataSources';
import { SnapshotEmptyState } from './SnapshotEmptyState';
import { SnapshotFinancialBreakdown } from './SnapshotFinancialBreakdown';
import { SnapshotFundPrimary, SnapshotFundSecondary } from './SnapshotFundSection';
import { SnapshotHeader, type SnapshotHeaderMetric } from './SnapshotHeader';
import { SnapshotKeyStatistics } from './SnapshotKeyStatistics';
import { SnapshotMetrics } from './SnapshotMetrics';
import { SnapshotNews } from './SnapshotNews';
import { SnapshotPriceChart } from './SnapshotPriceChart';
import { SnapshotRisks } from './SnapshotRisks';
import { SnapshotSkeleton } from './SnapshotSkeleton';
import { SnapshotStrengths } from './SnapshotStrengths';
import { SnapshotSummary } from './SnapshotSummary';
import { SnapshotValuation } from './SnapshotValuation';
import { SnapshotValuationInsights } from './SnapshotValuationInsights';

type SnapshotSectionId = 'overview' | 'fundamentals' | 'insights' | 'news';

function buildTickerSparkline(ticker: TickerProfile): number[] {
  const hist = ticker.historical;
  const series =
    hist.length >= 3 ? hist.map((h) => h.ebit || h.revenue || h.netIncome) : [];
  const base = series.length >= 3 ? series : [100, 102, 101, 104, 103];
  const last = base[base.length - 1] || 100;
  const tilt = ticker.dayChangePct >= 0 ? 1.035 : 0.965;
  return [...base, last * tilt];
}

const SECTION_ANCHORS: ReadonlyArray<{ id: SnapshotSectionId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'fundamentals', label: 'Fundamentals' },
  { id: 'insights', label: 'Insights' },
  { id: 'news', label: 'News' },
];

interface SnapshotPageProps {
  showEmptyState: boolean;
  loadingAsset: boolean;
  model: SnapshotModel;
  activeWorkspace: AssetWorkspace;
  savedAssets: GlobalSavedAsset[];
  inTickers: TickerProfile[];
  globalTickers: TickerProfile[];
  mfList: MutualFundProfile[];
  cryptoList: CryptoProfile[];
  activeTickerSymbol: string;
  activeFundId: string;
  activeCryptoSymbol: string;
  onSelectEquity: (symbol: string) => void;
  onSelectFund: (id: string) => void;
  onSelectCrypto: (symbol: string) => void;
  onRemoveEquity?: (ticker: TickerProfile) => void;
  onRemoveFund?: (fund: MutualFundProfile) => void;
  onRemoveCrypto?: (token: CryptoProfile) => void;
  onOpenPriceChart?: (symbol: string) => void;
  hasRemovedSeeds?: boolean;
  onRestoreDefaults?: () => void;
  onSelectCategory: (ws: AssetWorkspace) => void;
  onSelectSavedFromEmpty: (asset: GlobalSavedAsset) => void;
  onSelectLiveFromEmpty: (match: GlobalLiveMatch) => Promise<void>;
  onOpenSearch: () => void;
  onOpenWorkspaceSearch: () => void;
  onShowOverview: () => void;
  onToggleWatchlist?: () => void;
  isTracked: boolean;
  onShare: () => void;
  shareCopied: boolean;
  onOpenTerminal: () => void;
  onOpenAnalysisTool?: (tab: AnalysisSubTab) => void;
  onOpenAllNews: () => void;
  onRefreshLive?: () => void;
  refreshingLive?: boolean;
}

export function SnapshotPage({
  showEmptyState,
  loadingAsset,
  model,
  activeWorkspace,
  savedAssets,
  inTickers,
  globalTickers,
  mfList,
  cryptoList,
  activeTickerSymbol,
  activeFundId,
  activeCryptoSymbol,
  onSelectEquity,
  onSelectFund,
  onSelectCrypto,
  onRemoveEquity,
  onRemoveFund,
  onRemoveCrypto,
  onOpenPriceChart,
  hasRemovedSeeds = false,
  onRestoreDefaults,
  onSelectCategory,
  onSelectSavedFromEmpty,
  onSelectLiveFromEmpty,
  onOpenWorkspaceSearch,
  onShowOverview,
  onToggleWatchlist,
  isTracked,
  onOpenTerminal,
  onOpenAnalysisTool,
  onOpenAllNews,
  onRefreshLive,
  refreshingLive = false,
}: SnapshotPageProps) {
  const [activeSection, setActiveSection] = useState<SnapshotSectionId>('overview');
  const [learnMoreOpen, setLearnMoreOpen] = useState(false);

  // Scroll-spy for smooth-scroll section anchors
  useEffect(() => {
    if (showEmptyState || loadingAsset || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const ids: SnapshotSectionId[] = ['overview', 'fundamentals', 'insights', 'news'];
    const els = ids
      .map((id) => document.getElementById(`snapshot-${id}`))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.id.replace('snapshot-', '') as SnapshotSectionId;
          setActiveSection(id);
        }
      },
      { rootMargin: '-120px 0px -55% 0px', threshold: 0.05 },
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [showEmptyState, loadingAsset, model.symbol]);

  const jumpToSection = (id: SnapshotSectionId) => {
    setActiveSection(id);
    const el = document.getElementById(`snapshot-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Build isolated Watchlist entries for unified [ ★ | ⌄ ] header
  const { watchlistTitle, watchlistItems, activeWatchlistId } = useMemo(() => {
    if (activeWorkspace === 'mutual_funds') {
      return {
        watchlistTitle: 'Mutual Funds Watchlist',
        activeWatchlistId: activeFundId,
        watchlistItems: mfList.map(
          (f): WatchlistEntryItem => ({
            id: f.id,
            symbol: f.source === 'amfi' ? `AMFI:${f.schemeCode}` : f.symbol,
            name: f.name,
            sublabel: `${f.amc} · ${f.plan}`,
            badge: f.plan.toUpperCase(),
            priceText: `${f.currencySymbol}${f.latestNav.toFixed(2)}`,
            dayChangePct: f.dayChangePct,
            sparkline: f.history.slice(-14).map((p) => p.nav),
          }),
        ),
      };
    }

    if (activeWorkspace === 'crypto') {
      return {
        watchlistTitle: 'Crypto Watchlist',
        activeWatchlistId: activeCryptoSymbol,
        watchlistItems: cryptoList.map(
          (c): WatchlistEntryItem => ({
            id: c.symbol,
            symbol: c.symbol,
            name: c.name,
            sublabel: `MCap ${formatUsdCompact(c.marketCap)}`,
            badge: 'CRYPTO',
            priceText: `${c.currencySymbol}${c.spotPrice.toLocaleString('en-US', {
              maximumFractionDigits: c.spotPrice < 10 ? 4 : 2,
            })}`,
            dayChangePct: c.dayChangePct,
            sparkline: c.sparkline,
          }),
        ),
      };
    }

    const eqList = activeWorkspace === 'global_stocks' ? globalTickers : inTickers;
    return {
      watchlistTitle:
        activeWorkspace === 'global_stocks'
          ? 'Global Equities Watchlist'
          : 'Indian Equities Watchlist',
      activeWatchlistId: activeTickerSymbol,
      watchlistItems: eqList.map(
        (t): WatchlistEntryItem => ({
          id: t.symbol,
          symbol: t.symbol,
          name: t.name,
          sublabel: `${t.exchange} · ${t.sector}`,
          priceText: `${t.currencySymbol}${t.spotPrice.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`,
          dayChangePct: t.dayChangePct,
          sparkline: buildTickerSparkline(t),
        }),
      ),
    };
  }, [
    activeWorkspace,
    mfList,
    cryptoList,
    globalTickers,
    inTickers,
    activeFundId,
    activeCryptoSymbol,
    activeTickerSymbol,
  ]);

  if (showEmptyState) {
    return (
      <div className="axiom-container py-4 md:py-6">
        <SnapshotEmptyState
          savedAssets={savedAssets}
          onSelectSaved={onSelectSavedFromEmpty}
          onSelectLive={onSelectLiveFromEmpty}
          onSelectCategory={onSelectCategory}
          onSwitchToTerminal={onOpenTerminal}
        />
      </div>
    );
  }

  if (loadingAsset) {
    return <SnapshotSkeleton />;
  }

  // Build unified header metadata & 4-metric strip per asset class
  let headerMeta: {
    name: string;
    symbol: string;
    categoryBadge: string;
    subCategory?: string;
    metrics: SnapshotHeaderMetric[];
  };

  if (model.kind === 'equity') {
    const chgPos = model.dayChangePct >= 0;
    const isValidVal =
      model.valuation.status === 'valid' && model.valuation.estimatedValueFormatted !== null;
    const diff = model.valuation.differencePct ?? 0;

    headerMeta = {
      name: model.name,
      symbol: model.symbol,
      categoryBadge: model.exchange,
      subCategory: `${model.sector} · ${model.industry}`,
      metrics: [
        { label: 'Market price', value: model.spotPriceFormatted },
        {
          label: 'Day change',
          value: `${chgPos ? '+' : '−'}${Math.abs(model.dayChangePct).toFixed(2)}%`,
          tone: chgPos ? 'positive' : 'negative',
        },
        {
          label: 'Fair value',
          value: isValidVal ? model.valuation.estimatedValueFormatted! : 'ETF / N/A',
        },
        {
          label: 'Upside',
          value: isValidVal
            ? `${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)}%`
            : 'N/A',
          tone: !isValidVal ? 'neutral' : diff >= 0 ? 'positive' : 'negative',
          isBadge: isValidVal,
        },
      ],
    };
  } else if (model.kind === 'fund') {
    const p1 = model.performance.find((p) => p.period === '1Y');
    const p3 = model.performance.find((p) => p.period === '3Y');
    headerMeta = {
      name: model.name,
      symbol: model.symbol,
      categoryBadge: `${model.plan} Plan`,
      subCategory: `${model.amc} · ${model.fundCategory}`,
      metrics: [
        { label: model.plan === 'ETF' ? 'Market price' : 'Latest NAV', value: model.latestNavFormatted },
        {
          label: '1Y return',
          value: p1?.formatted || 'N/A',
          tone:
            p1?.cagrPct === null || p1?.cagrPct === undefined
              ? 'neutral'
              : p1.cagrPct >= 0
                ? 'positive'
                : 'negative',
        },
        {
          label: '3Y CAGR',
          value: p3?.formatted || 'N/A',
          tone:
            p3?.cagrPct === null || p3?.cagrPct === undefined
              ? 'neutral'
              : p3.cagrPct >= 0
                ? 'positive'
                : 'negative',
        },
        {
          label: `${model.rawSip.horizonYears}Y SIP corpus`,
          value: formatFundCurrency(
            model.rawProjection.finalCorpus,
            model.currency,
            model.currencySymbol,
          ),
        },
      ],
    };
  } else {
    const chgPos = model.dayChangePct >= 0;
    const dd = model.rawToken.drawdownFromAthPct;
    headerMeta = {
      name: model.name,
      symbol: model.symbol,
      categoryBadge: 'Crypto',
      subCategory: 'Digital Asset · Non-Corporate',
      metrics: [
        { label: 'Spot price', value: model.spotPriceFormatted },
        {
          label: '24H change',
          value: `${chgPos ? '+' : '−'}${Math.abs(model.dayChangePct).toFixed(2)}%`,
          tone: chgPos ? 'positive' : 'negative',
        },
        { label: 'Market cap', value: formatUsdCompact(model.rawToken.marketCap) },
        {
          label: 'From ATH',
          value: `${dd.toFixed(1)}%`,
          tone: dd <= -40 ? 'negative' : 'neutral',
        },
      ],
    };
  }

  const chartProps =
    model.kind === 'fund'
      ? {
          mode: (model.rawFund.source === 'amfi' ? 'amfi_nav' : 'market') as
            | 'market'
            | 'amfi_nav',
          symbol: model.symbol,
          currencySymbol: model.currencySymbol,
          kind: 'fund' as const,
          amfiHistory: model.rawFund.history,
          returnNote:
            model.plan === 'ETF'
              ? 'Shows market price movement only (excludes cash dividends).'
              : 'Shows Growth-plan NAV movement over time.',
          isIllustrativeFallback: model.rawFund.source === 'amfi' ? false : model.trust.freshnessState === 'illustrative',
        }
      : model.kind === 'crypto'
        ? {
            mode: 'market' as const,
            symbol: model.symbol,
            currencySymbol: model.currencySymbol,
            kind: 'crypto' as const,
            returnNote: 'Shows historical USD spot price movement.',
            isIllustrativeFallback: false,
          }
        : {
            mode: 'market' as const,
            symbol: model.symbol,
            currencySymbol: model.currencySymbol,
            kind: 'equity' as const,
            returnNote:
              'Shows share price movement only (excludes dividends unless reflected in market price).',
            isIllustrativeFallback: false,
          };

  const newsQuery = model.kind === 'fund' ? model.amc || model.name : model.name;
  const glossaryTerms =
    model.kind === 'fund' || model.kind === 'crypto' ? model.termsExplained : [];

  return (
    <div className="pb-14">
      {/* Unified Asset Summary Header */}
      <SnapshotHeader
        name={headerMeta.name}
        symbol={headerMeta.symbol}
        categoryBadge={headerMeta.categoryBadge}
        subCategory={headerMeta.subCategory}
        freshnessState={model.trust.freshnessState}
        freshnessLabel={model.trust.freshnessLabel}
        trust={model.trust}
        metrics={headerMeta.metrics}
        isTracked={isTracked}
        onToggleWatchlist={onToggleWatchlist}
        watchlistTitle={watchlistTitle}
        watchlistItems={watchlistItems}
        activeWatchlistId={activeWatchlistId}
        canRemoveWatchlistItem={watchlistItems.length > 1}
        hasRemovedSeeds={hasRemovedSeeds}
        onSelectWatchlistItem={(id) => {
          if (activeWorkspace === 'mutual_funds') onSelectFund(id);
          else if (activeWorkspace === 'crypto') onSelectCrypto(id);
          else onSelectEquity(id);
        }}
        onRemoveWatchlistItem={(id) => {
          if (activeWorkspace === 'mutual_funds') {
            const f = mfList.find((x) => x.id === id);
            if (f) onRemoveFund?.(f);
          } else if (activeWorkspace === 'crypto') {
            const c = cryptoList.find((x) => x.symbol === id);
            if (c) onRemoveCrypto?.(c);
          } else {
            const list = activeWorkspace === 'global_stocks' ? globalTickers : inTickers;
            const t = list.find((x) => x.symbol === id);
            if (t) onRemoveEquity?.(t);
          }
        }}
        onOpenChartFromWatchlist={(id) => onOpenPriceChart?.(id)}
        onOpenAddWatchlist={onOpenWorkspaceSearch}
        onRestoreWatchlistDefaults={onRestoreDefaults}
        onOpenTerminal={onOpenTerminal}
        onRefreshLive={onRefreshLive}
        refreshing={refreshingLive}
      />

      {/* Lightweight Sticky Section Navigation */}
      <div
        style={{ top: 'var(--axiom-header-h, 56px)' }}
        className="sticky z-20 border-b border-[var(--border-divider)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm"
      >
        <div className="axiom-container flex items-center justify-between gap-3">
          <nav
            aria-label="Snapshot sections"
            className="flex items-center gap-1 sm:gap-2"
          >
            {SECTION_ANCHORS.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => jumpToSection(sec.id)}
                  className={`relative flex min-h-[42px] items-center px-2.5 text-[13px] transition-colors sm:px-3.5 sm:text-sm ${
                    active
                      ? 'font-semibold text-[var(--ink-primary)]'
                      : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="whitespace-nowrap">{sec.label}</span>
                  {active ? (
                    <motion.span
                      layoutId="snapshot-section-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-[var(--ink-primary)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onShowOverview}
            className="hidden text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:underline sm:inline-flex"
          >
            Asset Explorer
          </button>
        </div>
      </div>

      {/* Main Spacious Full-Width Content Container */}
      <div className="axiom-container space-y-8 pt-6 md:pt-7">
        {/* Primary 65/35 Workspace (Overview Anchor) */}
        <div
          id="snapshot-overview"
          className="scroll-mt-28 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:gap-0 lg:divide-x lg:divide-[var(--border-divider)]"
        >
          {/* Left 65%: Prominent Interactive Price Chart */}
          <div className="min-w-0 lg:pr-8">
            <SnapshotPriceChart {...chartProps} />
          </div>

          {/* Right 35%: 30-Second Summary + Valuation / Scenarios + Open in Terminal */}
          <div className="min-w-0 space-y-5 lg:pl-8">
            <SnapshotSummary claims={model.summaryClaims} />

            <div className="border-t border-[var(--border-divider)] pt-5">
              {model.kind === 'equity' ? (
                <div className="space-y-4">
                  <SnapshotValuation
                    valuation={model.valuation}
                    onOpenTerminal={onOpenTerminal}
                  />
                  <SnapshotValuationInsights
                    insights={model.valuationInsights}
                    onOpenAnalysisTool={(tab) => {
                      if (onOpenAnalysisTool) {
                        onOpenAnalysisTool(tab);
                      } else {
                        onOpenTerminal();
                      }
                    }}
                  />
                </div>
              ) : model.kind === 'fund' ? (
                <SnapshotFundSecondary model={model} onOpenTerminal={onOpenTerminal} />
              ) : (
                <SnapshotCryptoSecondary model={model} onOpenTerminal={onOpenTerminal} />
              )}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenTerminal}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
              >
                <span>Open in Terminal</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Full-Width Key Statistics + Supporting Fundamentals (Fundamentals Anchor) */}
        <SnapshotKeyStatistics model={model} />

        {model.kind === 'equity' ? (
          <div className="space-y-6">
            <SnapshotMetrics cards={model.assessmentCards} />
            <SnapshotFinancialBreakdown
              breakdown={model.moneyBreakdown}
              bankNotice={model.bankNotice}
            />
          </div>
        ) : model.kind === 'fund' ? (
          <SnapshotFundPrimary model={model} />
        ) : (
          <SnapshotCryptoPrimary model={model} />
        )}

        {/* Balanced Two-Column Insights + Optional Collapsible Glossary (Insights Anchor) */}
        <section
          id="snapshot-insights"
          className="scroll-mt-28 space-y-6 border-t border-[var(--border-divider)] pt-7"
        >
          <h2 className="text-[22px] font-semibold tracking-tight text-[var(--ink-primary)]">
            Strengths &amp; risks
          </h2>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <SnapshotStrengths points={model.strengths} />
            <SnapshotRisks points={model.risks} />
          </div>

          {glossaryTerms.length > 0 ? (
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <button
                type="button"
                onClick={() => setLearnMoreOpen((prev) => !prev)}
                aria-expanded={learnMoreOpen}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
              >
                <span>Learn more — plain-English term guide</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${learnMoreOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {learnMoreOpen ? (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {glossaryTerms.map((item) => (
                    <div
                      key={item.term}
                      className="border-b border-[var(--border-hairline)]/60 pb-3"
                    >
                      <div className="text-xs font-semibold text-[var(--ink-primary)]">
                        {item.term}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {item.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Full-Width Contextual News (News Anchor) */}
        <SnapshotNews
          symbol={model.symbol}
          query={newsQuery}
          assetName={model.name}
          onOpenAllNews={onOpenAllNews}
        />

        {/* Collapsible Data Sources & Methodology */}
        <SnapshotDataSources trust={model.trust} />
      </div>
    </div>
  );
}
