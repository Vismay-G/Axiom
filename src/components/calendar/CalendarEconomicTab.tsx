import { ExternalLink, Globe2, Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ECONOMIC_GLOSSARY, formatEventTimeInZone, matchEconomicGlossary } from '../../calendar/eventEngine';
import type { CalendarMarketScope, FinancialEvent } from '../../calendar/types';
import { EmptyStateBox, StatusPill } from './calendarUi';

export function CalendarEconomicTab({
  events,
  timezone,
  sourceStatus,
  marketScope,
  onChangeMarketScope,
  onSelectEvent,
}: {
  events: FinancialEvent[];
  timezone: string;
  sourceStatus: Array<{ source: string; ok: boolean; count: number; error?: string }>;
  marketScope?: CalendarMarketScope;
  onChangeMarketScope?: (scope: CalendarMarketScope) => void;
  onSelectEvent: (ev: FinancialEvent) => void;
}) {
  const [localCountryFilter, setLocalCountryFilter] = useState<'all' | 'india' | 'us' | 'global'>('all');
  const [showGlossary, setShowGlossary] = useState(false);

  const isControlled = marketScope !== undefined && onChangeMarketScope !== undefined;
  const isNonRegionalScope =
    isControlled &&
    marketScope !== 'all' &&
    marketScope !== 'india' &&
    marketScope !== 'us' &&
    marketScope !== 'global';

  const activeRegion: 'all' | 'india' | 'us' | 'global' = isControlled
    ? marketScope === 'india' || marketScope === 'us' || marketScope === 'global'
      ? marketScope
      : 'all'
    : localCountryFilter;

  const econEvents = useMemo(() => {
    if (isNonRegionalScope) return [];
    return events
      .filter((e) => e.category === 'economic')
      .filter((e) => activeRegion === 'all' || e.market === activeRegion)
      .sort((a, b) => (b.eventTimestamp || b.eventDate).localeCompare(a.eventTimestamp || a.eventDate));
  }, [events, activeRegion, isNonRegionalScope]);

  const setRegion = (id: 'all' | 'india' | 'us' | 'global') => {
    if (isControlled) onChangeMarketScope(id);
    else setLocalCountryFilter(id);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isControlled ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <span>
              Showing:{' '}
              <strong className="font-semibold text-[var(--ink-primary)]">
                {isNonRegionalScope
                  ? 'Select a macro region'
                  : activeRegion === 'all'
                    ? `All Regions (${econEvents.length})`
                    : activeRegion === 'india'
                      ? `India (${econEvents.length})`
                      : activeRegion === 'us'
                        ? `United States (${econEvents.length})`
                        : `Global (${econEvents.length})`}
              </strong>
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-1">
            {(
              [
                ['all', 'All Markets'],
                ['india', 'India'],
                ['us', 'United States'],
                ['global', 'Global'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRegion(id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  activeRegion === id
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowGlossary((v) => !v)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
        >
          <Info className="h-3.5 w-3.5" />
          Indicator Guide
        </button>
      </div>

      {isNonRegionalScope ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
          <span>
            Macroeconomic central-bank releases are tagged by region rather than individual holdings. Switch to a region filter to inspect releases.
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All Markets'],
                ['india', 'India'],
                ['us', 'United States'],
                ['global', 'Global'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRegion(id)}
                className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {showGlossary ? (
        <div className="axiom-card grid grid-cols-1 gap-3 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-3">
          {ECONOMIC_GLOSSARY.map((g) => (
            <div key={g.key} className="axiom-subcard rounded-xl p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink-primary)]">{g.label}</span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">{g.country}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-muted)]">{g.explanation}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-2 text-[11px] text-[var(--ink-muted)]">
        Macro announcements come strictly from verified central bank RSS feeds (Federal Reserve, RBI, ECB) and public news feeds. AXIOM never hardcodes unconfirmed future release dates or classifies macro prints as automatically positive or negative.
      </div>

      {isNonRegionalScope ? null : econEvents.length === 0 ? (
        <EmptyStateBox
          title={
            activeRegion === 'all'
              ? 'No verified macroeconomic releases loaded'
              : `No verified macroeconomic releases for ${
                  activeRegion === 'india' ? 'India' : activeRegion === 'us' ? 'United States' : 'Global'
                }`
          }
          detail="Central bank feeds may be temporarily unreachable or outside the active filter. Check Indicator Guide or refresh."
        />
      ) : (
        <div className="axiom-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-3 py-2.5">Date & Time ({timezone})</th>
                  <th className="px-3 py-2.5">Region</th>
                  <th className="px-3 py-2.5">Event</th>
                  <th className="px-3 py-2.5">Importance</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {econEvents.map((ev) => {
                  const imp = String(ev.metadata?.importance || 'medium');
                  const guide = matchEconomicGlossary(ev.title);
                  return (
                    <tr key={ev.eventId} onClick={() => onSelectEvent(ev)} className="cursor-pointer hover:bg-[var(--bg-hover)]">
                      <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-[var(--ink-secondary)]">
                        <div>{ev.eventTimestamp ? formatEventTimeInZone(ev.eventTimestamp, timezone) : ev.eventDate}</div>
                        <div className="text-[10px] text-[var(--ink-muted)]">Origin: {ev.timezone}</div>
                      </td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-primary)]">
                          <Globe2 className="h-3 w-3 text-[var(--ink-muted)]" />
                          {ev.market === 'india' ? 'India' : ev.market === 'us' ? 'United States' : 'Global'}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="max-w-[340px] font-medium text-[var(--ink-primary)]">{ev.title}</div>
                        {guide ? <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">{guide.label}</div> : null}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          imp === 'high'
                            ? 'bg-[var(--neg-bg)] text-[var(--neg-ink)]'
                            : 'bg-[var(--bg-surface-2)] text-[var(--ink-secondary)]'
                        }`}>
                          {imp}
                        </span>
                      </td>
                      <td className="px-3 py-2"><StatusPill status={ev.status} /></td>
                      <td className="px-3 py-2">
                        {ev.sourceUrl ? (
                          <a
                            href={ev.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                          >
                            {ev.source.replace(' Press Releases', '')}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-[var(--ink-muted)]">{ev.source}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sourceStatus.length > 0 ? (
        <div className="flex flex-wrap gap-2 text-[10px] text-[var(--ink-muted)]">
          {sourceStatus.map((s) => (
            <span key={s.source} className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1 font-mono">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.ok ? 'var(--pos-color)' : 'var(--neg-color)' }} />
              {s.source}: {s.ok ? `${s.count} items` : 'unavailable'}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
