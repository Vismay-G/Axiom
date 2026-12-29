import {
  ArrowUpRight,
  CheckCircle2,
  LineChart,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SEED_MUTUAL_FUNDS } from '../data/seedMutualFunds';
import {
  defaultSipAssumptions,
  evaluateSipProjection,
  formatFundCurrency,
} from '../engine/mutualFund';
import { useBackClose } from '../hooks/useBackClose';
import { useElementSize } from '../hooks/useElementSize';
import { fetchMutualFundDetail, searchMutualFunds } from '../services/api';
import {
  formatAumFromCrores,
  formatDdMmmYyyy,
  formatFundAge,
  formatNav,
  formatPct2,
  generateMfInsights,
  getAllMfSnapshots,
  getCachedNavSeries,
  getMfMetadataOverride,
  normalizeSchemeFamilyKey,
  setCachedNavSeries,
  type MfPortfolioSnapshot,
  type MfSchemeMetadataOverride,
} from '../mutualFunds';
import { MfCompareOverlapPanel } from './mutualFunds/MfCompareOverlapPanel';
import { MfDiscoverPanel, type CatalogItem } from './mutualFunds/MfDiscoverPanel';
import { MfExpensesPanel } from './mutualFunds/MfExpensesPanel';
import { MfHoldingsPanel } from './mutualFunds/MfHoldingsPanel';
import {
  MfManagementPanel,
  MfPortfolioChangesPanel,
} from './mutualFunds/MfManagementChangesPanel';
import { MfPerformanceRiskPanel } from './mutualFunds/MfPerformanceRiskPanel';
import { MfSipPanel } from './mutualFunds/MfSipPanel';
import type { MutualFundNavPoint, MutualFundProfile, SipAssumptions } from '../types/valuation';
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
import { formatNavValue } from '../workspace/financialFormat';
import { ConceptLabel } from './TermPopover';

type MfTerminalTab =
  | 'discover'
  | 'overview'
  | 'performance'
  | 'holdings'
  | 'risk'
  | 'sip'
  | 'expenses'
  | 'management'
  | 'compare'
  | 'changes'
  | 'prices'
  | 'news';

const MF_TERMINAL_TABS: ReadonlyArray<TerminalSubNavItem<MfTerminalTab>> = [
  { id: 'discover', label: 'Discover' },
  { id: 'overview', label: 'Overview' },
  { id: 'performance', label: 'Performance' },
  { id: 'holdings', label: 'Holdings' },
  { id: 'risk', label: 'Risk' },
  { id: 'sip', label: 'SIP Analysis' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'management', label: 'Management' },
  { id: 'compare', label: 'Compare' },
  { id: 'changes', label: 'Changes' },
  { id: 'prices', label: 'Prices' },
  { id: 'news', label: 'News' },
];

interface MutualFundWorkspaceProps {
  activeId: string;
  customFunds: MutualFundProfile[];
  removedSeedIds: string[];
  ephemeralFund?: MutualFundProfile | null;
  sipById: Record<string, SipAssumptions>;
  assumptionsCollapsed: boolean;
  onToggleAssumptionsCollapsed: () => void;
  watchlistPinned: boolean;
  onToggleWatchlistPinned: () => void;
  isStarred: boolean;
  onToggleStar: () => void;
  onSelectFund: (id: string) => void;
  onAddOrUpdateFund: (fund: MutualFundProfile) => void;
  onRemoveFund: (fund: MutualFundProfile) => boolean | void;
  onRestoreDefaults: () => void;
  onUpdateSip: (id: string, patch: Partial<SipAssumptions>) => void;
  onResetSip: (id: string) => void;
  onOpenAllNews?: () => void;
  onOpenEquitySymbol?: (symbol: string) => void;
  onLaunchVirtual?: (symbol: string, modeIndex: number) => void;
  searchOpen: boolean;
  onSetSearchOpen: (open: boolean) => void;
  hideInspectorHeader?: boolean;
}

function sliderBg(val: number, min: number, max: number): string {
  const pct = Math.min(100, Math.max(0, ((val - min) / Math.max(1e-6, max - min)) * 100));
  return `linear-gradient(to right, var(--slider-fill) ${pct}%, var(--slider-track) ${pct}%)`;
}

