import { Plus, Search } from 'lucide-react';
import type {
  GlobalLiveMatch,
  GlobalSavedAsset,
} from '../../components/GlobalSearchModal';
import type {
  AssetWorkspace,
  CryptoProfile,
  MutualFundProfile,
  TickerProfile,
} from '../../types/valuation';
import type { SnapshotModel } from '../types/snapshot';
import { SnapshotCryptoPrimary, SnapshotCryptoSecondary } from './SnapshotCryptoSection';
import { SnapshotDataSources } from './SnapshotDataSources';
import { SnapshotEmptyState } from './SnapshotEmptyState';
import { SnapshotFinancialBreakdown } from './SnapshotFinancialBreakdown';
import { SnapshotFundPrimary, SnapshotFundSecondary } from './SnapshotFundSection';
import { SnapshotHeader } from './SnapshotHeader';
import { SnapshotMetrics } from './SnapshotMetrics';
import { SnapshotNews } from './SnapshotNews';
import { SnapshotPriceChart } from './SnapshotPriceChart';
import { SnapshotRisks } from './SnapshotRisks';
import { SnapshotSkeleton } from './SnapshotSkeleton';
import { SnapshotStrengths } from './SnapshotStrengths';
import { SnapshotSummary } from './SnapshotSummary';
import { SnapshotValuation } from './SnapshotValuation';

