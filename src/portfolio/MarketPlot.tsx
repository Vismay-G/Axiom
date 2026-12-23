import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { day, iso, shift } from './analytics';
import { when } from './presentation';
type Line = { name: string; values: number[]; kind?: 'benchmark' | 'capital' };
const valid = Number.isFinite;
export function MarketPlot({
  dates,
  lines,
  format,
  baseline,
  zero = false,
  draw = false,
  detail,
  metrics,
  eligible,
  presets = true,
}: {
  dates: string[];
  lines: Line[];
  format: (v: number) => string;
  baseline?: number[];
  zero?: boolean;
  draw?: boolean;
  detail?: (i: number) => ReactNode;
  metrics?: (start: number, end: number) => ReactNode;
  eligible?: (date: string) => boolean;
  presets?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    id = useId();
  const [width, resize] = useState(800),
    [cursor, inspect] = useState<number>(),
    [off, toggle] = useState<number[]>([]),
    [period, choose] = useState('MAX'),
    [range, set] = useState<[number, number]>(),
    [full, expand] = useState(false);
  const drag = useRef<{ x: number; start: number } | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([v]) => resize(v.contentRect.width));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!full) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [full]);
  const last = dates.length - 1,
    end = dates[last];
  if (!end || last < 1) return <p>At least two dates are needed for a chart.</p>;
  const from =
    period === 'MAX'
      ? dates[0]
      : period === 'YTD'
        ? end.slice(0, 4) + '-01-01'
        : period === '1W'
          ? iso(Date.parse(end) - 7 * day)
          : shift(end, parseInt(period) * (period.endsWith('Y') ? 12 : 1));
  let [start, stop] =
    range && range[1] <= last
      ? range
      : [
          Math.min(
            last - 1,
            dates.findIndex((d) => d >= from),
          ),
          last,
        ];
  if (eligible) {
    while (start < stop && !eligible(dates[start])) start++;
    while (stop > start && !eligible(dates[stop])) stop--;
    if (start >= stop)
      return (
        <div ref={ref}>
          Two common closes are needed.{' '}
          <button
            onClick={() => {
              set(undefined);
              choose('MAX');
              inspect(undefined);
            }}
          >
            Reset zoom
          </button>
        </div>
      );
  }
  const span = stop - start;
  const shown = lines
    .map((line, j) => ({ ...line, j, values: line.values.slice(start, stop + 1) }))
    .filter((l) => l.values.some(valid));
  const enabled = shown.filter((l) => !off.includes(l.j));
  const visible = enabled.length ? enabled : shown;
  const vals = visible.flatMap((l) => l.values).filter(valid);
  if (zero || draw) vals.push(0);
  const min = Math.min(...vals),
    max = Math.max(...vals);
  if (!valid(min))
    return (
      <p>
        No observations in this range. <button onClick={() => reset()}>Reset zoom</button>
      </p>
    );
  const gap = (max - min || Math.abs(max) || 1) * 0.055,
    lo = !zero && !draw && min >= 0 ? Math.max(0, min - gap) : min - gap,
    hi = draw ? 0 : max + gap;
  const w = Math.max(width, 240),
    h = full ? Math.max(280, innerHeight - 320) : width < 500 ? 230 : 285;
  const left = Math.min(
      w * 0.38,
      Math.max(54, Math.max(format(lo).length, format(hi).length) * 7.2 + 10),
    ),
    right = w - 8;
  const x = (j: number) => left + ((right - left) * j) / span,
    y = (v: number) => 12 + ((h - 40) * (hi - v)) / (hi - lo);
  const active = cursor != null && cursor >= start && cursor <= stop ? cursor : undefined;
  const sign = (i: number) => lines[0].values[i] - (baseline?.[i] ?? 0);
  const color = (n: number) =>
    draw || n < 0 ? 'var(--negative)' : n > 0 ? 'var(--positive)' : 'var(--capital)';
  const hue = (l: Line) => (l.kind ? 'var(--' + l.kind + ')' : color(sign(active ?? stop)));
  function zoom(n: number, at = start + span / 2) {
    const size = Math.min(last, Math.max(1, Math.round(n)));
    const a = Math.min(last - size, Math.max(0, Math.round(at - size / 2)));
    set([a, a + size]);
    inspect(undefined);
  }
  const reset = (p = 'MAX') => {
    choose(p);
    set(undefined);
    inspect(undefined);
  };
  const pointer = (client: number) =>
    Math.min(
      stop,
      Math.max(
        start,
        start +
          Math.round(
            ((client -
              ref.current!.querySelector('svg.plotArea')!.getBoundingClientRect().left -
              left) /
              (right - left)) *
              span,
          ),
      ),
    );
  const ticks = w < 420 ? 2 : w < 720 ? 4 : 6;
  return (
    <div className={'marketPlot' + (full ? ' expandedPlot' : '')} ref={ref}>
      <div className="plotTools">
        {presets && (
          <div>
            {['1W', '1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'MAX'].map((p) => (
              <button key={p} aria-pressed={!range && period === p} onClick={() => reset(p)}>
                {p}
              </button>
            ))}
          </div>
        )}
        <div>
          {[<ZoomIn />, <ZoomOut />, <RotateCcw />, full ? <Minimize2 /> : <Maximize2 />].map(
            (icon, i) => (
              <button
                key={i}
                title={['Zoom in', 'Zoom out', 'Reset zoom', 'Toggle fullscreen'][i]}
                onClick={() =>
                  [() => zoom(span / 2), () => zoom(span * 2), () => reset(), () => expand(!full)][
                    i
                  ]()
                }
              >
                {icon}
              </button>
            ),
          )}
        </div>
      </div>
      <small>
        {when(dates[start])} – {when(dates[stop])}
      </small>
      {metrics?.(start, stop)}
      <div className="plotLegend">
        {shown.map((l) => (
          <button
            key={l.j}
            aria-pressed={visible.includes(l)}
            disabled={visible.includes(l) && visible.length === 1}
            onClick={() =>
              toggle(visible.includes(l) ? [...off, l.j] : off.filter((k) => k !== l.j))
            }
          >
            <i
              style={{
                borderColor: hue(l),
                borderStyle: l.kind === 'capital' ? 'dashed' : 'solid',
              }}
            />
            {l.name}
          </button>
        ))}
      </div>
      <div className="plotCanvas">
        <svg
          className="plotArea"
          width="100%"
          height={h}
          viewBox={'0 0 ' + w + ' ' + h}
          tabIndex={0}
          aria-label="Inspect with arrow keys or touch. Drag to pan when zoomed."
          onKeyDown={(e) => {
            if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
              e.preventDefault();
              inspect(
                Math.min(
                  stop,
                  Math.max(start, (active ?? stop) + (e.key === 'ArrowLeft' ? -1 : 1)),
                ),
              );
            }
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, start };
            inspect(pointer(e.clientX));
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d && span < last && Math.abs(d.x - e.clientX) > 5) {
              zoom(span, d.start + span / 2 + ((d.x - e.clientX) * span) / (right - left));
            } else inspect(pointer(e.clientX));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') inspect(undefined);
          }}
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor={color(sign(stop))} stopOpacity=".14" />
              <stop offset="1" stopColor={color(sign(stop))} stopOpacity=".01" />
            </linearGradient>
          </defs>
          {Array.from({ length: 5 }, (_, j) => {
            const n = hi - (j * (hi - lo)) / 4;
            return (
              <g key={j}>
                <line
                  x1={left}
                  x2={right}
                  y1={y(n)}
                  y2={y(n)}
                  stroke="currentColor"
                  opacity=".12"
                />
                <text x={left - 7} y={y(n) + 4} textAnchor="end">
                  {format(n)}
                </text>
              </g>
            );
          })}
          {(zero || draw) && (
            <line x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="currentColor" opacity=".44" />
          )}
          {Array.from({ length: Math.min(ticks, span + 1) }, (_, j) => {
            const total = Math.min(ticks, span + 1),
              k = Math.round((j * span) / (total - 1));
            return (
              <text
                key={j}
                x={x(k)}
                y={h - 5}
                textAnchor={j === 0 ? 'start' : j === total - 1 ? 'end' : 'middle'}
              >
                {when(dates[start + k]).slice(span > 365 ? 3 : 0, span > 365 ? undefined : 6)}
              </text>
            );
          })}
          {[...visible].reverse().map((l) => {
            const paths: Record<string, string> = {};
            let area = '',
              run = '',
              first = 0;
            const base = draw || zero ? y(0) : y(lo);
            l.values.forEach((v, i) => {
              if (!valid(v)) return;
              const point = x(i) + ',' + y(v),
                prev = l.values[i - 1];
              if (!valid(prev)) {
                first = i;
                run = 'M' + point;
              } else {
                run += 'L' + point;
                const add = (c: string, p: string, q: string) =>
                  (paths[c] = (paths[c] || '') + 'M' + p + 'L' + q);
                const prior = x(i - 1) + ',' + y(prev),
                  s = sign(start + i - 1),
                  t = sign(start + i);
                if (!l.kind && s * t < 0) {
                  const f = s / (s - t),
                    mid = x(i - 1 + f) + ',' + y(prev + f * (v - prev));
                  add(color(s), prior, mid);
                  add(color(t), mid, point);
                } else add(l.kind ? hue(l) : color(t || s), prior, point);
              }
              if (!valid(l.values[i + 1]))
                area += run + 'L' + x(i) + ',' + base + 'L' + x(first) + ',' + base + 'Z';
            });
            return (
              <g key={l.j}>
                {!l.kind && <path d={area} fill={'url(#' + id + ')'} />}
                {Object.entries(paths).map(([c, d]) => (
                  <path
                    key={c}
                    d={
                      l.kind === 'capital'
                        ? l.values
                            .map((v, i) =>
                              valid(v)
                                ? (valid(l.values[i - 1]) ? 'L' : 'M') + x(i) + ',' + y(v)
                                : '',
                            )
                            .join('')
                        : d
                    }
                    stroke={c}
                    strokeWidth={l.kind ? 1.5 : 1.8}
                    strokeDasharray={l.kind === 'capital' ? '5 4' : undefined}
                    strokeLinecap="round"
                    fill="none"
                  />
                ))}
              </g>
            );
          })}
          {active != null && (
            <g>
              <line
                x1={x(active - start)}
                x2={x(active - start)}
                y1="9"
                y2={h - 28}
                stroke="currentColor"
                opacity=".5"
                strokeDasharray="3 3"
              />
              {visible.map(
                (l) =>
                  valid(l.values[active - start]) && (
                    <circle
                      key={l.j}
                      cx={x(active - start)}
                      cy={y(l.values[active - start])}
                      r="4"
                      fill={hue(l)}
                      stroke="var(--bg-panel)"
                      strokeWidth="2"
                    />
                  ),
              )}
            </g>
          )}
        </svg>
        {active != null && (
          <div
            className="marketTip"
            style={{
              left:
                w < 520
                  ? 0
                  : Math.min(
                      w - 302,
                      Math.max(0, x(active - start) + (active > start + span / 2 ? -310 : 16)),
                    ),
            }}
          >
            <b>{when(dates[active])}</b>
            {visible.map((l) => (
              <div key={l.j}>
                <span>
                  <i style={{ background: hue(l) }} />
                  {l.name}
                </span>
                <strong>
                  {valid(l.values[active - start]) ? format(l.values[active - start]) : '—'}
                </strong>
              </div>
            ))}
            {detail?.(active)}
          </div>
        )}
      </div>
    </div>
  );
}
