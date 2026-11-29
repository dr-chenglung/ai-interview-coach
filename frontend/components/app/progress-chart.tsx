'use client';

import { useMemo, useState } from 'react';
import { type PracticeSummary, formatDateTime } from '@/lib/practice-store';
import { SCENARIOS, type ScenarioKey } from '@/lib/scenarios';
import { cn } from '@/lib/shadcn/utils';

/**
 * Total score over the person's practice sessions, one scenario at a time.
 * A single series, so the title names it and there is no legend. The record
 * list below the chart is the table view of the same numbers.
 */

const W = 560;
const H = 180;
const PAD = { top: 14, right: 16, bottom: 26, left: 34 };
const GRID = [0, 50, 100];

export function ProgressChart({ records }: { records: PracticeSummary[] }) {
  const scored = records.filter((r) => r.total !== undefined);
  const available = SCENARIOS.filter((s) => scored.some((r) => r.scenario === s.key));
  const [chosen, setChosen] = useState<ScenarioKey | null>(null);
  const scenario = chosen && available.some((s) => s.key === chosen) ? chosen : available[0]?.key;
  const [hover, setHover] = useState<number | null>(null);

  const points = useMemo(
    () =>
      scored
        .filter((r) => r.scenario === scenario)
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(-20),
    [scored, scenario]
  );

  if (available.length === 0 || points.length === 0) return null;

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / 100) * innerH;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.total!)}`).join(' ');

  const latest = points.at(-1)!.total!;
  const first = points[0].total!;
  const change = latest - first;
  const best = Math.max(...points.map((p) => p.total!));
  const hovered = hover !== null ? points[hover] : null;

  return (
    <section className="border-input/60 flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-foreground text-sm font-semibold">練習歷程・總分</h2>
        {available.length > 1 && (
          <div className="flex gap-1" role="tablist" aria-label="選擇情境">
            {available.map((s) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={s.key === scenario}
                onClick={() => {
                  setChosen(s.key);
                  setHover(null);
                }}
                className={cn(
                  'border-input rounded-full border px-3 py-0.5 text-xs',
                  s.key === scenario ? 'bg-foreground text-background' : 'text-foreground'
                )}
              >
                {s.title}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-6 text-xs">
        <span className="text-muted-foreground">
          最近一次
          <b className="text-foreground block text-2xl tabular-nums">{latest}</b>
        </span>
        <span className="text-muted-foreground">
          最高
          <b className="text-foreground block text-2xl tabular-nums">{best}</b>
        </span>
        {points.length > 1 && (
          <span className="text-muted-foreground">
            和第一次相比
            <b className="text-foreground block text-2xl tabular-nums">
              {change > 0 ? `+${change}` : change}
            </b>
          </span>
        )}
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="img"
          aria-label={`共 ${points.length} 次練習的總分，最近一次 ${latest} 分`}
        >
          {GRID.map((g) => (
            <g key={g}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(g)}
                y2={y(g)}
                className="stroke-muted-foreground/20"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(g) + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[14px]"
              >
                {g}
              </text>
            </g>
          ))}
          {points.length > 1 && (
            <path d={path} fill="none" className="stroke-primary" strokeWidth={2} />
          )}
          {hovered && hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              className="stroke-muted-foreground/40"
              strokeWidth={1}
            />
          )}
          {points.map((p, i) => (
            <g key={p.id}>
              <circle
                cx={x(i)}
                cy={y(p.total!)}
                r={5}
                className="fill-primary stroke-background"
                strokeWidth={2}
              />
              {/* Bigger invisible target for hover and touch. */}
              <circle
                cx={x(i)}
                cy={y(p.total!)}
                r={14}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(i)}
              >
                <title>{`${formatDateTime(p.createdAt)}：${p.total} 分`}</title>
              </circle>
            </g>
          ))}
          <text
            x={PAD.left}
            y={H - 6}
            className="fill-muted-foreground text-[14px]"
          >{`第 1 次`}</text>
          {points.length > 1 && (
            <text
              x={W - PAD.right}
              y={H - 6}
              textAnchor="end"
              className="fill-muted-foreground text-[14px]"
            >{`第 ${points.length} 次`}</text>
          )}
        </svg>
        {hovered && hover !== null && (
          <div
            className="bg-popover text-popover-foreground border-input pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-md border px-2 py-1 text-xs shadow-sm"
            style={{
              left: `${(x(hover) / W) * 100}%`,
              top: `${(y(hovered.total!) / H) * 100}%`,
            }}
          >
            <b className="tabular-nums">{hovered.total} 分</b>
            <span className="text-muted-foreground ml-1">{formatDateTime(hovered.createdAt)}</span>
          </div>
        )}
      </div>
    </section>
  );
}
