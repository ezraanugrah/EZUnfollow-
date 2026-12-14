import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { formatShortDate } from '../lib/dates';

export interface ChartPoint {
  at: number;
  followers: number;
  following: number;
}

const HEIGHT = 240;
const MARGIN = { top: 16, right: 20, bottom: 30, left: 48 };

/** Titik sumbu Y yang "bulat" (kelipatan 1, 2, atau 5) dan selalu bilangan bulat. */
function niceTicks(min: number, max: number, target = 4): number[] {
  let low = min;
  let high = max;
  if (low === high) {
    low = Math.max(0, low - 1);
    high += 1;
  }
  const rawStep = (high - low) / target;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = Math.max(1, factor * magnitude);
  const start = Math.floor(low / step) * step;
  const end = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= end + step / 2; value += step) ticks.push(Math.round(value));
  return ticks;
}

/**
 * Grafik garis SVG buatan sendiri di atas permukaan hitam.
 * Followers: garis utuh neon lime dengan titik bulat.
 * Following: garis putus-putus neon cyan dengan titik persegi.
 * Perbedaan seri tidak hanya mengandalkan warna.
 */
export function LineChart({ points }: { points: readonly ChartPoint[] }) {
  const { t, f, num, date, lang } = useI18n();
  const wrapper = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const node = wrapper.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const measured = entries[0]?.contentRect.width;
      if (measured) setWidth(Math.max(260, Math.round(measured)));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (points.length === 0) return null;

  const innerWidth = width - MARGIN.left - MARGIN.right;
  const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const values = points.flatMap((point) => [point.followers, point.following]);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const yMin = ticks[0] ?? 0;
  const yMax = ticks[ticks.length - 1] ?? 1;

  const x = (index: number) =>
    MARGIN.left + (points.length === 1 ? innerWidth / 2 : (index / (points.length - 1)) * innerWidth);
  const y = (value: number) => MARGIN.top + innerHeight - ((value - yMin) / (yMax - yMin || 1)) * innerHeight;
  const path = (key: 'followers' | 'following') =>
    points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`).join(' ');

  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(innerWidth / 72))));
  const slot = points.length === 1 ? innerWidth : innerWidth / (points.length - 1);
  const activePoint = active === null ? undefined : points[active];
  const tooltipLeft = active === null ? 0 : Math.min(Math.max(x(active), 92), width - 92);

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-small text-white" aria-hidden="true">
        <li className="flex items-center gap-2">
          <svg width="28" height="10" viewBox="0 0 28 10">
            <line x1="0" y1="5" x2="28" y2="5" stroke="var(--color-neon)" strokeWidth="2.5" />
            <circle cx="14" cy="5" r="4" fill="var(--color-neon)" />
          </svg>
          {t.chart.followers}
        </li>
        <li className="flex items-center gap-2">
          <svg width="28" height="10" viewBox="0 0 28 10">
            <line x1="0" y1="5" x2="28" y2="5" stroke="var(--color-cyan)" strokeWidth="2.5" strokeDasharray="6 4" />
            <rect x="10.5" y="1.5" width="7" height="7" fill="var(--color-cyan)" />
          </svg>
          {t.chart.following}
        </li>
      </ul>

      <div ref={wrapper} className="relative" onMouseLeave={() => setActive(null)}>
        <svg
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          role="group"
          aria-label={t.chart.ariaLabel}
          className="block max-w-full"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={MARGIN.left}
                x2={width - MARGIN.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--color-coal-line)"
                strokeWidth="1"
              />
              <text
                x={MARGIN.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="12"
                fill="var(--color-ash)"
                className="tabular"
              >
                {num(tick)}
              </text>
            </g>
          ))}

          {points.map((point, index) =>
            index % labelEvery === 0 || index === points.length - 1 ? (
              <text
                key={point.at}
                x={x(index)}
                y={HEIGHT - 8}
                textAnchor={points.length === 1 ? 'middle' : index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
                fontSize="12"
                fill="var(--color-ash)"
              >
                {formatShortDate(point.at, lang)}
              </text>
            ) : null,
          )}

          {activePoint && active !== null ? (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={MARGIN.top}
              y2={MARGIN.top + innerHeight}
              stroke="var(--color-ash)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ) : null}

          {points.length > 1 ? (
            <>
              <path
                d={path('following')}
                fill="none"
                stroke="var(--color-cyan)"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeLinejoin="round"
              />
              <path
                d={path('followers')}
                fill="none"
                stroke="var(--color-neon)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          ) : null}

          {points.map((point, index) => (
            <g key={point.at}>
              <rect
                x={x(index) - 4}
                y={y(point.following) - 4}
                width="8"
                height="8"
                fill="var(--color-cyan)"
                stroke="var(--color-ink)"
                strokeWidth="1.5"
              />
              <circle
                cx={x(index)}
                cy={y(point.followers)}
                r="4.5"
                fill="var(--color-neon)"
                stroke="var(--color-ink)"
                strokeWidth="1.5"
              />
            </g>
          ))}

          {points.map((point, index) => (
            <rect
              key={point.at}
              x={x(index) - slot / 2}
              y={MARGIN.top}
              width={slot}
              height={innerHeight}
              fill="transparent"
              tabIndex={0}
              role="img"
              aria-label={f(t.chart.point, {
                date: date(point.at),
                followers: num(point.followers),
                following: num(point.following),
              })}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            />
          ))}
        </svg>

        {activePoint ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 w-44 -translate-x-1/2 rounded-lg border border-coal-line bg-coal px-3 py-2 text-xs text-white shadow-pop"
            style={{ left: tooltipLeft }}
          >
            <p className="font-semibold">{date(activePoint.at)}</p>
            <p className="tabular mt-1 flex justify-between gap-3">
              <span className="text-neon">{t.chart.followers}</span>
              {num(activePoint.followers)}
            </p>
            <p className="tabular flex justify-between gap-3">
              <span className="text-cyan">{t.chart.following}</span>
              {num(activePoint.following)}
            </p>
          </div>
        ) : null}
      </div>

      {points.length === 1 ? <p className="mt-2 text-small text-ash">{t.chart.single}</p> : null}

      <details className="mt-3 text-small">
        <summary className="inline-block rounded-md px-1 text-white underline underline-offset-2">
          {t.chart.showTable}
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="tabular w-full min-w-[280px] text-left text-white">
            <thead>
              <tr className="border-b border-coal-line text-ash">
                <th scope="col" className="py-1.5 pr-3 font-medium">
                  {t.chart.colDate}
                </th>
                <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                  {t.chart.followers}
                </th>
                <th scope="col" className="py-1.5 text-right font-medium">
                  {t.chart.following}
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.at} className="border-b border-coal-line last:border-0">
                  <th scope="row" className="py-1.5 pr-3 font-normal">
                    {date(point.at)}
                  </th>
                  <td className="py-1.5 pr-3 text-right">{num(point.followers)}</td>
                  <td className="py-1.5 text-right">{num(point.following)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
