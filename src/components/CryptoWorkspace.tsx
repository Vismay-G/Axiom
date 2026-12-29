import { RotateCcw, SlidersHorizontal, ThumbsDown, ThumbsUp } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SEED_CRYPTO_TOKENS } from '../data/seedCrypto';
import {
  defaultCryptoAssumptions,
  evaluateCryptoScenario,
  formatTokenPrice,
  formatUsdCompact,
  presetCryptoAssumptions,
} from '../engine/crypto';
import { useBackClose } from '../hooks/useBackClose';
import { fetchLiveCrypto, searchTickers } from '../services/api';
import type {
  CryptoAssumptions,
  CryptoProfile,
  CryptoScenarioId,
} from '../types/valuation';
import { AssetHeadlinesCard } from './AssetHeadlinesCard';
import { AssetSearchModal, type AssetSearchMatch } from './AssetSearchModal';
import { HistoricalPricesTab } from './research/HistoricalPricesTab';
import { MobileBottomSheet } from './terminal/MobileBottomSheet';
import {
  TerminalSubNav,
  type TerminalSubNavItem,
} from './terminal/TerminalSubNav';
import {
  TerminalValuationHeader,
  type ValuationHeaderMetric,
} from './terminal/TerminalValuationHeader';
import {
  WatchlistListContent,
  type WatchlistEntryItem,
} from './terminal/WatchlistPopoverSheet';
import { ConceptLabel } from './TermPopover';

type CryptoTerminalTab = 'overview' | 'matrix' | 'prices' | 'news';

const CRYPTO_TERMINAL_TABS: ReadonlyArray<TerminalSubNavItem<CryptoTerminalTab>> = [
  { id: 'overview', label: 'Overview' },
  { id: 'matrix', label: 'Scenario Matrix' },
  { id: 'prices', label: 'Prices' },
  { id: 'news', label: 'News' },
];

interface CryptoWorkspaceProps {
  activeSymbol: string;
  customTokens: CryptoProfile[];
  removedSeedSymbols: string[];
  ephemeralToken?: CryptoProfile | null;
  assumptionsBySymbol: Record<string, CryptoAssumptions>;
  assumptionsCollapsed: boolean;
  onToggleAssumptionsCollapsed: () => void;
  watchlistPinned: boolean;
  onToggleWatchlistPinned: () => void;
  isStarred: boolean;
  onToggleStar: () => void;
  onSelectToken: (symbol: string) => void;
  onAddOrUpdateToken: (token: CryptoProfile) => void;
  onRemoveToken: (token: CryptoProfile) => boolean | void;
  onRestoreDefaults: () => void;
  onUpdateAssumptions: (symbol: string, patch: Partial<CryptoAssumptions>) => void;
  onResetAssumptions: (symbol: string) => void;
  onOpenPriceChart: (token: CryptoProfile) => void;
  onOpenAllNews?: () => void;
  searchOpen: boolean;
  onSetSearchOpen: (open: boolean) => void;
  hideInspectorHeader?: boolean;
}

function sliderBg(val: number, min: number, max: number): string {
  const pct = Math.min(100, Math.max(0, ((val - min) / Math.max(1e-6, max - min)) * 100));
  return `linear-gradient(to right, var(--slider-fill) ${pct}%, var(--slider-track) ${pct}%)`;
}

const SCENARIO_PILLS: ReadonlyArray<{ id: CryptoScenarioId; label: string }> = [
  { id: 'conservative', label: 'Conservative' },
  { id: 'base', label: 'Base' },
  { id: 'bull', label: 'Bull' },
];

