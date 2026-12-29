import { ChevronDown, ExternalLink, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { humanizeFieldKey } from '../../workspace/financialFormat';
import type { TrustTransparencyInfo } from '../types/snapshot';

interface SnapshotDataSourcesProps {
  trust: TrustTransparencyInfo;
}

export function SnapshotDataSources({ trust }: SnapshotDataSourcesProps) {
  const [open, setOpen] = useState(false);

  return (
    <section className="border-t border-[var(--border-divider)] pt-6">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 py-1 text-left"
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              How this analysis was prepared
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Status: <span className="font-medium text-[var(--ink-secondary)]">{trust.freshnessLabel}</span> · {trust.freshnessDetail}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="mt-4 space-y-4 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--ink-secondary)]">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <div className="font-medium text-[var(--ink-primary)]">Providers &amp; Methodology</div>
              <dl className="mt-2 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Market quotes</dt>
                  <dd className="text-right font-medium text-[var(--ink-primary)]">
                    {trust.marketDataProvider}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Statements / Metadata</dt>
                  <dd className="text-right font-medium text-[var(--ink-primary)]">
                    {trust.financialStatementProvider}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Methodology</dt>
                  <dd className="text-right font-medium text-[var(--ink-primary)]">
                    {trust.methodology}
                  </dd>
                </div>
              </dl>
            </div>

            <div>
              <div className="font-medium text-[var(--ink-primary)]">Timestamps</div>
              <dl className="mt-2 space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Reporting period</dt>
                  <dd className="text-right text-[var(--ink-primary)]">
                    {trust.reportingPeriod}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Market observation</dt>
                  <dd className="text-right text-[var(--ink-primary)]">
                    {trust.marketObservationTime}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">API retrieval</dt>
                  <dd className="text-right text-[var(--ink-primary)]">
                    {trust.apiRetrievalTime}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Model calculation</dt>
                  <dd className="text-right text-[var(--ink-primary)]">
                    {trust.modelCalculationTime}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-3">
            <div>
              <div className="font-medium text-[var(--ink-primary)]">Reported Fields</div>
              <p className="mt-1 leading-relaxed text-[var(--ink-muted)]">
                {trust.reportedFields.length > 0
                  ? trust.reportedFields.join(', ')
                  : 'None verified'}
              </p>
            </div>
            <div>
              <div className="font-medium text-[var(--ink-primary)]">Estimated Fields</div>
              <p className="mt-1 leading-relaxed text-[var(--ink-muted)]">
                {trust.estimatedFields.length > 0
                  ? trust.estimatedFields.map(humanizeFieldKey).join(', ')
                  : 'None'}
              </p>
            </div>
            <div>
              <div className="font-medium text-[var(--ink-primary)]">Unavailable Fields</div>
              <p className="mt-1 leading-relaxed text-[var(--ink-muted)]">
                {trust.unavailableFields.length > 0
                  ? trust.unavailableFields.map(humanizeFieldKey).join(', ')
                  : 'None'}
              </p>
            </div>
          </div>

          {trust.sourceLinks.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {trust.sourceLinks.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                >
                  <span>{src.label}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ))}
            </div>
          ) : null}

          <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
            AXIOM Snapshot provides deterministic educational research from public filings and delayed/live feeds. Model figures reflect mathematical calculations and explicitly chosen assumptions rather than investment advice.
          </p>
        </div>
      ) : null}
    </section>
  );
}