interface WatchlistChip {
  id: string;
  label: string;
  sublabel?: string;
  active: boolean;
  onSelect: () => void;
}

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
  onSelectCategory,
  onSelectSavedFromEmpty,
  onSelectLiveFromEmpty,
  onOpenSearch,
  onOpenWorkspaceSearch,
  onShowOverview,
  onToggleWatchlist,
  isTracked,
  onShare,
  shareCopied,
  onOpenTerminal,
  onOpenAllNews,
  onRefreshLive,
  refreshingLive = false,
}: SnapshotPageProps) {
  if (showEmptyState) {
    return (
      <SnapshotEmptyState
        savedAssets={savedAssets}
        onSelectSaved={onSelectSavedFromEmpty}
        onSelectLive={onSelectLiveFromEmpty}
        onSelectCategory={onSelectCategory}
        onSwitchToTerminal={onOpenTerminal}
      />
    );
  }

  if (loadingAsset) {
    return <SnapshotSkeleton />;
  }

  const chips: WatchlistChip[] =
    activeWorkspace === 'mutual_funds'
      ? mfList.map((f) => ({
          id: f.id,
          label: f.source === 'amfi' ? f.name.split(' - ')[0] : f.symbol,
          active: f.id.toUpperCase() === activeFundId.toUpperCase(),
          onSelect: () => onSelectFund(f.id),
        }))
      : activeWorkspace === 'crypto'
        ? cryptoList.map((c) => ({
            id: c.symbol,
            label: c.symbol.replace(/-USD$/, ''),
            active: c.symbol.toUpperCase() === activeCryptoSymbol.toUpperCase(),
            onSelect: () => onSelectCrypto(c.symbol),
          }))
        : (activeWorkspace === 'global_stocks' ? globalTickers : inTickers).map((t) => ({
            id: t.symbol,
            label: t.symbol,
            active: t.symbol.toUpperCase() === activeTickerSymbol.toUpperCase(),
            onSelect: () => onSelectEquity(t.symbol),
          }));

  const headerProps =
    model.kind === 'equity'
      ? {
          name: model.name,
          symbol: model.symbol,
          categoryBadge: model.exchange,
          subCategory: `${model.sector} · ${model.industry}`,
          priceFormatted: model.spotPriceFormatted,
          priceLabel:
            model.trust.freshnessState === 'illustrative'
              ? 'Reference Price (Seed)'
              : model.isDelayedQuote
                ? 'Market Price (Delayed)'
                : 'Market Price',
          dayChangePct: model.dayChangePct,
          timestampLabel: model.lastTimestampLabel,
          freshnessState: model.trust.freshnessState,
          freshnessLabel: model.trust.freshnessLabel,
        }
      : model.kind === 'fund'
        ? {
            name: model.name,
            symbol: model.symbol,
            categoryBadge: model.plan,
            subCategory: `${model.amc} · ${model.fundCategory}`,
            priceFormatted: model.latestNavFormatted,
            priceLabel: model.plan === 'ETF' ? 'Market Price' : 'Latest NAV',
            dayChangePct: model.dayChangePct,
            timestampLabel: model.navDate,
            freshnessState: model.trust.freshnessState,
            freshnessLabel: model.trust.freshnessLabel,
          }
        : {
            name: model.name,
            symbol: model.symbol,
            categoryBadge: 'CRYPTO',
            subCategory: 'Digital Asset · Non-Corporate',
            priceFormatted: model.spotPriceFormatted,
            priceLabel: 'Spot Price (USD)',
            dayChangePct: model.dayChangePct,
            timestampLabel: model.lastTimestampLabel,
            freshnessState: model.trust.freshnessState,
            freshnessLabel: model.trust.freshnessLabel,
          };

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
        }
      : model.kind === 'crypto'
        ? {
            mode: 'market' as const,
            symbol: model.symbol,
            currencySymbol: model.currencySymbol,
            kind: 'crypto' as const,
            returnNote: 'Shows historical USD market price movement.',
          }
        : {
            mode: 'market' as const,
            symbol: model.symbol,
            currencySymbol: model.currencySymbol,
            kind: 'equity' as const,
            returnNote:
              'Shows share price movement only (excludes dividends unless reflected in market price).',
          };

  const newsQuery =
    model.kind === 'fund' ? model.amc || model.name : model.name;

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-6">
      {/* Compact Watchlist Quick-Switch Strip */}
      <div className="flex flex-col gap-2 px-0.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.onSelect}
              aria-pressed={chip.active}
              className={`inline-flex h-8 max-w-[170px] items-center rounded-full px-3 font-mono text-xs font-semibold transition-colors ${
                chip.active
                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span className="truncate">{chip.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={onOpenWorkspaceSearch}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All markets</span>
          </button>
          <button
            type="button"
            onClick={onShowOverview}
            className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:underline"
          >
            Guide
          </button>
        </div>
      </div>

      {/* Asset Header */}
      <SnapshotHeader
        {...headerProps}
        isTracked={isTracked}
        onToggleWatchlist={onToggleWatchlist}
        onShare={onShare}
        shareCopied={shareCopied}
        onOpenTerminal={onOpenTerminal}
        onRefreshLive={onRefreshLive}
        refreshing={refreshingLive}
      />

      {/* Editorial 65/35 Desktop Layout, Single-Column Mobile */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:items-start">
        {/* Primary Column (65%) */}
        <div className="min-w-0 space-y-4">
          <SnapshotSummary claims={model.summaryClaims} />

          <SnapshotPriceChart {...chartProps} />

          {model.kind === 'equity' ? (
            <>
              <SnapshotMetrics cards={model.assessmentCards} />
              <SnapshotFinancialBreakdown
                breakdown={model.moneyBreakdown}
                bankNotice={model.bankNotice}
              />
            </>
          ) : model.kind === 'fund' ? (
            <SnapshotFundPrimary model={model} />
          ) : (
            <SnapshotCryptoPrimary model={model} />
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SnapshotStrengths points={model.strengths} />
            <SnapshotRisks points={model.risks} />
          </div>
        </div>

        {/* Secondary Column (35%) */}
        <div className="min-w-0 space-y-4">
          {model.kind === 'equity' ? (
            <SnapshotValuation
              valuation={model.valuation}
              onOpenTerminal={onOpenTerminal}
            />
          ) : model.kind === 'fund' ? (
            <SnapshotFundSecondary
              model={model}
              onOpenTerminal={onOpenTerminal}
            />
          ) : (
            <SnapshotCryptoSecondary
              model={model}
              onOpenTerminal={onOpenTerminal}
            />
          )}

          <SnapshotNews
            symbol={model.symbol}
            query={newsQuery}
            assetName={model.name}
            onOpenAllNews={onOpenAllNews}
          />

          <SnapshotDataSources trust={model.trust} />
        </div>
      </div>
    </div>
  );
}