export function CryptoWorkspace({
  activeSymbol,
  customTokens,
  removedSeedSymbols,
  ephemeralToken = null,
  assumptionsBySymbol,
  assumptionsCollapsed,
  onToggleAssumptionsCollapsed,
  watchlistPinned,
  onToggleWatchlistPinned,
  isStarred,
  onToggleStar,
  onSelectToken,
  onAddOrUpdateToken,
  onRemoveToken,
  onRestoreDefaults,
  onUpdateAssumptions,
  onResetAssumptions,
  onOpenPriceChart,
  onOpenAllNews,
  searchOpen,
  onSetSearchOpen,
  hideInspectorHeader = false,
}: CryptoWorkspaceProps) {
  const [terminalTab, setTerminalTab] = useState<CryptoTerminalTab>('overview');
  const [newsExpandedAssump, setNewsExpandedAssump] = useState(false);
  const [mobileInputsOpen, setMobileInputsOpen] = useState(false);
  const refreshedRef = useRef<Set<string>>(new Set());
  useBackClose(searchOpen, () => onSetSearchOpen(false));

  const allTokens = useMemo(() => {
    const removedSet = new Set(removedSeedSymbols.map((s) => s.toUpperCase()));
    const map = new Map<string, CryptoProfile>();
    SEED_CRYPTO_TOKENS.forEach((t) => {
      if (!removedSet.has(t.symbol.toUpperCase())) {
        map.set(t.symbol.toUpperCase(), t);
      }
    });
    customTokens.forEach((t) => map.set(t.symbol.toUpperCase(), t));
    const list = Array.from(map.values());
    return list.length > 0 ? list : [SEED_CRYPTO_TOKENS[0]];
  }, [customTokens, removedSeedSymbols]);

  const activeToken = useMemo(
    () =>
      allTokens.find((t) => t.symbol.toUpperCase() === activeSymbol.toUpperCase()) ||
      (ephemeralToken && ephemeralToken.symbol.toUpperCase() === activeSymbol.toUpperCase()
        ? ephemeralToken
        : undefined) ||
      allTokens[0] ||
      SEED_CRYPTO_TOKENS[0],
    [allTokens, activeSymbol, ephemeralToken],
  );

  // Refresh active seed token with live Yahoo Finance quote & ATH once per session
  useEffect(() => {
    const key = activeToken.symbol.toUpperCase();
    if (!activeToken.isSeed || refreshedRef.current.has(key)) return;
    refreshedRef.current.add(key);
    let cancelled = false;
    void fetchLiveCrypto(activeToken.symbol)
      .then((live) => {
        if (!cancelled && live.spotPrice > 0) {
          onAddOrUpdateToken({ ...live, isSeed: true });
        }
      })
      .catch(() => {
        // Keep seed fallback cleanly
      });
    return () => {
      cancelled = true;
    };
  }, [activeToken.symbol, activeToken.isSeed, onAddOrUpdateToken]);

  const defaultAssumptions = useMemo(
    () => defaultCryptoAssumptions(activeToken),
    [activeToken],
  );
  const activeAssumptions = useMemo<CryptoAssumptions>(
    () => ({
      ...defaultAssumptions,
      ...(assumptionsBySymbol[activeToken.symbol] || {}),
    }),
    [defaultAssumptions, assumptionsBySymbol, activeToken.symbol],
  );

  const valuation = useMemo(
    () => evaluateCryptoScenario(activeToken, activeAssumptions),
    [activeToken, activeAssumptions],
  );

  const mcapMinBn = Math.max(0.5, Number(((activeToken.marketCap / 1e9) * 0.25).toFixed(1)));
  const mcapMaxBn = Math.max(25, Number(((activeToken.marketCap / 1e9) * 5).toFixed(0)));
  const mcapStep = mcapMaxBn >= 500 ? 10 : mcapMaxBn >= 50 ? 1 : 0.5;

  const isLeftCollapsed =
    terminalTab === 'news' ? !newsExpandedAssump : assumptionsCollapsed;

  const handleToggleLeftCollapse = () => {
    if (terminalTab === 'news') {
      setNewsExpandedAssump((prev) => !prev);
    } else {
      onToggleAssumptionsCollapsed();
    }
  };

  const handleTabChange = (next: CryptoTerminalTab) => {
    setNewsExpandedAssump(false);
    setTerminalTab(next);
  };

  const handleSearchRemote = useCallback(async (q: string): Promise<AssetSearchMatch[]> => {
    const quotes = await searchTickers(q, { scope: 'crypto' });
    return quotes.map((item) => ({
      id: item.symbol,
      symbol: item.symbol,
      name: item.name,
      sublabel: 'Crypto · Yahoo Finance',
      badge: 'CRYPTO',
    }));
  }, []);

  const handleSelectRemote = useCallback(
    async (match: AssetSearchMatch) => {
      const live = await fetchLiveCrypto(match.symbol);
      onAddOrUpdateToken(live);
      onSelectToken(live.symbol);
    },
    [onAddOrUpdateToken, onSelectToken],
  );

  const isUpside = valuation.upsidePct >= 0;

  const headerMetrics: ValuationHeaderMetric[] = useMemo(
    () => [
      {
        label: 'Spot Price',
        value: formatTokenPrice(activeToken.spotPrice),
        onClick: () => onOpenPriceChart(activeToken),
        clickTitle: `Expand ${activeToken.symbol} price chart`,
      },
      {
        label: 'Implied Price',
        value: formatTokenPrice(valuation.impliedPrice),
      },
      {
        label: 'Scenario Upside',
        value: `${isUpside ? '+' : ''}${valuation.upsidePct.toFixed(1)}%`,
        tone: isUpside ? 'positive' : 'negative',
        isBadge: true,
      },
      {
        label: 'Dilution Drag',
        value: `${valuation.dilutionDragPct.toFixed(1)}%`,
        tone: valuation.dilutionDragPct < -5 ? 'negative' : 'neutral',
      },
    ],
    [
      activeToken,
      isUpside,
      onOpenPriceChart,
      valuation.dilutionDragPct,
      valuation.impliedPrice,
      valuation.upsidePct,
    ],
  );

  const watchlistItems: WatchlistEntryItem[] = useMemo(
    () =>
      allTokens.map((t) => ({
        id: t.symbol,
        symbol: t.symbol,
        name: t.name,
        sublabel: `MCap ${formatUsdCompact(t.marketCap)}`,
        badge: 'CRYPTO',
        priceText: formatTokenPrice(t.spotPrice),
        dayChangePct: t.dayChangePct,
        sparkline: [
          t.spotPrice * 0.94,
          t.spotPrice * 0.97,
          t.spotPrice * 0.96,
          t.spotPrice * (1 + t.dayChangePct / 100),
          t.spotPrice,
        ],
      })),
    [allTokens],
  );

  const tokenBySymbol = useMemo(
    () => new Map(allTokens.map((t) => [t.symbol, t])),
    [allTokens],
  );
  const canRemoveWatchlist = allTokens.length > 1;

  const scenarioInputsPanel = (embedded = false) => (
    <section className={embedded ? '' : 'axiom-card rounded-3xl p-4 sm:p-5'}>
      {!embedded ? (
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <ConceptLabel
              title="Scenario Engine (Conservative / Base / Bull)"
              definition="Models implied token price under different total network Market Cap targets and future token supply unlocks—without guessing speculative hype."
              badgeText="MCap ÷ Effective Supply"
              className="micro-label"
            >
              Scenario Engine
            </ConceptLabel>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              Adoption &amp; Dilution
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onResetAssumptions(activeToken.symbol)}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Defaults</span>
            </button>
            <button
              type="button"
              onClick={handleToggleLeftCollapse}
              title="Collapse scenario inputs panel"
              aria-label="Collapse scenario inputs panel"
              className="inline-flex h-7 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              Hide
            </button>
          </div>
        </div>
      ) : (
        <div className="mb-3 flex items-center justify-end">
          <button
            type="button"
            onClick={() => onResetAssumptions(activeToken.symbol)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Defaults</span>
          </button>
        </div>
      )}

      {/* Conservative / Base / Bull Presets */}
      <div
        role="group"
        aria-label="Crypto Scenario Preset"
        className="mb-4 grid grid-cols-3 gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
      >
        {SCENARIO_PILLS.map((pill) => {
          const active = activeAssumptions.scenario === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() =>
                onUpdateAssumptions(
                  activeToken.symbol,
                  presetCryptoAssumptions(activeToken, pill.id),
                )
              }
              className={`relative rounded-full py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'font-semibold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId={embedded ? 'crypto-scenario-pill-mobile' : 'crypto-scenario-pill'}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                />
              ) : null}
              <span className="relative z-10">{pill.label}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <ConceptLabel
              title="Target Market Cap"
              definition="Your projected total network value (in USD Billions) under the selected adoption scenario. Implied Token Price = Target Market Cap ÷ Effective Supply."
              badgeText="Higher MCap ↑ raises implied price"
              badgeTone="positive"
              liveContext={`Current: ${formatUsdCompact(activeToken.marketCap)} → Target: ${formatUsdCompact(activeAssumptions.targetMarketCapUsd * 1e9)}`}
              className="font-medium text-[var(--ink-secondary)]"
            >
              Target Market Cap
            </ConceptLabel>
            <span className="font-mono font-bold text-[var(--ink-primary)] tabular-nums">
              {formatUsdCompact(activeAssumptions.targetMarketCapUsd * 1e9)}
            </span>
          </div>
          <input
            type="range"
            className="aether-slider w-full"
            min={mcapMinBn}
            max={mcapMaxBn}
            step={mcapStep}
            value={Math.min(
              mcapMaxBn,
              Math.max(mcapMinBn, activeAssumptions.targetMarketCapUsd),
            )}
            style={{
              background: sliderBg(
                activeAssumptions.targetMarketCapUsd,
                mcapMinBn,
                mcapMaxBn,
              ),
            }}
            onChange={(e) =>
              onUpdateAssumptions(activeToken.symbol, {
                targetMarketCapUsd: Number(e.target.value),
              })
            }
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <ConceptLabel
              title="Supply Dilution & Token Unlocks"
              definition="Percentage of currently locked tokens expected to unlock (or net new token issuance for uncapped chains). More tokens entering circulation dilute each token's price."
              badgeText="Higher dilution ↑ lowers implied price"
              badgeTone="negative"
              liveContext={`Dilution Price Drag: ${valuation.dilutionDragPct.toFixed(1)}%`}
              className="font-medium text-[var(--ink-secondary)]"
            >
              {activeToken.maxSupply
                ? 'Locked Supply Unlock %'
                : 'Net Supply Issuance %'}
            </ConceptLabel>
            <span className="font-mono font-bold text-[var(--ink-primary)] tabular-nums">
              {activeAssumptions.supplyDilutionPct.toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            className="aether-slider w-full"
            min={0}
            max={100}
            step={1}
            value={activeAssumptions.supplyDilutionPct}
            style={{
              background: sliderBg(activeAssumptions.supplyDilutionPct, 0, 100),
            }}
            onChange={(e) =>
              onUpdateAssumptions(activeToken.symbol, {
                supplyDilutionPct: Number(e.target.value),
              })
            }
          />
        </div>
      </div>
    </section>
  );

  const mobileSheetSummary = (
    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Spot
        </div>
        <div className="font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums">
          {formatTokenPrice(activeToken.spotPrice)}
        </div>
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Implied
        </div>
        <div className="font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums">
          {formatTokenPrice(valuation.impliedPrice)}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Upside
        </div>
        <div
          className="font-mono text-xs font-bold tabular-nums"
          style={{ color: isUpside ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
        >
          {isUpside ? '+' : ''}
          {valuation.upsidePct.toFixed(1)}%
        </div>
      </div>
    </div>
  );

  return (
    <div className="pb-12">
      {hideInspectorHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-header)]/60 px-4 py-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11.5px] tabular-nums">
            {headerMetrics.map((m) => (
              <div key={m.label} className="flex items-baseline gap-1.5">
                <span className="font-sans text-[10.5px] text-[var(--ink-muted)]">{m.label}</span>
                {m.onClick ? (
                  <button type="button" onClick={m.onClick} className="font-semibold text-[var(--ink-primary)] hover:underline">
                    {m.value}
                  </button>
                ) : (
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        m.tone === 'positive'
                          ? 'var(--pos-ink)'
                          : m.tone === 'negative'
                            ? 'var(--neg-ink)'
                            : 'var(--ink-primary)',
                    }}
                  >
                    {m.value}
                  </span>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setMobileInputsOpen(true)}
            className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px] 2xl:hidden"
          >
            <SlidersHorizontal className="h-3 w-3" />
            Scenario Inputs
          </button>
        </div>
      ) : (
        <TerminalValuationHeader
          title={activeToken.name}
          subtitle={`${activeToken.symbol} · Network MCap ${formatUsdCompact(activeToken.marketCap)} · FDV/MCap ${valuation.fdvToMcap.toFixed(2)}×`}
          metrics={headerMetrics}
          isStarred={isStarred}
          onToggleStar={onToggleStar}
          watchlistTitle="Crypto Tokens Watchlist"
          watchlistItems={watchlistItems}
          activeWatchlistId={activeToken.symbol}
          canRemoveWatchlistItem={canRemoveWatchlist}
          watchlistPinned={watchlistPinned}
          hasRemovedSeeds={removedSeedSymbols.length > 0}
          onSelectWatchlistItem={onSelectToken}
          onRemoveWatchlistItem={(sym) => {
            const found = tokenBySymbol.get(sym);
            if (found) onRemoveToken(found);
          }}
          onOpenChartFromWatchlist={(sym) => {
            const found = tokenBySymbol.get(sym);
            if (found) onOpenPriceChart(found);
          }}
          onOpenAddWatchlist={() => onSetSearchOpen(true)}
          onTogglePinWatchlist={onToggleWatchlistPinned}
          onRestoreWatchlistDefaults={onRestoreDefaults}
          onOpenMobileAssumptions={() => setMobileInputsOpen(true)}
          mobileAssumptionsLabel="Scenario Inputs"
        />
      )}

      <TerminalSubNav
        items={CRYPTO_TERMINAL_TABS}
        activeId={terminalTab}
        onSelect={handleTabChange}
        layoutId="crypto-terminal-subnav"
        onOpenMobileAssumptions={hideInspectorHeader ? undefined : () => setMobileInputsOpen(true)}
        assumptionsLabel="Scenario Inputs"
      />

      <div className="axiom-container pt-4 md:pt-5">
        {isLeftCollapsed ? (
          <div className="mb-3 hidden items-center 2xl:flex">
            <button
              type="button"
              onClick={handleToggleLeftCollapse}
              className="axiom-btn axiom-btn-secondary h-8"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show Scenario Inputs</span>
            </button>
          </div>
        ) : null}

        <div
          className={`grid grid-cols-1 gap-5 ${
            isLeftCollapsed ? '' : '2xl:grid-cols-[290px_minmax(0,1fr)]'
          }`}
        >
          {!isLeftCollapsed ? (
            <aside className="hidden min-w-0 space-y-4 2xl:block">
              {watchlistPinned ? (
                <section className="axiom-card rounded-3xl p-4 sm:p-5">
                  <WatchlistListContent
                    title="Crypto Watchlist"
                    items={watchlistItems}
                    activeId={activeToken.symbol}
                    canRemove={canRemoveWatchlist}
                    pinned={watchlistPinned}
                    hasRemovedSeeds={removedSeedSymbols.length > 0}
                    onSelect={onSelectToken}
                    onRemove={(sym) => {
                      const found = tokenBySymbol.get(sym);
                      if (found) onRemoveToken(found);
                    }}
                    onOpenChart={(sym) => {
                      const found = tokenBySymbol.get(sym);
                      if (found) onOpenPriceChart(found);
                    }}
                    onOpenAdd={() => onSetSearchOpen(true)}
                    onTogglePin={onToggleWatchlistPinned}
                    onRestoreDefaults={onRestoreDefaults}
                    compactMaxHeightClass="max-h-[250px]"
                  />
                </section>
              ) : null}

              <div
                style={{ top: 'calc(var(--axiom-header-h, 56px) + 1rem)' }}
                className="sticky"
              >
                {scenarioInputsPanel(false)}
              </div>
            </aside>
          ) : null}

          <div className="min-w-0 space-y-6">
            {terminalTab === 'overview' ? (
              <>
                {/* Digital Asset Fundamentals */}
                <section className="axiom-card rounded-3xl p-5 sm:p-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <span className="micro-label">Digital Asset Fundamentals</span>
                      <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                        Network Valuation &amp; Token Supply Metrics
                      </h2>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                      Implied FDV: {formatUsdCompact(valuation.impliedFdv)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {[
                      {
                        label: 'MARKET CAP',
                        value: formatUsdCompact(activeToken.marketCap),
                        tipTitle: 'Market Capitalization',
                        tipDef:
                          'Total value of all tokens currently circulating in the market (Spot Price × Circulating Supply).',
                        tipBadge: 'Current liquid valuation',
                      },
                      {
                        label: 'FDV',
                        value: formatUsdCompact(activeToken.fdv),
                        tipTitle: 'FDV (Fully Diluted Valuation)',
                        tipDef:
                          'What the total Market Cap would be if 100% of the Max Supply were unlocked today. A large gap above Market Cap signals future unlock supply.',
                        tipBadge: `FDV / MCap: ${valuation.fdvToMcap.toFixed(2)}×`,
                      },
                      {
                        label: 'CIRCULATING %',
                        value:
                          valuation.circulatingPct !== null
                            ? `${valuation.circulatingPct.toFixed(1)}%`
                            : 'Uncapped',
                        tipTitle: 'Circulating Supply Ratio',
                        tipDef:
                          'Share of maximum token supply already circulating. Higher percentages (>75%) mean less future unlock sell pressure.',
                        tipBadge:
                          valuation.circulatingPct !== null
                            ? `${valuation.circulatingPct.toFixed(1)}% unlocked`
                            : 'Uncapped supply chain',
                      },
                      {
                        label: '24H VOLUME',
                        value: formatUsdCompact(activeToken.volume24h),
                        tipTitle: '24-Hour Trading Volume',
                        tipDef:
                          'Dollar value traded across exchanges in the past 24 hours—measures market depth and execution liquidity.',
                        tipBadge: `${valuation.volumeToMcapPct.toFixed(1)}% daily turnover`,
                      },
                      {
                        label: 'ALL-TIME HIGH',
                        value: formatTokenPrice(activeToken.athPrice),
                        tipTitle: 'All-Time High (ATH)',
                        tipDef:
                          'Peak historical price recorded for this token—useful as a reference anchor alongside current drawdown.',
                        tipBadge: 'Historical peak price',
                      },
                      {
                        label: 'ATH DRAWDOWN',
                        value: `${activeToken.drawdownFromAthPct.toFixed(1)}%`,
                        neg: activeToken.drawdownFromAthPct <= -40,
                        tipTitle: 'Drawdown from All-Time High',
                        tipDef:
                          'How far below its historical peak price the token currently trades.',
                        tipBadge: 'Distance from peak',
                      },
                    ].map((kpi) => (
                      <div key={kpi.label} className="axiom-subcard rounded-2xl p-3 font-mono tabular-nums">
                        <ConceptLabel
                          title={kpi.tipTitle}
                          definition={kpi.tipDef}
                          badgeText={kpi.tipBadge}
                          className="text-[10px] text-[var(--ink-muted)]"
                        >
                          {kpi.label}
                        </ConceptLabel>
                        <div
                          className="mt-1 text-base font-bold"
                          style={{
                            color: kpi.neg ? 'var(--neg-ink)' : 'var(--ink-primary)',
                          }}
                        >
                          {kpi.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 2-Column Supply Bridge & Tokenomics Scorecard */}
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <section className="axiom-card rounded-3xl p-5 sm:p-6">
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <span className="micro-label">Supply &amp; Valuation Bridge</span>
                        <h2 className="mt-0.5 text-[14px] font-semibold text-[var(--ink-primary)]">
                          Current vs. Target Network Valuation
                        </h2>
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[var(--ink-muted)]">
                        FDV/MCap {valuation.fdvToMcap.toFixed(2)}×
                      </span>
                    </div>

                    <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 font-mono text-xs tabular-nums">
                      {[
                        {
                          label: 'Current Market Cap',
                          val: activeToken.marketCap,
                          text: formatUsdCompact(activeToken.marketCap),
                          fill: 'var(--ink-secondary)',
                        },
                        {
                          label: 'Current FDV',
                          val: activeToken.fdv,
                          text: formatUsdCompact(activeToken.fdv),
                          fill: 'var(--ink-muted)',
                        },
                        {
                          label: 'Target Market Cap',
                          val: activeAssumptions.targetMarketCapUsd * 1e9,
                          text: formatUsdCompact(activeAssumptions.targetMarketCapUsd * 1e9),
                          fill: 'var(--chart-fcff)',
                        },
                        {
                          label: 'Implied Scenario FDV',
                          val: valuation.impliedFdv,
                          text: formatUsdCompact(valuation.impliedFdv),
                          fill: 'var(--ink-primary)',
                        },
                      ].map((row) => {
                        const maxVal = Math.max(
                          activeToken.marketCap,
                          activeToken.fdv,
                          activeAssumptions.targetMarketCapUsd * 1e9,
                          valuation.impliedFdv,
                          1,
                        );
                        const widthPct = Math.min(100, Math.max(6, (row.val / maxVal) * 100));
                        return (
                          <div key={row.label}>
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-[var(--ink-secondary)]">{row.label}</span>
                              <span className="font-bold text-[var(--ink-primary)]">{row.text}</span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--slider-track)]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${widthPct}%`, backgroundColor: row.fill }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className="axiom-card rounded-3xl p-5 sm:p-6">
                    <span className="micro-label">Zero-Jargon Audit</span>
                    <h2 className="mt-0.5 mb-3 text-[15px] font-bold text-[var(--ink-primary)]">
                      Tokenomics Scorecard
                    </h2>

                    <div className="space-y-3">
                      <div
                        className="rounded-2xl border p-3"
                        style={{
                          borderColor: 'var(--pos-border)',
                          backgroundColor: 'var(--pos-bg)',
                        }}
                      >
                        <div
                          className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] font-bold"
                          style={{ color: 'var(--pos-ink)' }}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          <span>What&apos;s Good</span>
                        </div>
                        <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--ink-primary)]">
                          {valuation.whatsGood.map((line, i) => (
                            <li key={i}>• {line}</li>
                          ))}
                        </ul>
                      </div>

                      <div
                        className="rounded-2xl border p-3"
                        style={{
                          borderColor: 'var(--neg-border)',
                          backgroundColor: 'var(--neg-bg)',
                        }}
                      >
                        <div
                          className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] font-bold"
                          style={{ color: 'var(--neg-ink)' }}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                          <span>What&apos;s Bad / Watch Out</span>
                        </div>
                        <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--ink-primary)]">
                          {valuation.whatsBad.map((line, i) => (
                            <li key={i}>• {line}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </section>
                </div>
              </>
            ) : null}

            {terminalTab === 'matrix' ? (
              <section className="axiom-card rounded-3xl p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="micro-label">5×5 Token Scenario Matrix</span>
                    <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                      Target Market Cap × Supply Dilution
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Click any tile to snap Target Market Cap &amp; Dilution
                  </span>
                </div>

                <div className="axiom-table-scroll overflow-x-auto">
                  <table className="w-full border-separate border-spacing-2 font-mono text-xs tabular-nums">
                    <thead>
                      <tr>
                        <th className="whitespace-nowrap px-2 py-1 text-left text-[11px] font-semibold text-[var(--ink-muted)]">
                          DIL / MCAP
                        </th>
                        {valuation.mcapAxis.map((mcap) => (
                          <th
                            key={mcap}
                            className="px-2 py-1 text-center text-xs font-semibold text-[var(--ink-secondary)]"
                          >
                            {formatUsdCompact(mcap * 1e9)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {valuation.matrix.map((row, rIdx) => (
                        <tr key={valuation.dilutionAxis[rIdx]}>
                          <td className="px-2 py-1 text-xs font-semibold text-[var(--ink-secondary)]">
                            {valuation.dilutionAxis[rIdx]}%
                          </td>
                          {row.map((cell) => {
                            const pos = cell.upsidePct >= 0;
                            return (
                              <td key={`${cell.supplyDilutionPct}-${cell.targetMarketCapUsd}`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateAssumptions(activeToken.symbol, {
                                      targetMarketCapUsd: cell.targetMarketCapUsd,
                                      supplyDilutionPct: cell.supplyDilutionPct,
                                    })
                                  }
                                  className={`flex w-full min-h-[54px] flex-col items-center justify-center rounded-2xl px-2.5 py-2.5 transition-transform hover:scale-[1.02] ${
                                    cell.isCurrent
                                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)] shadow-sm'
                                      : pos
                                        ? 'border border-[var(--pos-border)] bg-[var(--pos-bg)] text-[var(--pos-ink)]'
                                        : 'border border-[var(--neg-border)] bg-[var(--neg-bg)] text-[var(--neg-ink)]'
                                  }`}
                                >
                                  <span className="text-xs font-bold">
                                    {formatTokenPrice(cell.impliedPrice)}
                                  </span>
                                  <span className="mt-0.5 text-[10px] opacity-85">
                                    {pos ? '+' : ''}
                                    {cell.upsidePct.toFixed(0)}%
                                  </span>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}

            {terminalTab === 'prices' ? (
              <HistoricalPricesTab
                symbol={activeToken.symbol}
                name={activeToken.name}
                workspace="crypto"
                currencySymbol={activeToken.currencySymbol}
              />
            ) : null}

            {terminalTab === 'news' ? (
              <AssetHeadlinesCard
                symbol={activeToken.symbol}
                title={`${activeToken.name} Headlines`}
                query={activeToken.name}
                maxItems={10}
                onOpenAllNews={onOpenAllNews}
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* Mobile Crypto Inputs Bottom Sheet */}
      <MobileBottomSheet
        open={mobileInputsOpen}
        onClose={() => setMobileInputsOpen(false)}
        title="Crypto Scenario Inputs"
        subtitle={activeToken.symbol}
        headerSummary={mobileSheetSummary}
      >
        {scenarioInputsPanel(true)}
      </MobileBottomSheet>

      <AssetSearchModal
        open={searchOpen}
        onClose={() => onSetSearchOpen(false)}
        placeholder="Search crypto pairs (BTC-USD, ETH-USD, SOL-USD, XRP-USD)..."
        liveSectionLabel="Crypto Market Matches"
        savedSectionLabel="Tracked Crypto Tokens"
        savedItems={allTokens.map((t) => ({
          id: t.symbol,
          symbol: t.symbol,
          name: t.name,
          sublabel: `MCap ${formatUsdCompact(t.marketCap)}`,
          priceText: formatTokenPrice(t.spotPrice),
          dayChangePct: t.dayChangePct,
        }))}
        activeId={activeToken.symbol}
        hasRemovedSeeds={removedSeedSymbols.length > 0}
        onRestoreDefaults={onRestoreDefaults}
        onSelectSaved={onSelectToken}
        onSearchRemote={handleSearchRemote}
        onSelectRemote={handleSelectRemote}
      />
    </div>
  );
}