export function MutualFundWorkspace({
  activeId,
  customFunds,
  removedSeedIds,
  ephemeralFund = null,
  sipById,
  assumptionsCollapsed,
  onToggleAssumptionsCollapsed,
  watchlistPinned,
  onToggleWatchlistPinned,
  isStarred,
  onToggleStar,
  onSelectFund,
  onAddOrUpdateFund,
  onRemoveFund,
  onRestoreDefaults,
  onUpdateSip,
  onResetSip,
  onOpenAllNews,
  onOpenEquitySymbol,
  onLaunchVirtual,
  searchOpen,
  onSetSearchOpen,
  hideInspectorHeader = false,
}: MutualFundWorkspaceProps) {
  const [terminalTab, setTerminalTab] = useState<MfTerminalTab>('overview');
  const [compareSubView, setCompareSubView] = useState<'compare' | 'overlap'>('compare');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [fullHistory, setFullHistory] = useState<MutualFundNavPoint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [allSnapshots, setAllSnapshots] = useState<MfPortfolioSnapshot[]>([]);
  const [metadataOverride, setMetadataOverride] = useState<MfSchemeMetadataOverride | null>(null);
  const [variants, setVariants] = useState<
    Array<{
      id: string;
      schemeCode: string;
      schemeName: string;
      plan: string;
      option: string;
      latestNav: number | null;
      navDate: string | null;
    }>
  >([]);
  const [liveExtraMeta, setLiveExtraMeta] = useState<{
    inceptionDate?: string | null;
    schemeFamilyKey?: string;
    isinGrowth?: string | null;
    option?: string;
    structure?: string;
    cagr10Y?: number | null;
    sinceInceptionCagr?: number | null;
    observations?: number;
    dayChangeAbs?: number | null;
  }>({});
  const [newsExpandedAssump, setNewsExpandedAssump] = useState(false);
  const [mobileInputsOpen, setMobileInputsOpen] = useState(false);
  const [hoverYearIdx, setHoverYearIdx] = useState<number | null>(null);
  const [navModalFund, setNavModalFund] = useState<MutualFundProfile | null>(null);
  const [wealthModalOpen, setWealthModalOpen] = useState(false);
  const [wealthModalHoverIdx, setWealthModalHoverIdx] = useState<number | null>(null);
  const refreshedIdsRef = useRef<Set<string>>(new Set());

  useBackClose(navModalFund !== null, () => setNavModalFund(null));
  useBackClose(wealthModalOpen, () => setWealthModalOpen(false));
  useBackClose(searchOpen, () => onSetSearchOpen(false));

  useEffect(() => {
    if (!navModalFund && !wealthModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNavModalFund(null);
        setWealthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navModalFund, wealthModalOpen]);

  const allFunds = useMemo(() => {
    const removedSet = new Set(removedSeedIds.map((s) => s.toUpperCase()));
    const map = new Map<string, MutualFundProfile>();
    SEED_MUTUAL_FUNDS.forEach((f) => {
      if (!removedSet.has(f.id.toUpperCase())) {
        map.set(f.id.toUpperCase(), f);
      }
    });
    customFunds.forEach((f) => map.set(f.id.toUpperCase(), f));
    const list = Array.from(map.values());
    return list.length > 0 ? list : [SEED_MUTUAL_FUNDS[0]];
  }, [customFunds, removedSeedIds]);

  const activeFund = useMemo(
    () =>
      allFunds.find((f) => f.id.toUpperCase() === activeId.toUpperCase()) ||
      (ephemeralFund && ephemeralFund.id.toUpperCase() === activeId.toUpperCase()
        ? ephemeralFund
        : undefined) ||
      allFunds[0] ||
      SEED_MUTUAL_FUNDS[0],
    [allFunds, activeId, ephemeralFund],
  );

  // Background refresh active seed fund with live MFapi / Yahoo NAV once per session
  useEffect(() => {
    const key = activeFund.id.toUpperCase();
    if (!activeFund.isSeed || refreshedIdsRef.current.has(key)) return;
    refreshedIdsRef.current.add(key);
    let cancelled = false;
    void fetchMutualFundDetail(activeFund.id)
      .then((live) => {
        if (!cancelled && live && live.latestNav > 0) {
          onAddOrUpdateFund({ ...live, isSeed: true });
        }
      })
      .catch(() => {
        // Keep offline seed fallback gracefully
      });
    return () => {
      cancelled = true;
    };
  }, [activeFund.id, activeFund.isSeed, onAddOrUpdateFund]);

  const defaultSip = useMemo(() => defaultSipAssumptions(activeFund), [activeFund]);
  const activeSip = useMemo<SipAssumptions>(
    () => ({
      ...defaultSip,
      ...(sipById[activeFund.id] || {}),
    }),
    [defaultSip, sipById, activeFund.id],
  );

  const projection = useMemo(
    () => evaluateSipProjection(activeFund, activeSip),
    [activeFund, activeSip],
  );

  const isInr = activeFund.currency === 'INR';
  const sym = activeFund.currencySymbol;
  const sipMin = isInr ? 500 : 50;
  const sipMax = isInr ? 100000 : 5000;
  const sipStep = isInr ? 500 : 50;
  const lumpMax = isInr ? 2500000 : 100000;
  const lumpStep = isInr ? 25000 : 1000;

  // Load local AMC portfolio disclosures
  const reloadSnapshots = useCallback(() => {
    void getAllMfSnapshots().then(setAllSnapshots).catch(() => undefined);
  }, []);

  useEffect(() => {
    reloadSnapshots();
  }, [reloadSnapshots]);

  const activeFamilyKey = useMemo(
    () =>
      liveExtraMeta.schemeFamilyKey ||
      normalizeSchemeFamilyKey(activeFund.amc, activeFund.name),
    [liveExtraMeta.schemeFamilyKey, activeFund.amc, activeFund.name],
  );

  const familySnapshots = useMemo(
    () =>
      allSnapshots
        .filter((s) => s.schemeFamilyKey === activeFamilyKey)
        .sort((a, b) => b.snapshotDate.localeCompare(a.snapshotDate)),
    [allSnapshots, activeFamilyKey],
  );

  useEffect(() => {
    void getMfMetadataOverride(activeFamilyKey)
      .then(setMetadataOverride)
      .catch(() => setMetadataOverride(null));
  }, [activeFamilyKey]);

  // Lazy-fetch full daily NAV history + AMFI scheme family metadata for active fund
  useEffect(() => {
    let cancelled = false;
    setLoadingHistory(true);
    setLiveExtraMeta({});
    setVariants([]);

    const code = activeFund.id.startsWith('AMFI:')
      ? activeFund.id.slice(5)
      : activeFund.schemeCode || '';

    const load = async () => {
      if (code && /^\d+$/.test(code)) {
        const cached = await getCachedNavSeries(code).catch(() => null);
        if (cached && !cancelled) {
          setFullHistory(cached.points);
        }
        try {
          const res = await fetch(`/api/mf?full=1&code=${encodeURIComponent(code)}`);
          if (res.ok) {
            const json = (await res.json()) as {
              history?: MutualFundNavPoint[];
              inceptionDate?: string | null;
              schemeFamilyKey?: string;
              isinGrowth?: string | null;
              option?: string;
              structure?: string;
              cagr10Y?: number | null;
              sinceInceptionCagr?: number | null;
              observations?: number;
              dayChangeAbs?: number | null;
              variants?: typeof variants;
            };
            if (!cancelled && Array.isArray(json.history) && json.history.length > 0) {
              setFullHistory(json.history);
              void setCachedNavSeries(code, json.history).catch(() => undefined);
            }
            if (!cancelled) {
              setLiveExtraMeta({
                inceptionDate: json.inceptionDate ?? null,
                schemeFamilyKey: json.schemeFamilyKey,
                isinGrowth: json.isinGrowth ?? null,
                option: json.option,
                structure: json.structure,
                cagr10Y: json.cagr10Y ?? null,
                sinceInceptionCagr: json.sinceInceptionCagr ?? null,
                observations: json.observations,
                dayChangeAbs: json.dayChangeAbs ?? null,
              });
              if (Array.isArray(json.variants)) setVariants(json.variants);
            }
          }
        } catch {
          if (!cancelled) setFullHistory(activeFund.history);
        }
      } else if (!cancelled) {
        setFullHistory(activeFund.history);
      }
      if (!cancelled) setLoadingHistory(false);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [activeFund.id, activeFund.schemeCode]);

  const activeInsights = useMemo(() => {
    const staleCount = allSnapshots.filter(
      (s) => (Date.now() - Date.parse(s.snapshotDate)) / 86_400_000 > 60,
    ).length;
    return generateMfInsights({
      schemeName: activeFund.name,
      staleDisclosureCount: staleCount,
    });
  }, [activeFund.name, allSnapshots]);

  const isWideTab = [
    'discover',
    'performance',
    'holdings',
    'risk',
    'sip',
    'expenses',
    'management',
    'compare',
    'changes',
    'news',
  ].includes(terminalTab);

  const isLeftCollapsed = isWideTab ? !newsExpandedAssump : assumptionsCollapsed;

  const handleToggleLeftCollapse = () => {
    if (isWideTab) {
      setNewsExpandedAssump((prev) => !prev);
    } else {
      onToggleAssumptionsCollapsed();
    }
  };

  const handleTabChange = (next: MfTerminalTab) => {
    setNewsExpandedAssump(false);
    setTerminalTab(next);
  };

  const handleOpenFundFromDiscover = useCallback(
    async (id: string) => {
      try {
        const live = await fetchMutualFundDetail(id);
        onAddOrUpdateFund(live);
        onSelectFund(live.id);
      } catch {
        onSelectFund(id);
      }
      setTerminalTab('overview');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [onAddOrUpdateFund, onSelectFund],
  );

  const handleToggleWatchlistFromDiscover = useCallback(
    async (item: CatalogItem) => {
      const exists = allFunds.find((f) => f.id.toUpperCase() === item.id.toUpperCase());
      if (exists) {
        onRemoveFund(exists);
        return;
      }
      try {
        const live = await fetchMutualFundDetail(item.id);
        onAddOrUpdateFund(live);
      } catch {
        onAddOrUpdateFund({
          id: item.id,
          source: 'amfi',
          schemeCode: item.schemeCode,
          symbol: item.id,
          name: item.schemeName,
          amc: item.amc,
          category: item.rawCategory || item.category,
          plan: (item.plan as MutualFundProfile['plan']) || 'Direct',
          currency: 'INR',
          currencySymbol: '₹',
          latestNav: item.latestNav ?? 0,
          navDate: item.navDate || new Date().toISOString().slice(0, 10),
          dayChangePct: 0,
          cagr1Y: null,
          cagr3Y: null,
          cagr5Y: null,
          history: [],
        });
      }
    },
    [allFunds, onAddOrUpdateFund, onRemoveFund],
  );

  const handleToggleCompare = useCallback((id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 5 ? [...prev, id] : prev,
    );
  }, []);

  const handleSearchRemote = useCallback(async (q: string): Promise<AssetSearchMatch[]> => {
    const matches = await searchMutualFunds(q);
    return matches.map((m) => ({
      id: m.id,
      symbol: m.symbol,
      name: m.name,
      sublabel: m.sublabel,
      badge: m.plan,
    }));
  }, []);

  const handleSelectRemote = useCallback(
    async (match: AssetSearchMatch) => {
      const detail = await fetchMutualFundDetail(match.id);
      onAddOrUpdateFund(detail);
      onSelectFund(detail.id);
    },
    [onAddOrUpdateFund, onSelectFund],
  );

  const { ref: mfChartRef, width: mfMeasuredW } = useElementSize<HTMLDivElement>(760, 240);
  const { ref: mfModalChartRef, width: mfModalMeasuredW } =
    useElementSize<HTMLDivElement>(720, 280);

  // Build SVG wealth trajectory path coordinates
  const buildWealthGeom = useCallback(
    (boxWidth: number, h: number) => {
      const series = projection.yearlySeries;
      const w = Math.max(300, boxWidth - 24);
      const padL = 16;
      const padR = 16;
      const padT = 18;
      const padB = 28;
      const plotW = Math.max(120, w - padL - padR);
      const plotH = h - padT - padB;
      const maxVal = Math.max(1, ...series.map((s) => s.corpus));

      const pts = series.map((s, idx) => {
        const x =
          series.length <= 1
            ? padL + plotW / 2
            : padL + (idx / (series.length - 1)) * plotW;
        const yCorpus = padT + plotH - (s.corpus / maxVal) * plotH;
        const yInvested = padT + plotH - (s.invested / maxVal) * plotH;
        return { ...s, x, yCorpus, yInvested };
      });

      const corpusPath = pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yCorpus.toFixed(1)}`)
        .join(' ');
      const investedPath = pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yInvested.toFixed(1)}`)
        .join(' ');
      const areaPath =
        pts.length > 0
          ? `${corpusPath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
          : '';

      return { w, h, padT, plotH, pts, corpusPath, investedPath, areaPath };
    },
    [projection.yearlySeries],
  );

  const chartGeom = useMemo(
    () => buildWealthGeom(mfMeasuredW, 240),
    [buildWealthGeom, mfMeasuredW],
  );
  const modalChartGeom = useMemo(
    () => buildWealthGeom(mfModalMeasuredW, 280),
    [buildWealthGeom, mfModalMeasuredW],
  );

  const activePoint =
    hoverYearIdx !== null && chartGeom.pts[hoverYearIdx]
      ? chartGeom.pts[hoverYearIdx]
      : chartGeom.pts[chartGeom.pts.length - 1];

  const headerMetrics: ValuationHeaderMetric[] = useMemo(
    () => [
      {
        label: 'Latest NAV',
        value: formatNavValue(activeFund.latestNav, sym, activeFund.source === 'amfi'),
        onClick: () => setNavModalFund(activeFund),
        clickTitle: `Open ${activeFund.name} NAV history`,
      },
      {
        label: `Projected Corpus (${activeSip.horizonYears}Y)`,
        value: formatFundCurrency(projection.finalCorpus, activeFund.currency, sym),
      },
      {
        label: 'Wealth Multiple',
        value: `${projection.wealthMultiple.toFixed(2)}×`,
        tone: 'positive',
        isBadge: true,
      },
      {
        label: 'Model CAGR',
        value: `${activeSip.expectedCagrPct.toFixed(1)}%`,
      },
    ],
    [
      activeFund,
      activeSip.expectedCagrPct,
      activeSip.horizonYears,
      projection.finalCorpus,
      projection.wealthMultiple,
      sym,
    ],
  );

  const watchlistItems: WatchlistEntryItem[] = useMemo(
    () =>
      allFunds.map((f) => ({
        id: f.id,
        symbol: f.source === 'amfi' ? `AMFI:${f.schemeCode}` : f.symbol,
        name: f.name,
        sublabel: `${f.amc} · ${f.plan}`,
        badge: f.plan.toUpperCase(),
        priceText: `${f.currencySymbol}${f.latestNav.toFixed(2)}`,
        dayChangePct: f.dayChangePct,
        sparkline: f.history.slice(-16).map((p) => p.nav),
      })),
    [allFunds],
  );

  const fundById = useMemo(
    () => new Map(allFunds.map((f) => [f.id, f])),
    [allFunds],
  );
  const canRemoveWatchlist = allFunds.length > 1;

  const sipInputsPanel = (embedded = false) => (
    <section className={embedded ? '' : 'axiom-card rounded-3xl p-4 sm:p-5'}>
      {!embedded ? (
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <span className="micro-label">Wealth Projector</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              SIP &amp; Lump-Sum Inputs
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onResetSip(activeFund.id)}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Defaults</span>
            </button>
            <button
              type="button"
              onClick={handleToggleLeftCollapse}
              title="Collapse SIP inputs panel"
              aria-label="Collapse SIP inputs panel"
              className="inline-flex h-7 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              Hide
            </button>
          </div>
        </div>
      ) : (
        <div className="mb-4 flex items-center justify-end">
          <button
            type="button"
            onClick={() => onResetSip(activeFund.id)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Defaults</span>
          </button>
        </div>
      )}

      <div className="space-y-4">
        {/* Monthly SIP */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <ConceptLabel
              title="Monthly SIP (Systematic Investment Plan)"
              definition="Fixed amount invested every month regardless of market highs or lows—automatically buying more units when NAV dips and smoothing timing risk."
              badgeText="Rupee / Dollar Cost Averaging"
              badgeTone="positive"
              liveContext={`Current: ${formatFundCurrency(activeSip.monthlySip, activeFund.currency, sym)}/mo (${formatFundCurrency(activeSip.monthlySip * 12, activeFund.currency, sym)}/yr in Year 1)`}
              className="font-medium text-[var(--ink-secondary)]"
            >
              Monthly SIP
            </ConceptLabel>
            <span className="font-mono font-bold text-[var(--ink-primary)] tabular-nums">
              {formatFundCurrency(activeSip.monthlySip, activeFund.currency, sym)}/mo
            </span>
          </div>
          <input
            type="range"
            className="aether-slider w-full"
            min={sipMin}
            max={sipMax}
            step={sipStep}
            value={Math.min(sipMax, Math.max(sipMin, activeSip.monthlySip))}
            style={{
              background: sliderBg(activeSip.monthlySip, sipMin, sipMax),
            }}
            onChange={(e) =>
              onUpdateSip(activeFund.id, { monthlySip: Number(e.target.value) })
            }
          />
        </div>

        {/* Initial Lump Sum */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <ConceptLabel
              title="Initial Lump Sum"
              definition="One-time upfront capital deployed on Day 1. Unlike SIPs, the entire lump sum compounds from Month 1 over the full horizon."
              badgeText="Compounds from Day 1"
              badgeTone="positive"
              liveContext={`Upfront Capital: ${formatFundCurrency(activeSip.initialLumpSum, activeFund.currency, sym)}`}
              className="font-medium text-[var(--ink-secondary)]"
            >
              Initial Lump Sum
            </ConceptLabel>
            <span className="font-mono font-bold text-[var(--ink-primary)] tabular-nums">
              {formatFundCurrency(activeSip.initialLumpSum, activeFund.currency, sym)}
            </span>
          </div>
          <input
            type="range"
            className="aether-slider w-full"
            min={0}
            max={lumpMax}
            step={lumpStep}
            value={Math.min(lumpMax, Math.max(0, activeSip.initialLumpSum))}
            style={{
              background: sliderBg(activeSip.initialLumpSum, 0, lumpMax),
            }}
            onChange={(e) =>
              onUpdateSip(activeFund.id, { initialLumpSum: Number(e.target.value) })
            }
          />
        </div>

        {/* Annual Step-Up % */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <ConceptLabel
              title="Annual Step-Up SIP %"
              definition="Automatically increases your monthly SIP by a fixed percentage every year as your income grows—dramatically accelerating long-term corpus."
              badgeText="Higher step-up ↑ boosts corpus"
              badgeTone="positive"
              liveContext={`+ ${activeSip.annualStepUpPct.toFixed(0)}% SIP increase every 12 months`}
              className="font-medium text-[var(--ink-secondary)]"
            >
              Annual Step-Up SIP
            </ConceptLabel>
            <span className="font-mono font-bold text-[var(--ink-primary)] tabular-nums">
              {activeSip.annualStepUpPct.toFixed(0)}% / yr
            </span>
          </div>
          <input
            type="range"
            className="aether-slider w-full"
            min={0}
            max={25}
            step={1}
            value={activeSip.annualStepUpPct}
            style={{
              background: sliderBg(activeSip.annualStepUpPct, 0, 25),
            }}
            onChange={(e) =>
              onUpdateSip(activeFund.id, { annualStepUpPct: Number(e.target.value) })
            }
          />
        </div>

        {/* Horizon */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <ConceptLabel
              title="Investment Horizon"
              definition="Total number of years your capital stays invested. Equity mutual funds reward longer horizons (7+ years) because compounding accelerates in later years."
              badgeText="Longer horizon ↑ multiplies wealth"
              badgeTone="positive"
              liveContext={`${activeSip.horizonYears} Years (${activeSip.horizonYears * 12} monthly contributions)`}
              className="font-medium text-[var(--ink-secondary)]"
            >
              Investment Horizon
            </ConceptLabel>
            <span className="font-mono font-bold text-[var(--ink-primary)] tabular-nums">
              {activeSip.horizonYears} Years
            </span>
          </div>
          <input
            type="range"
            className="aether-slider w-full"
            min={1}
            max={25}
            step={1}
            value={activeSip.horizonYears}
            style={{
              background: sliderBg(activeSip.horizonYears, 1, 25),
            }}
            onChange={(e) =>
              onUpdateSip(activeFund.id, { horizonYears: Number(e.target.value) })
            }
          />
        </div>

        {/* Expected CAGR */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <ConceptLabel
              title="Expected CAGR (Annual Return)"
              definition="Compound Annual Growth Rate: the steady yearly return percentage assumed across your holding period, compounded monthly."
              badgeText="Higher CAGR ↑ raises final corpus"
              badgeTone="positive"
              liveContext={`Model Return: ${activeSip.expectedCagrPct.toFixed(1)}% vs 3Y Actual: ${activeFund.cagr3Y !== null ? `${activeFund.cagr3Y.toFixed(1)}%` : 'N/A'}`}
              className="font-medium text-[var(--ink-secondary)]"
            >
              Expected CAGR
            </ConceptLabel>
            <span className="font-mono font-bold text-[var(--ink-primary)] tabular-nums">
              {activeSip.expectedCagrPct.toFixed(1)}%
            </span>
          </div>
          <input
            type="range"
            className="aether-slider w-full"
            min={6}
            max={20}
            step={0.5}
            value={activeSip.expectedCagrPct}
            style={{
              background: sliderBg(activeSip.expectedCagrPct, 6, 20),
            }}
            onChange={(e) =>
              onUpdateSip(activeFund.id, { expectedCagrPct: Number(e.target.value) })
            }
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeFund.cagr3Y !== null ? (
              <button
                type="button"
                onClick={() =>
                  onUpdateSip(activeFund.id, {
                    expectedCagrPct: Math.min(20, Math.max(6, activeFund.cagr3Y!)),
                  })
                }
                className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                Match 3Y ({activeFund.cagr3Y.toFixed(1)}%)
              </button>
            ) : null}
            {activeFund.cagr5Y !== null ? (
              <button
                type="button"
                onClick={() =>
                  onUpdateSip(activeFund.id, {
                    expectedCagrPct: Math.min(20, Math.max(6, activeFund.cagr5Y!)),
                  })
                }
                className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                Match 5Y ({activeFund.cagr5Y.toFixed(1)}%)
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );

  const mobileSheetSummary = (
    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Invested
        </div>
        <div className="font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums">
          {formatFundCurrency(projection.totalInvested, activeFund.currency, sym)}
        </div>
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Corpus
        </div>
        <div className="font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums">
          {formatFundCurrency(projection.finalCorpus, activeFund.currency, sym)}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Gain
        </div>
        <div
          className="font-mono text-xs font-bold tabular-nums"
          style={{ color: 'var(--pos-ink)' }}
        >
          +{formatFundCurrency(projection.wealthGained, activeFund.currency, sym)}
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
                      color: m.tone === 'positive' ? 'var(--pos-ink)' : 'var(--ink-primary)',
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
            SIP Inputs
          </button>
        </div>
      ) : (
        <TerminalValuationHeader
          title={activeFund.name}
          subtitle={`${activeFund.amc} · ${activeFund.category} · ${activeFund.plan} Plan · NAV ${activeFund.navDate}`}
          metrics={headerMetrics}
          isStarred={isStarred}
          onToggleStar={onToggleStar}
          watchlistTitle="Mutual Funds & ETFs Watchlist"
          watchlistItems={watchlistItems}
          activeWatchlistId={activeFund.id}
          canRemoveWatchlistItem={canRemoveWatchlist}
          watchlistPinned={watchlistPinned}
          hasRemovedSeeds={removedSeedIds.length > 0}
          onSelectWatchlistItem={onSelectFund}
          onRemoveWatchlistItem={(id) => {
            const found = fundById.get(id);
            if (found) onRemoveFund(found);
          }}
          onOpenChartFromWatchlist={(id) => {
            const found = fundById.get(id);
            if (found) setNavModalFund(found);
          }}
          onOpenAddWatchlist={() => onSetSearchOpen(true)}
          onTogglePinWatchlist={onToggleWatchlistPinned}
          onRestoreWatchlistDefaults={onRestoreDefaults}
          onOpenMobileAssumptions={() => setMobileInputsOpen(true)}
          mobileAssumptionsLabel="SIP Inputs"
        />
      )}

      <TerminalSubNav
        items={MF_TERMINAL_TABS}
        activeId={terminalTab}
        onSelect={handleTabChange}
        layoutId="mf-terminal-subnav"
        onOpenMobileAssumptions={hideInspectorHeader ? undefined : () => setMobileInputsOpen(true)}
        assumptionsLabel="SIP Inputs"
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
              <span>Show SIP Inputs</span>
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
                    title="Mutual Funds Watchlist"
                    items={watchlistItems}
                    activeId={activeFund.id}
                    canRemove={canRemoveWatchlist}
                    pinned={watchlistPinned}
                    hasRemovedSeeds={removedSeedIds.length > 0}
                    onSelect={onSelectFund}
                    onRemove={(id) => {
                      const found = fundById.get(id);
                      if (found) onRemoveFund(found);
                    }}
                    onOpenChart={(id) => {
                      const found = fundById.get(id);
                      if (found) setNavModalFund(found);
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
                {sipInputsPanel(false)}
              </div>
            </aside>
          ) : null}

          <div className="min-w-0 space-y-6">
            {terminalTab === 'discover' ? (
              <MfDiscoverPanel
                activeId={activeFund.id}
                watchlistIds={new Set(allFunds.map((f) => f.id.toUpperCase()))}
                compareIds={compareIds}
                onOpenFund={(id) => void handleOpenFundFromDiscover(id)}
                onToggleWatchlist={(item) => void handleToggleWatchlistFromDiscover(item)}
                onToggleCompare={handleToggleCompare}
                onJumpToCompare={() => {
                  setCompareSubView('compare');
                  setTerminalTab('compare');
                }}
              />
            ) : null}

            {terminalTab === 'performance' ? (
              <MfPerformanceRiskPanel
                fund={activeFund}
                fullHistory={fullHistory}
                loadingHistory={loadingHistory}
                metadataOverride={metadataOverride}
                mode="performance"
              />
            ) : null}

            {terminalTab === 'risk' ? (
              <MfPerformanceRiskPanel
                fund={activeFund}
                fullHistory={fullHistory}
                loadingHistory={loadingHistory}
                metadataOverride={metadataOverride}
                mode="risk"
              />
            ) : null}

            {terminalTab === 'holdings' ? (
              <MfHoldingsPanel
                schemeFamilyKey={activeFamilyKey}
                schemeCode={activeFund.schemeCode}
                schemeName={activeFund.name}
                amc={activeFund.amc}
                snapshots={familySnapshots}
                onSnapshotsChanged={reloadSnapshots}
                onOpenEquitySymbol={onOpenEquitySymbol}
              />
            ) : null}

            {terminalTab === 'sip' ? (
              <MfSipPanel
                fund={activeFund}
                fullHistory={fullHistory}
                onLaunchVirtualSip={(_amt, mode) => {
                  if (onLaunchVirtual) onLaunchVirtual(activeFund.symbol, mode === 'simulate' ? 1 : 0);
                }}
                onJumpToCompare={() => {
                  setCompareSubView('compare');
                  setTerminalTab('compare');
                }}
              />
            ) : null}

            {terminalTab === 'expenses' ? (
              <MfExpensesPanel
                fund={activeFund}
                fullHistory={fullHistory}
                variants={variants}
              />
            ) : null}

            {terminalTab === 'management' ? (
              <MfManagementPanel
                schemeFamilyKey={activeFamilyKey}
                schemeCode={activeFund.schemeCode}
                schemeName={activeFund.name}
                metadata={metadataOverride}
                onMetadataSaved={(next) => setMetadataOverride(next)}
              />
            ) : null}

            {terminalTab === 'compare' ? (
              <MfCompareOverlapPanel
                activeFund={activeFund}
                allFunds={allFunds}
                compareIds={compareIds.length > 0 ? compareIds : [activeFund.id]}
                snapshots={allSnapshots}
                onSetCompareIds={setCompareIds}
                onOpenEquitySymbol={onOpenEquitySymbol}
                initialSubView={compareSubView}
              />
            ) : null}

            {terminalTab === 'changes' ? (
              <MfPortfolioChangesPanel
                snapshots={familySnapshots}
                onOpenEquitySymbol={onOpenEquitySymbol}
              />
            ) : null}

            {terminalTab === 'overview' ? (
              <>
                {/* Contextual Research Actions */}
                <section className="axiom-card rounded-3xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--ink-secondary)]">
                      <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-semibold text-[var(--ink-primary)]">
                        {activeFund.plan} Plan
                      </span>
                      <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5">
                        {liveExtraMeta.option || (activeFund.name.toLowerCase().includes('idcw') ? 'IDCW' : 'Growth')}
                      </span>
                      {liveExtraMeta.structure && (
                        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5">
                          {liveExtraMeta.structure}
                        </span>
                      )}
                      {liveExtraMeta.inceptionDate && (
                        <span className="font-mono">
                          Age: {formatFundAge(liveExtraMeta.inceptionDate)}
                        </span>
                      )}
                      {liveExtraMeta.isinGrowth && (
                        <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                          ISIN {liveExtraMeta.isinGrowth}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          handleToggleCompare(activeFund.id);
                          setCompareSubView('compare');
                          setTerminalTab('compare');
                        }}
                        className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                      >
                        Compare
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCompareSubView('overlap');
                          setTerminalTab('compare');
                        }}
                        className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                      >
                        Analyze Overlap
                      </button>
                      <button
                        type="button"
                        onClick={() => setTerminalTab('sip')}
                        className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                      >
                        SIP Analysis
                      </button>
                      {onLaunchVirtual && (
                        <>
                          <button
                            type="button"
                            onClick={() => onLaunchVirtual(activeFund.symbol, 0)}
                            className="h-8 rounded-lg bg-[var(--accent-solid-bg)] px-2.5 text-[11px] font-semibold text-[var(--accent-solid-ink)]"
                          >
                            Invest Virtually
                          </button>
                          <button
                            type="button"
                            onClick={() => onLaunchVirtual(activeFund.symbol, 1)}
                            className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                          >
                            Historical Sim
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Key Financial Statistics (never displays 0 for unavailable fields) */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    {[
                      ['Latest NAV', formatNav(activeFund.latestNav, sym)],
                      ['AUM', formatAumFromCrores(metadataOverride?.aumCrores)],
                      ['Expense Ratio', metadataOverride?.expenseRatioPct != null ? formatPct2(metadataOverride.expenseRatioPct) : 'Unavailable'],
                      ['Min SIP', metadataOverride?.minSip != null ? `₹${metadataOverride.minSip.toLocaleString('en-IN')}` : 'Unavailable'],
                      ['Exit Load', metadataOverride?.exitLoad || 'Unavailable'],
                      ['Riskometer', metadataOverride?.riskometer || 'Unavailable'],
                      ['Fund Manager', metadataOverride?.fundManager || 'Unavailable'],
                      ['Benchmark', metadataOverride?.benchmark || 'Price proxy only'],
                      ['Holdings', familySnapshots[0] ? String(familySnapshots[0].holdings.length) : 'Not imported'],
                      ['Cash Alloc.', familySnapshots[0] ? formatPct2(familySnapshots[0].cashWeightPct) : 'Unavailable'],
                      ['Inception', liveExtraMeta.inceptionDate ? formatDdMmmYyyy(liveExtraMeta.inceptionDate) : 'Loading…'],
                      ['10Y / Since Inc.', liveExtraMeta.cagr10Y != null ? formatPct2(liveExtraMeta.cagr10Y, true) : formatPct2(liveExtraMeta.sinceInceptionCagr, true)],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
                        <div className="text-[10px] text-[var(--ink-muted)]">{k}</div>
                        <div className="mt-0.5 truncate font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums" title={v}>
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>

                  {metadataOverride?.investmentObjective && (
                    <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-secondary)]">
                      <strong className="text-[var(--ink-primary)]">Investment Objective:</strong> {metadataOverride.investmentObjective}{' '}
                      <span className="text-[10px] text-[var(--ink-muted)]">({metadataOverride.sourceLabel})</span>
                    </div>
                  )}

                  {/* Data Coverage Strip */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px]">
                    <span className="font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Coverage:</span>
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--ink-secondary)]">
                      NAV: {fullHistory.length > 0 ? `Complete (${fullHistory.length} pts)` : 'Partial'}
                    </span>
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--ink-secondary)]">
                      Holdings: {familySnapshots[0] ? `Disclosed (${formatDdMmmYyyy(familySnapshots[0].snapshotDate)})` : 'Manual import required'}
                    </span>
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--ink-secondary)]">
                      TER / AUM / Manager: {metadataOverride ? 'Verified local' : 'Unavailable from free feed'}
                    </span>
                  </div>

                  {activeInsights.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
                      {activeInsights.map((ins) => (
                        <div key={ins.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--ink-secondary)]">
                            <strong className="text-[var(--ink-primary)]">{ins.title}:</strong> {ins.detail}
                          </span>
                          <span className="font-mono text-[10px] font-bold text-[var(--ink-primary)]">{ins.metric}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Wealth Compounding Trajectory Chart */}
                <section className="axiom-card group rounded-3xl p-5 sm:p-6">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setWealthModalOpen(true)}
                      title="Expand Wealth Compounding Trajectory"
                      className="cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="micro-label">Step-Up Compounding Curve</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 text-[var(--ink-muted)] opacity-55 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--ink-primary)] group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </div>
                      <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                        Invested Capital vs. Projected Corpus
                      </h2>
                    </button>
                    {activePoint ? (
                      <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                        <span className="text-[var(--ink-muted)]">
                          {activePoint.label}:{' '}
                          <strong className="text-[var(--ink-primary)]">
                            {formatFundCurrency(activePoint.corpus, activeFund.currency, sym)}
                          </strong>
                        </span>
                        <span style={{ color: 'var(--pos-ink)' }}>
                          +{formatFundCurrency(activePoint.wealthGained, activeFund.currency, sym)}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div
                    ref={mfChartRef}
                    role="button"
                    tabIndex={0}
                    onClick={() => setWealthModalOpen(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setWealthModalOpen(true);
                      }
                    }}
                    title="Click to expand Compounding Curve"
                    className="group/chart relative cursor-pointer overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)]/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-muted)] opacity-0 backdrop-blur-sm transition-opacity group-hover/chart:opacity-100"
                    >
                      <span>Expand</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </span>
                    <svg
                      viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`}
                      style={{ height: `${chartGeom.h}px` }}
                      className="block w-full select-none"
                      onMouseLeave={() => setHoverYearIdx(null)}
                    >
                      <defs>
                        <linearGradient id="mf-corpus-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--chart-fcff)" stopOpacity="0.28" />
                          <stop offset="100%" stopColor="var(--chart-fcff)" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>

                      {[0.25, 0.5, 0.75].map((frac) => {
                        const y = chartGeom.padT + chartGeom.plotH * frac;
                        return (
                          <line
                            key={frac}
                            x1={16}
                            x2={chartGeom.w - 16}
                            y1={y}
                            y2={y}
                            stroke="var(--grid-line)"
                            strokeDasharray="3 4"
                          />
                        );
                      })}

                      {chartGeom.areaPath ? (
                        <path d={chartGeom.areaPath} fill="url(#mf-corpus-grad)" />
                      ) : null}

                      {chartGeom.investedPath ? (
                        <path
                          d={chartGeom.investedPath}
                          fill="none"
                          stroke="var(--ink-muted)"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                        />
                      ) : null}

                      {chartGeom.corpusPath ? (
                        <path
                          d={chartGeom.corpusPath}
                          fill="none"
                          stroke="var(--chart-fcff)"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ) : null}

                      {chartGeom.pts.map((pt, idx) => (
                        <g key={pt.year}>
                          <rect
                            x={pt.x - 14}
                            y={chartGeom.padT}
                            width={28}
                            height={chartGeom.plotH}
                            fill="transparent"
                            onMouseEnter={() => setHoverYearIdx(idx)}
                          />
                          <circle
                            cx={pt.x}
                            cy={pt.yCorpus}
                            r={hoverYearIdx === idx ? 5 : 3}
                            fill="var(--chart-fcff)"
                            stroke="var(--bg-panel)"
                            strokeWidth={1.5}
                          />
                          {chartGeom.pts.length <= 12 ||
                          idx % 2 === 0 ||
                          idx === chartGeom.pts.length - 1 ? (
                            <text
                              x={pt.x}
                              y={chartGeom.h - 6}
                              textAnchor="middle"
                              className="fill-[var(--ink-muted)] font-mono text-[10px]"
                            >
                              {pt.label}
                            </text>
                          ) : null}
                        </g>
                      ))}
                    </svg>

                    <div className="mt-2 flex items-center justify-between px-1 font-mono text-[11px] text-[var(--ink-muted)]">
                      <span className="flex items-center gap-1.5">
                        <span className="inline-block h-2 w-2 rounded-full bg-[var(--chart-fcff)]" />
                        Projected Corpus
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-[var(--ink-muted)]" />
                        Total Invested
                      </span>
                    </div>
                  </div>
                </section>

                {/* 2-Column Corpus Breakdown + Fund Scorecard */}
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <section className="axiom-card flex flex-col justify-between rounded-3xl p-5 sm:p-6">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="micro-label">Projected Maturity</span>
                          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                            Corpus &amp; Historical Returns
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setNavModalFund(activeFund)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                        >
                          <LineChart className="h-3.5 w-3.5" />
                          <span>NAV History</span>
                        </button>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 font-mono tabular-nums">
                        <div className="axiom-subcard rounded-2xl p-3">
                          <ConceptLabel
                            title="Total Invested Capital"
                            definition="Total out-of-pocket cash contributed across your initial lump sum plus all stepped-up monthly SIP installments."
                            badgeText="Your principal"
                            className="text-[10px] text-[var(--ink-muted)]"
                          >
                            TOTAL INVESTED
                          </ConceptLabel>
                          <div className="mt-1 text-base font-bold text-[var(--ink-primary)]">
                            {formatFundCurrency(projection.totalInvested, activeFund.currency, sym)}
                          </div>
                        </div>
                        <div className="axiom-subcard rounded-2xl p-3">
                          <ConceptLabel
                            title="Estimated Wealth Gained"
                            definition="Pure investment profit earned above your principal: Projected Final Corpus minus Total Invested Capital."
                            badgeText="Compounding profit"
                            badgeTone="positive"
                            liveContext={`${projection.wealthMultiple.toFixed(2)}× total invested capital`}
                            className="text-[10px] text-[var(--ink-muted)]"
                          >
                            WEALTH GAINED
                          </ConceptLabel>
                          <div
                            className="mt-1 text-base font-bold"
                            style={{ color: 'var(--pos-ink)' }}
                          >
                            +{formatFundCurrency(projection.wealthGained, activeFund.currency, sym)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {[
                        { label: '1Y CAGR', val: activeFund.cagr1Y },
                        { label: '3Y CAGR', val: activeFund.cagr3Y },
                        { label: '5Y CAGR', val: activeFund.cagr5Y },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="axiom-subcard flex items-center justify-between rounded-2xl px-3 py-2.5"
                        >
                          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                            {item.label}
                          </span>
                          <span
                            className="font-mono text-xs font-bold tabular-nums"
                            style={{
                              color:
                                item.val === null
                                  ? 'var(--ink-muted)'
                                  : item.val >= 0
                                    ? 'var(--pos-ink)'
                                    : 'var(--neg-ink)',
                            }}
                          >
                            {item.val !== null ? `${item.val.toFixed(1)}%` : 'N/A'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="axiom-card rounded-3xl p-5 sm:p-6">
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <span className="micro-label">Zero-Jargon Audit</span>
                        <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                          Fund Scorecard
                        </h2>
                      </div>
                      <ConceptLabel
                        title="Plan Type & Expense Ratio Drag"
                        definition="Direct Plans & ETFs avoid distributor trail commissions (~0.8%–1.2%/yr), keeping significantly more compounding inside your portfolio compared to Regular Plans."
                        badgeText={
                          activeFund.plan === 'Regular'
                            ? 'Higher expense ratio drag'
                            : 'Lower cost share class'
                        }
                        badgeTone={activeFund.plan === 'Regular' ? 'negative' : 'positive'}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]"
                      >
                        {activeFund.plan === 'Regular' ? (
                          <ShieldAlert className="h-3 w-3 text-[var(--neg-color)]" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3 text-[var(--pos-color)]" />
                        )}
                        <span>{activeFund.plan}</span>
                      </ConceptLabel>
                    </div>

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
                          {projection.whatsGood.map((line, i) => (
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
                          {projection.whatsBad.map((line, i) => (
                            <li key={i}>• {line}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </section>
                </div>
              </>
            ) : null}

            {terminalTab === 'overview' ? (
              <section className="axiom-card rounded-3xl p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="micro-label">5×5 Maturity Sensitivity</span>
                    <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                      Return % (CAGR) vs. Horizon (Years)
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Click any tile to snap horizon and expected CAGR
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-2 font-mono text-xs tabular-nums">
                    <thead>
                      <tr>
                        <th className="px-2 py-1 text-left text-[11px] font-semibold text-[var(--ink-muted)]">
                          CAGR \ YRS
                        </th>
                        {projection.horizonAxis.map((h) => (
                          <th
                            key={h}
                            className="px-2 py-1 text-center text-xs font-semibold text-[var(--ink-secondary)]"
                          >
                            {h}Y
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {projection.matrix.map((row, rIdx) => (
                        <tr key={projection.cagrAxis[rIdx]}>
                          <td className="px-2 py-1 text-xs font-semibold text-[var(--ink-secondary)]">
                            {projection.cagrAxis[rIdx].toFixed(1)}%
                          </td>
                          {row.map((cell) => (
                            <td key={`${cell.cagrPct}-${cell.horizonYears}`}>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateSip(activeFund.id, {
                                    horizonYears: cell.horizonYears,
                                    expectedCagrPct: cell.cagrPct,
                                  })
                                }
                                className={`flex w-full min-h-[54px] flex-col items-center justify-center rounded-2xl px-2.5 py-2.5 transition-transform hover:scale-[1.02] ${
                                  cell.isCurrent
                                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)] shadow-sm'
                                    : 'border border-[var(--pos-border)] bg-[var(--pos-bg)] text-[var(--pos-ink)]'
                                }`}
                              >
                                <span className="text-xs font-bold">
                                  {formatFundCurrency(cell.finalCorpus, activeFund.currency, sym)}
                                </span>
                                <span className="mt-0.5 text-[10px] opacity-80">
                                  +{formatFundCurrency(cell.wealthGained, activeFund.currency, sym)}
                                </span>
                              </button>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}

            {terminalTab === 'prices' ? (
              <HistoricalPricesTab
                symbol={activeFund.symbol}
                name={activeFund.name}
                workspace="mutual_funds"
                currencySymbol={activeFund.currencySymbol}
                fundHistory={fullHistory.length > 0 ? fullHistory : activeFund.history}
              />
            ) : null}

            {terminalTab === 'news' ? (
              <AssetHeadlinesCard
                symbol={activeFund.symbol}
                title={`${activeFund.amc || activeFund.name} Headlines`}
                query={activeFund.amc || activeFund.name}
                maxItems={10}
                onOpenAllNews={onOpenAllNews}
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* Mobile SIP Inputs Bottom Sheet */}
      <MobileBottomSheet
        open={mobileInputsOpen}
        onClose={() => setMobileInputsOpen(false)}
        title="SIP & Lump-Sum Inputs"
        subtitle={activeFund.amc}
        headerSummary={mobileSheetSummary}
      >
        {sipInputsPanel(true)}
      </MobileBottomSheet>

      {/* Mutual Fund Search Modal */}
      <AssetSearchModal
        open={searchOpen}
        onClose={() => onSetSearchOpen(false)}
        placeholder="Search Indian AMFI schemes (Parag Parikh, Nifty 50) or ETFs (SPY, VFIAX)..."
        liveSectionLabel="AMFI India & Global Fund Matches"
        savedSectionLabel="Tracked Mutual Funds & ETFs"
        savedItems={allFunds.map((f) => ({
          id: f.id,
          symbol: f.source === 'amfi' ? `AMFI:${f.schemeCode}` : f.symbol,
          name: f.name,
          sublabel: `${f.amc} · ${f.plan}`,
          priceText: `${f.currencySymbol}${f.latestNav.toFixed(2)}`,
          dayChangePct: f.dayChangePct,
        }))}
        activeId={activeFund.id}
        hasRemovedSeeds={removedSeedIds.length > 0}
        onRestoreDefaults={onRestoreDefaults}
        onSelectSaved={onSelectFund}
        onSearchRemote={handleSearchRemote}
        onSelectRemote={handleSelectRemote}
      />

      {/* Lightweight NAV History Modal */}
      <AnimatePresence>
        {navModalFund ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setNavModalFund(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            >
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <span className="micro-label">{navModalFund.amc} · Historical NAV</span>
                  <h3 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                    {navModalFund.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setNavModalFund(null)}
                  aria-label="Close NAV history chart"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <NavHistorySvg fund={navModalFund} />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Expanded Wealth Compounding Trajectory Modal */}
      <AnimatePresence>
        {wealthModalOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setWealthModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <span className="micro-label">
                    {activeFund.amc} · Step-Up Compounding Trajectory
                  </span>
                  <h3 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                    {activeFund.name} ({activeSip.horizonYears}Y @ {activeSip.expectedCagrPct.toFixed(1)}% CAGR)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setWealthModalOpen(false)}
                  aria-label="Close compounding trajectory modal"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {(() => {
                const modalPt =
                  wealthModalHoverIdx !== null && chartGeom.pts[wealthModalHoverIdx]
                    ? chartGeom.pts[wealthModalHoverIdx]
                    : chartGeom.pts[chartGeom.pts.length - 1];
                return modalPt ? (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs">
                    <span className="font-bold text-[var(--ink-primary)]">
                      {modalPt.label}
                    </span>
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="text-[var(--ink-secondary)]">
                        Invested:{' '}
                        <strong>
                          {formatFundCurrency(modalPt.invested, activeFund.currency, sym)}
                        </strong>
                      </span>
                      <span className="text-[var(--ink-primary)]">
                        Corpus:{' '}
                        <strong>
                          {formatFundCurrency(modalPt.corpus, activeFund.currency, sym)}
                        </strong>
                      </span>
                      <span style={{ color: 'var(--pos-ink)' }}>
                        Gain: +
                        <strong>
                          {formatFundCurrency(modalPt.wealthGained, activeFund.currency, sym)}
                        </strong>
                      </span>
                    </div>
                  </div>
                ) : null;
              })()}

              <div
                ref={mfModalChartRef}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
              >
                <svg
                  viewBox={`0 0 ${modalChartGeom.w} ${modalChartGeom.h}`}
                  style={{ height: `${modalChartGeom.h}px` }}
                  className="block w-full select-none"
                  onMouseLeave={() => setWealthModalHoverIdx(null)}
                >
                  <defs>
                    <linearGradient id="mf-corpus-grad-modal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-fcff)" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="var(--chart-fcff)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[0.25, 0.5, 0.75].map((frac) => {
                    const y = modalChartGeom.padT + modalChartGeom.plotH * frac;
                    return (
                      <line
                        key={`wm-grid-${frac}`}
                        x1={16}
                        x2={modalChartGeom.w - 16}
                        y1={y}
                        y2={y}
                        stroke="var(--grid-line)"
                        strokeDasharray="3 4"
                      />
                    );
                  })}
                  {modalChartGeom.areaPath ? (
                    <path d={modalChartGeom.areaPath} fill="url(#mf-corpus-grad-modal)" />
                  ) : null}
                  {modalChartGeom.investedPath ? (
                    <path
                      d={modalChartGeom.investedPath}
                      fill="none"
                      stroke="var(--ink-muted)"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                    />
                  ) : null}
                  {modalChartGeom.corpusPath ? (
                    <path
                      d={modalChartGeom.corpusPath}
                      fill="none"
                      stroke="var(--chart-fcff)"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}
                  {modalChartGeom.pts.map((pt, idx) => (
                    <g key={`wm-${pt.year}`}>
                      <rect
                        x={pt.x - 14}
                        y={modalChartGeom.padT}
                        width={28}
                        height={modalChartGeom.plotH}
                        fill="transparent"
                        onMouseEnter={() => setWealthModalHoverIdx(idx)}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.yCorpus}
                        r={wealthModalHoverIdx === idx ? 5.5 : 3.25}
                        fill="var(--chart-fcff)"
                        stroke="var(--bg-panel)"
                        strokeWidth={1.5}
                      />
                      {modalChartGeom.pts.length <= 12 ||
                      idx % 2 === 0 ||
                      idx === modalChartGeom.pts.length - 1 ? (
                        <text
                          x={pt.x}
                          y={modalChartGeom.h - 6}
                          textAnchor="middle"
                          className="fill-[var(--ink-muted)] font-mono text-[10px]"
                        >
                          {pt.label}
                        </text>
                      ) : null}
                    </g>
                  ))}
                </svg>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function NavHistorySvg({ fund }: { fund: MutualFundProfile }) {
  const [navRange, setNavRange] = useState<'1M' | '6M' | '1Y' | '3Y' | 'MAX'>('3Y');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const { ref: navBoxRef, width: navBoxW } = useElementSize<HTMLDivElement>(620, 224);

  const pts = useMemo(() => {
    const all = fund.history;
    if (all.length < 2) return all;
    const latestMs = Date.parse(all[all.length - 1].date) || Date.now();
    const daysMap: Record<typeof navRange, number> = {
      '1M': 32,
      '6M': 185,
      '1Y': 366,
      '3Y': 3 * 366,
      MAX: 36500,
    };
    const cutoff = latestMs - daysMap[navRange] * 86_400_000;
    const filtered = all.filter((p) => {
      const ms = Date.parse(p.date);
      return !Number.isFinite(ms) || ms >= cutoff;
    });
    return filtered.length >= 2 ? filtered : all;
  }, [fund.history, navRange]);

  if (pts.length < 2) {
    return (
      <p className="py-10 text-center text-xs text-[var(--ink-muted)]">
        Insufficient NAV history points.
      </p>
    );
  }
  const w = Math.max(280, navBoxW - 24);
  const h = 224;
  const pad = 16;
  const navs = pts.map((p) => p.nav);
  const min = Math.min(...navs);
  const max = Math.max(...navs);
  const span = Math.max(1e-6, max - min);

  const coords = pts.map((p, i) => ({
    ...p,
    x: pad + (i / (pts.length - 1)) * (w - pad * 2),
    y: pad + (1 - (p.nav - min) / span) * (h - pad * 2),
  }));
  const d = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const area = `${d} L ${coords[coords.length - 1].x.toFixed(1)} ${h - pad} L ${coords[0].x.toFixed(1)} ${h - pad} Z`;

  const startNav = pts[0].nav;
  const endNav = pts[pts.length - 1].nav;
  const periodChangePct = startNav > 0 ? ((endNav - startNav) / startNav) * 100 : 0;
  const activePt =
    hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono">
          <span className="text-lg font-bold text-[var(--ink-primary)]">
            {fund.currencySymbol}
            {activePt.nav.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
          <span className="text-xs text-[var(--ink-muted)]">{activePt.date}</span>
          <span
            className="rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            style={{
              color: periodChangePct >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)',
              backgroundColor: periodChangePct >= 0 ? 'var(--pos-bg)' : 'var(--neg-bg)',
              borderColor:
                periodChangePct >= 0 ? 'var(--pos-border)' : 'var(--neg-border)',
            }}
          >
            {periodChangePct >= 0 ? '+' : ''}
            {periodChangePct.toFixed(1)}% ({navRange})
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 font-mono text-[11px]">
          {(['1M', '6M', '1Y', '3Y', 'MAX'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setHoverIdx(null);
                setNavRange(r);
              }}
              className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
                navRange === r
                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={navBoxRef}
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
      >
        <svg
          viewBox={`0 0 ${w} ${h}`}
          style={{ height: `${h}px` }}
          className="block w-full select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setHoverIdx(Math.round(relX * (coords.length - 1)));
          }}
        >
          <defs>
            <linearGradient id="nav-hist-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-fcff)" stopOpacity="0.26" />
              <stop offset="100%" stopColor="var(--chart-fcff)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#nav-hist-grad)" />
          <path d={d} fill="none" stroke="var(--chart-fcff)" strokeWidth={2.3} />
          {hoverIdx !== null && coords[hoverIdx] ? (
            <>
              <line
                x1={coords[hoverIdx].x}
                x2={coords[hoverIdx].x}
                y1={pad}
                y2={h - pad}
                stroke="var(--ink-muted)"
                strokeDasharray="3 3"
              />
              <circle
                cx={coords[hoverIdx].x}
                cy={coords[hoverIdx].y}
                r={4.5}
                fill="var(--chart-fcff)"
                stroke="var(--bg-panel)"
                strokeWidth={2}
              />
            </>
          ) : null}
        </svg>
        <div className="mt-2 flex items-center justify-between font-mono text-xs text-[var(--ink-muted)]">
          <span>
            {pts[0].date} · {fund.currencySymbol}
            {pts[0].nav.toFixed(2)}
          </span>
          <span>
            {pts[pts.length - 1].date} · {fund.currencySymbol}
            {pts[pts.length - 1].nav.toFixed(2)}
          </span>
        </div>
      </div>
    </div>
  );
}
