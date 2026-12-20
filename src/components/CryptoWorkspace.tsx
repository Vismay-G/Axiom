import { ArrowUpRight, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { SEED_CRYPTO_TOKENS } from '../data/seedCrypto';
import {
  defaultCryptoAssumptions,
  evaluateCryptoScenario,
  formatTokenPrice,
  formatUsdCompact,
  presetCryptoAssumptions,
} from '../engine/crypto';
import { fetchLiveCrypto, searchTickers } from '../services/api';
import { useBackClose } from '../hooks/useBackClose';
import type {
  CryptoAssumptions,
  CryptoProfile,
  CryptoScenarioId,
} from '../types/valuation';
import { AssetHeadlinesCard } from './AssetHeadlinesCard';
import { AssetSearchModal, type AssetSearchMatch } from './AssetSearchModal';
import { CryptoWatchlistCard } from './CryptoWatchlistCard';
import { ConceptLabel, LearnSubtitle } from './TermPopover';

interface CryptoWorkspaceProps {
  activeSymbol: string;
  customTokens: CryptoProfile[];
  removedSeedSymbols: string[];
  assumptionsBySymbol: Record<string, CryptoAssumptions>;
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
  assumptionsBySymbol,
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
}: CryptoWorkspaceProps) {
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
      allTokens[0] ||
      SEED_CRYPTO_TOKENS[0],
    [allTokens, activeSymbol],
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

  const isPositive = activeToken.dayChangePct >= 0;
  const isUpside = valuation.upsidePct >= 0;

  return (
    <>
      <div className="mx-auto grid max-w-[1920px] grid-cols-1 gap-3 lg:grid-cols-12 xl:grid-cols-[minmax(265px,23fr)_minmax(0,45fr)_minmax(0,32fr)]">
        {/* Column 1: Crypto Watchlist + Target Market Cap & Supply Sliders */}
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4 xl:col-span-1">
          <CryptoWatchlistCard
            tokens={allTokens}
            activeSymbol={activeToken.symbol}
            onSelectToken={onSelectToken}
            onRemoveToken={onRemoveToken}
            onOpenPriceChart={onOpenPriceChart}
            onOpenSearch={() => onSetSearchOpen(true)}
          />

          <div className="lg:hidden">
            <AssetHeadlinesCard
              symbol={activeToken.symbol}
              query={activeToken.name}
              maxItems={4}
              onOpenAllNews={onOpenAllNews}
            />
          </div>

          <section className="axiom-card rounded-3xl p-4">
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
                  Adoption & Dilution
                </h2>
                <LearnSubtitle text="Pick a preset or adjust Target Market Cap and Supply Dilution to see implied token price." />
              </div>
              <button
                type="button"
                onClick={() => onResetAssumptions(activeToken.symbol)}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Defaults</span>
              </button>
            </div>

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
                        layoutId="crypto-scenario-pill"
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
                  <span className="font-mono font-bold text-[var(--ink-primary)]">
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
                  <span className="font-mono font-bold text-[var(--ink-primary)]">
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
        </div>

        {/* Column 2: Token KPIs + Scenario Visual + 5x5 Sensitivity Matrix */}
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8 xl:col-span-1">
          <section className="axiom-card rounded-3xl p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <span className="micro-label">Digital Asset Fundamentals</span>
                <h1 className="mt-1 text-lg font-bold text-[var(--ink-primary)]">
                  {activeToken.name}{' '}
                  <span className="font-mono text-sm font-semibold text-[var(--ink-muted)]">
                    ({activeToken.symbol})
                  </span>
                </h1>
              </div>

              <button
                type="button"
                onClick={() => onOpenPriceChart(activeToken)}
                title={`Expand ${activeToken.symbol} price chart`}
                className="group flex shrink-0 cursor-pointer flex-row items-center gap-2.5 self-start rounded-2xl border border-transparent py-1 pr-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] sm:flex-col sm:items-end sm:gap-1 sm:self-auto sm:px-2.5 sm:text-right"
              >
                <div className="flex items-center gap-1 font-mono text-xl font-bold text-[var(--ink-primary)] sm:justify-end">
                  <span>{formatTokenPrice(activeToken.spotPrice)}</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-[var(--ink-muted)] opacity-50 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--ink-primary)] group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </div>
                <span
                  className="inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold"
                  style={{
                    color: isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)',
                    backgroundColor: isPositive ? 'var(--pos-bg)' : 'var(--neg-bg)',
                    borderColor: isPositive
                      ? 'var(--pos-border)'
                      : 'var(--neg-border)',
                  }}
                >
                  {isPositive ? '▲' : '▼'} {Math.abs(activeToken.dayChangePct).toFixed(2)}%
                </span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                <div key={kpi.label} className="axiom-subcard rounded-2xl p-3 font-mono">
                  <ConceptLabel
                    title={kpi.tipTitle}
                    definition={kpi.tipDef}
                    badgeText={kpi.tipBadge}
                    className="text-[10px] text-[var(--ink-muted)]"
                  >
                    {kpi.label}
                  </ConceptLabel>
                  <div
                    className="mt-1 text-sm font-bold"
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

          {/* Market Cap Comparison Bar Visual */}
          <section className="axiom-card rounded-3xl p-4">
            <div className="mb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="micro-label">Supply &amp; Valuation Bridge</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-xs text-[var(--ink-muted)]">
                  FDV/MCap {valuation.fdvToMcap.toFixed(2)}×
                </span>
              </div>
              <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                Current vs. Target Network Valuation
              </h2>
            </div>

            <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 font-mono text-xs">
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
              ].map((row) => {
                const maxVal = Math.max(
                  activeToken.marketCap,
                  activeToken.fdv,
                  activeAssumptions.targetMarketCapUsd * 1e9,
                  1,
                );
                const widthPct = Math.min(100, Math.max(6, (row.val / maxVal) * 100));
                return (
                  <div key={row.label}>
                    <div className="mb-1 flex items-center justify-between">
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

          {/* 5x5 Target Market Cap x Supply Dilution Sensitivity Matrix */}
          <section className="axiom-card rounded-3xl p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="micro-label">5×5 Token Scenario Matrix</span>
                <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                  Target Market Cap × Supply Dilution
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                Click tile to snap
              </span>
            </div>

            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full border-separate border-spacing-1.5 font-mono text-xs">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap px-2 py-1 text-left text-[11px] font-semibold text-[var(--ink-muted)]">
                      DIL / MCAP
                    </th>
                    {valuation.mcapAxis.map((mcap) => (
                      <th
                        key={mcap}
                        className="px-2 py-1 text-center text-[11px] font-semibold text-[var(--ink-secondary)]"
                      >
                        {formatUsdCompact(mcap * 1e9)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {valuation.matrix.map((row, rIdx) => (
                    <tr key={valuation.dilutionAxis[rIdx]}>
                      <td className="px-2 py-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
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
                              className={`flex w-full flex-col items-center rounded-2xl px-2 py-2 transition-transform hover:scale-[1.03] ${
                                cell.isCurrent
                                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)] shadow-sm'
                                  : pos
                                    ? 'border border-[var(--pos-border)] bg-[var(--pos-bg)] text-[var(--pos-ink)]'
                                    : 'border border-[var(--neg-border)] bg-[var(--neg-bg)] text-[var(--neg-ink)]'
                              }`}
                            >
                              <span className="text-[11px] font-bold">
                                {formatTokenPrice(cell.impliedPrice)}
                              </span>
                              <span className="text-[9.5px] opacity-85">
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
        </div>

        {/* Column 3: Implied Price Snapshot + Crypto Scorecard + Asset Headlines */}
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-12 xl:col-span-1">
          <section className="axiom-card rounded-3xl p-4">
            <span className="micro-label">Scenario Output</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              Implied Token Valuation
            </h2>
            <LearnSubtitle text="Target price derived from your Target Market Cap divided by expected diluted supply." />

            <div className="mt-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <ConceptLabel
                title="Implied Token Price & Upside"
                definition="Estimated fair token price under your Market Cap and Dilution scenario: (Target Market Cap) ÷ (Effective Circulating Supply)."
                badgeText={`${isUpside ? '+' : ''}${valuation.upsidePct.toFixed(1)}% vs Spot`}
                badgeTone={isUpside ? 'positive' : 'negative'}
                className="font-mono text-[11px] text-[var(--ink-muted)]"
              >
                IMPLIED TOKEN PRICE
              </ConceptLabel>
              <div className="mt-1 font-mono text-2xl font-bold text-[var(--ink-primary)]">
                {formatTokenPrice(valuation.impliedPrice)}
              </div>
              <div
                className="mt-1 font-mono text-xs font-semibold"
                style={{ color: isUpside ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
              >
                {isUpside ? '+' : ''}
                {valuation.upsidePct.toFixed(1)}% vs. current spot (
                {formatTokenPrice(activeToken.spotPrice)})
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 font-mono">
              <div className="axiom-subcard rounded-2xl p-3">
                <span className="text-[10px] text-[var(--ink-muted)]">IMPLIED FDV</span>
                <div className="mt-1 text-sm font-bold text-[var(--ink-primary)]">
                  {formatUsdCompact(valuation.impliedFdv)}
                </div>
              </div>
              <div className="axiom-subcard rounded-2xl p-3">
                <ConceptLabel
                  title="Supply Dilution Drag"
                  definition="Percentage reduction in implied token price caused by locked token unlocks or new token issuance compared to today's circulating supply."
                  badgeText="Negative % = supply drag"
                  badgeTone={valuation.dilutionDragPct < -5 ? 'negative' : 'neutral'}
                  className="text-[10px] text-[var(--ink-muted)]"
                >
                  DILUTION DRAG
                </ConceptLabel>
                <div
                  className="mt-1 text-sm font-bold"
                  style={{
                    color:
                      valuation.dilutionDragPct < -5
                        ? 'var(--neg-ink)'
                        : 'var(--ink-primary)',
                  }}
                >
                  {valuation.dilutionDragPct.toFixed(1)}%
                </div>
              </div>
            </div>
          </section>

          <div className="hidden lg:block">
            <AssetHeadlinesCard
              symbol={activeToken.symbol}
              query={activeToken.name}
              onOpenAllNews={onOpenAllNews}
            />
          </div>

          <section className="axiom-card rounded-3xl p-4">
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
      </div>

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
    </>
  );
}
