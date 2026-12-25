import { BriefcaseBusiness, ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { computeSinglePeriodContributionPp } from '../../intelligence/activityEngine';
import type { NormalizedNewsArticle, TrendingSecurity, UniverseQuoteItem } from '../../intelligence/types';
import {
  computeLookThroughExposure,
  formatDdMmmYyyy,
  getAllMfSnapshots,
  normalizeSchemeFamilyKey,
  type MfPortfolioSnapshot,
} from '../../mutualFunds';
import { replay } from '../../portfolio/engine';
import { describe as describeInstrument } from '../../portfolio/presentation';
import { ticker as portfolioTicker, type Book } from '../../portfolio/model';
import type { Virtual } from '../../portfolio/simulation';
import { read as readRealBooks } from '../../portfolio/storage';
import { books as readVirtualBooks } from '../../portfolio/virtualStorage';
import { formatMarketTimestamp } from '../../intelligence/marketStatus';
import { formatQuotePrice, formatSignedPct, sentimentStyle, toneStyle } from './tickerFormat';

interface PortfolioIntelTabProps {
  quotes: UniverseQuoteItem[];
  trending: TrendingSecurity[];
  articles: NormalizedNewsArticle[];
  onSelectSecurity: (sec: TrendingSecurity) => void;
  onOpenPortfolio: () => void;
}

export function PortfolioIntelTab({
  quotes,
  trending,
  articles,
  onSelectSecurity,
  onOpenPortfolio,
}: PortfolioIntelTabProps) {
  const [sourceKind, setSourceKind] = useState<'real' | 'virtual'>('real');
  const [realBooks, setRealBooks] = useState<Book[]>([]);
  const [virtualBooks, setVirtualBooks] = useState<Virtual[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string>('');
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const [mfSnapshots, setMfSnapshots] = useState<MfPortfolioSnapshot[]>([]);

  useEffect(() => {
    let alive = true;
    void readRealBooks()
      .then((s) => {
        if (alive) setRealBooks(s.books.filter((b) => !b.archived));
      })
      .catch(() => {});
    void readVirtualBooks()
      .then((vs) => {
        if (alive) setVirtualBooks(vs.filter((b) => !b.archived));
      })
      .catch(() => {});
    void getAllMfSnapshots()
      .then((snaps) => {
        if (alive) setMfSnapshots(snaps);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const availableBooks = sourceKind === 'real' ? realBooks : virtualBooks;
  const activeBook =
    availableBooks.find((b) => b.id === selectedBookId) || availableBooks[0] || null;

  const holdingsSnapshot = useMemo(() => {
    if (!activeBook) return { positions: [] as Array<{ symbol: string; name: string; sector: string; asset: string; weightPct: number; quote?: UniverseQuoteItem; contribPp: number | null; trending?: TrendingSecurity }>, totalVal: 0, missingPrices: 0 };
    try {
      const r = replay(activeBook, selectedAccount === 'ALL' ? '' : selectedAccount);
      const quoteMap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));
      const trendMap = new Map(trending.map((t) => [t.quote.symbol.toUpperCase(), t]));
      let totalVal = 0;
      let missingPrices = 0;
      const temp: Array<{ symbol: string; name: string; sector: string; asset: string; marketVal: number; quote?: UniverseQuoteItem; trending?: TrendingSecurity }> = [];

      for (const h of r.holdings) {
        if (!h.qty.gt(0)) continue;
        const sym = portfolioTicker(h.t).toUpperCase();
        const q = quoteMap.get(sym);
        const qtyNum = Number(h.qty);
        const val = q ? qtyNum * q.price : Number(h.cost);
        if (!q) missingPrices += 1;
        totalVal += Math.max(0, val);
        temp.push({
          symbol: sym,
          name: h.t.name || q?.name || describeInstrument(sym).name,
          sector: q?.sector || h.t.sector || (h.t.asset === 'Fund' ? 'Mutual Funds (Indirect)' : h.t.asset === 'Crypto' ? 'Digital Assets' : 'Unclassified'),
          asset: h.t.asset,
          marketVal: Math.max(0, val),
          quote: q,
          trending: trendMap.get(sym),
        });
      }

      const positions = temp
        .map((p) => {
          const weightPct = totalVal > 0 ? (p.marketVal / totalVal) * 100 : 0;
          const contribPp = p.quote ? computeSinglePeriodContributionPp(weightPct, p.quote.changePct) : null;
          return { ...p, weightPct, contribPp };
        })
        .sort((a, b) => b.weightPct - a.weightPct);

      return { positions, totalVal, missingPrices };
    } catch {
      return { positions: [], totalVal: 0, missingPrices: 0 };
    }
  }, [activeBook, selectedAccount, quotes, trending]);

  const ownedSymbols = useMemo(
    () => new Set(holdingsSnapshot.positions.map((p) => p.symbol)),
    [holdingsSnapshot.positions],
  );

  const sectorExposure = useMemo(() => {
    const map = new Map<string, { weightPct: number; count: number; avgMoveSum: number; moveCount: number }>();
    for (const p of holdingsSnapshot.positions) {
      const prev = map.get(p.sector) || { weightPct: 0, count: 0, avgMoveSum: 0, moveCount: 0 };
      prev.weightPct += p.weightPct;
      prev.count += 1;
      if (p.quote) {
        prev.avgMoveSum += p.quote.changePct;
        prev.moveCount += 1;
      }
      map.set(p.sector, prev);
    }
    return Array.from(map.entries())
      .map(([sector, v]) => ({
        sector,
        weightPct: v.weightPct,
        count: v.count,
        avgMove: v.moveCount > 0 ? v.avgMoveSum / v.moveCount : null,
      }))
      .sort((a, b) => b.weightPct - a.weightPct);
  }, [holdingsSnapshot.positions]);

  const lookThroughSummary = useMemo(() => {
    if (holdingsSnapshot.positions.length === 0 || mfSnapshots.length === 0) return null;
    const snapByCode = new Map<string, string>();
    for (const s of mfSnapshots) {
      if (s.schemeCode) snapByCode.set(s.schemeCode, s.schemeFamilyKey);
    }
    const ltInputs = holdingsSnapshot.positions.map((p) => {
      const isFund = p.asset === 'Fund' || /ETF|BEES/i.test(p.symbol + p.name);
      const code = p.symbol.replace(/^AMFI:/i, '');
      const fam =
        snapByCode.get(code) ||
        (isFund ? normalizeSchemeFamilyKey('', p.name || p.symbol) : null);
      return {
        id: p.symbol,
        name: p.name,
        asset: p.asset,
        symbol: p.symbol,
        resolvedSymbol: p.symbol,
        sector: p.sector,
        currency: 'INR',
        marketValue: (p.weightPct / 100) * holdingsSnapshot.totalVal,
        isFundOrEtf: isFund,
        schemeFamilyKey: fam,
      };
    });
    return computeLookThroughExposure(ltInputs, mfSnapshots);
  }, [holdingsSnapshot, mfSnapshots]);

  const indirectSymbols = useMemo(() => {
    const set = new Set<string>();
    if (!lookThroughSummary) return set;
    for (const row of lookThroughSummary.rows) {
      if (row.indirectValue > 0 && row.resolvedSymbol && row.coverageStatus !== 'unresolved') {
        set.add(row.resolvedSymbol.toUpperCase());
      }
    }
    return set;
  }, [lookThroughSummary]);

  const affectedNews = useMemo(() => {
    const seen = new Set<string>();
    return articles.filter((a) => {
      if (a.isSyndicated) return false;
      const hitDirect = a.securities.some((s) => ownedSymbols.has(s.symbol));
      const hitIndirect = a.securities.some((s) => indirectSymbols.has(s.symbol));
      if (!hitDirect && !hitIndirect) return false;
      const key = a.clusterId || a.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [articles, ownedSymbols, indirectSymbols]);

  const estimatedMovePp = useMemo(() => {
    const priced = holdingsSnapshot.positions.filter((p) => p.contribPp !== null);
    if (priced.length === 0) return null;
    return Number(priced.reduce((sum, p) => sum + (p.contribPp || 0), 0).toFixed(2));
  }, [holdingsSnapshot.positions]);

  const sortedContrib = [...holdingsSnapshot.positions].filter((p) => p.contribPp !== null).sort((a, b) => (b.contribPp || 0) - (a.contribPp || 0));
  const bestContrib = sortedContrib[0] || null;
  const worstContrib = sortedContrib.length > 0 ? sortedContrib[sortedContrib.length - 1] : null;

  return (
    <div className="space-y-4">
      <div className="axiom-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setSourceKind('real');
                setSelectedBookId('');
                setSelectedAccount('ALL');
              }}
              className={`rounded-[9px] px-3 py-1 font-semibold ${
                sourceKind === 'real' ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'text-[var(--ink-secondary)]'
              }`}
            >
              Real Portfolios ({realBooks.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceKind('virtual');
                setSelectedBookId('');
                setSelectedAccount('ALL');
              }}
              className={`rounded-[9px] px-3 py-1 font-semibold ${
                sourceKind === 'virtual' ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'text-[var(--ink-secondary)]'
              }`}
            >
              Virtual Portfolios ({virtualBooks.length})
            </button>
          </div>
          {availableBooks.length > 0 ? (
            <select
              value={activeBook?.id || ''}
              onChange={(e) => {
                setSelectedBookId(e.target.value);
                setSelectedAccount('ALL');
              }}
              className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
            >
              {availableBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : null}
          {activeBook && activeBook.accounts.length > 1 ? (
            <select
              value={selectedAccount}
              onChange={(e) => setSelectedAccount(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
            >
              <option value="ALL">All accounts</option>
              {activeBook.accounts.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          ) : null}
        </div>
        <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
          Matched locally · Private quantities never leave this device
        </span>
      </div>

      {!activeBook || holdingsSnapshot.positions.length === 0 ? (
        <div className="axiom-card rounded-2xl p-8 text-center">
          <BriefcaseBusiness className="mx-auto h-7 w-7 text-[var(--ink-muted)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">
            No {sourceKind} portfolio holdings available yet.
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Add real transactions or load one of the 8 demo virtual portfolios to unlock personalized news, exposure, and contribution briefs.
          </p>
          <button
            type="button"
            onClick={onOpenPortfolio}
            className="mt-4 rounded-xl bg-[var(--accent-solid-bg)] px-4 py-2 text-xs font-bold text-[var(--accent-solid-ink)]"
          >
            Open Portfolio Workspace
          </button>
        </div>
      ) : (
        <>
          {/* Portfolio Daily Brief */}
          <section className="axiom-card rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                Portfolio Daily Brief · {activeBook.name} ({sourceKind === 'real' ? 'Real' : 'Virtual'})
              </h2>
              {holdingsSnapshot.missingPrices > 0 ? (
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  {holdingsSnapshot.missingPrices} holding{holdingsSnapshot.missingPrices === 1 ? '' : 's'} using cost fallback (not in current market universe)
                </span>
              ) : null}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Est. Daily Move (priced)</div>
                <div
                  className="mt-1 font-mono text-base font-bold tabular-nums"
                  style={{ color: toneStyle(estimatedMovePp).color }}
                >
                  {estimatedMovePp !== null ? formatSignedPct(estimatedMovePp, ' pp') : 'Unavailable'}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">Excludes deposits/withdrawals</div>
              </div>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Top Positive Contributor</div>
                <div className="mt-1 truncate font-mono text-sm font-bold text-[var(--ink-primary)]">
                  {bestContrib && (bestContrib.contribPp ?? 0) > 0 ? `${bestContrib.symbol} (${formatSignedPct(bestContrib.contribPp, ' pp')})` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Top Negative Contributor</div>
                <div className="mt-1 truncate font-mono text-sm font-bold text-[var(--ink-primary)]">
                  {worstContrib && (worstContrib.contribPp ?? 0) < 0 ? `${worstContrib.symbol} (${formatSignedPct(worstContrib.contribPp, ' pp')})` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Mapped News Stories</div>
                <div className="mt-1 font-mono text-base font-bold tabular-nums text-[var(--ink-primary)]">
                  {affectedNews.length}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">Direct holdings matched locally</div>
              </div>
            </div>
          </section>

          {/* Direct Sector Exposure + Holdings */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="axiom-card rounded-2xl p-4">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                Direct Sector Exposure
              </h3>
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                {lookThroughSummary && lookThroughSummary.hasEstimatedExposure
                  ? `Direct holdings shown below. Disclosed mutual fund look-through also tracks ${indirectSymbols.size} indirect securities (oldest disclosure ${formatDdMmmYyyy(lookThroughSummary.oldestDisclosureDate)} — estimated, not live holdings).`
                  : 'Direct holdings only. Import monthly AMC disclosures in the Mutual Funds tab to enable estimated indirect news & exposure matching.'}
              </p>
              <div className="mt-3 space-y-2.5">
                {sectorExposure.map((s) => (
                  <div key={s.sector} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--ink-primary)]">
                        {s.sector} <span className="text-[var(--ink-muted)]">({s.count})</span>
                      </span>
                      <span className="font-mono tabular-nums text-[var(--ink-secondary)]">
                        {s.weightPct.toFixed(1)}%
                        {s.avgMove !== null ? (
                          <span className="ml-2" style={{ color: toneStyle(s.avgMove).color }}>
                            {formatSignedPct(s.avgMove)}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-solid-bg)]"
                        style={{ width: `${Math.min(100, s.weightPct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="axiom-card rounded-2xl p-4">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                Holdings Activity &amp; Contribution
              </h3>
              <div className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
                {holdingsSnapshot.positions.slice(0, 10).map((p) => (
                  <button
                    key={p.symbol}
                    type="button"
                    disabled={!p.trending}
                    onClick={() => p.trending && onSelectSecurity(p.trending)}
                    className="flex w-full items-center justify-between gap-2 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--ink-primary)]">{p.name}</div>
                      <div className="font-mono text-[10px] text-[var(--ink-muted)]">
                        {p.asset === 'Fund' ? 'Mutual Fund' : p.symbol} · Wt {p.weightPct.toFixed(1)}%
                        {p.trending?.activityScore !== null && p.trending?.activityScore !== undefined
                          ? ` · Activity ${p.trending.activityScore}`
                          : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-[var(--ink-primary)]">
                        {p.quote ? formatQuotePrice(p.quote.price, p.quote.currencySymbol) : 'Unpriced'}
                      </div>
                      <div style={{ color: toneStyle(p.contribPp).color }} className="text-[10.5px] font-semibold">
                        {p.contribPp !== null ? `${formatSignedPct(p.contribPp, ' pp')} est.` : '—'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Affected News */}
          <section className="axiom-card rounded-2xl p-4">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
              News Affecting Owned Securities ({affectedNews.length})
            </h3>
            {affectedNews.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--ink-muted)]">
                No recent mapped news articles affect your current holdings in this feed window.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {affectedNews.slice(0, 10).map((art) => (
                  <a
                    key={art.id}
                    href={art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs hover:border-[var(--border-strong)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
                      <span>{art.source} · {formatMarketTimestamp(art.publishedAt)}</span>
                      <span style={{ color: sentimentStyle(art.sentiment.label).color }}>
                        {art.sentiment.label}
                      </span>
                    </div>
                    <div className="mt-1 flex items-start justify-between gap-2 font-medium text-[var(--ink-primary)]">
                      <span>{art.title}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    </div>
                  </a>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
