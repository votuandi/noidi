"use client";

import { useState } from "react";
import { listeningErrorGroupLabels, progressCopy } from "../../../content/progress";
import { LISTENING_ERROR_GROUPS, type ListeningErrorGroup } from "../../tests/results";
import type { WeeklyMetricPoint } from "../metrics";

const SVG_W = 360;
const SVG_H = 150;
const PAD_LEFT = 24;
const PAD_RIGHT = 12;
const PAD_TOP = 18;
const PAD_BOTTOM = 26;
const PLOT_W = SVG_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = SVG_H - PAD_TOP - PAD_BOTTOM;

function latestNonNull<T>(items: readonly T[], pick: (item: T) => number | null): {
  value: number;
  item: T;
} | null {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const val = pick(items[i]);
    if (val !== null) return { value: val, item: items[i] };
  }
  return null;
}

function BarWeeklyChart({
  title,
  weeks,
  values,
  maxValue,
  unit,
  barColor,
}: {
  title: string;
  weeks: readonly WeeklyMetricPoint[];
  values: readonly (number | null)[];
  maxValue: number;
  unit: string;
  barColor: string;
}) {
  const safeMax = Math.max(maxValue, 1);
  const stepX = weeks.length > 0 ? PLOT_W / weeks.length : PLOT_W;
  const barWidth = Math.max(12, Math.min(26, stepX * 0.56));
  const latest = latestNonNull(
    weeks.map((w, idx) => ({ week: w, val: values[idx] })),
    (entry) => entry.val,
  );

  const ariaSummary = latest
    ? `${title}: mới nhất ${latest.value} ${unit} (${progressCopy.charts.latestWeekLabel(latest.item.week.label)})`
    : `${title}: ${progressCopy.charts.noDataShort}`;

  return (
    <article className="rounded-3xl border border-ink/10 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
        <div className="text-right">
          {latest ? (
            <>
              <p className="font-display text-xl font-extrabold tabular-nums text-ink">
                {latest.value}
                <span className="ml-0.5 text-sm font-semibold text-ink-soft">{unit}</span>
              </p>
              <p className="text-xs text-ink-soft">
                {progressCopy.charts.latestWeekLabel(latest.item.week.label)}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-soft">{progressCopy.charts.noDataShort}</p>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label={ariaSummary}
        className="mt-4 h-40 w-full overflow-visible"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = PAD_TOP + PLOT_H * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={PAD_LEFT}
              y1={y}
              x2={SVG_W - PAD_RIGHT}
              y2={y}
              stroke="var(--color-ink)"
              strokeOpacity="0.08"
              strokeDasharray={ratio === 0 ? undefined : "3 3"}
            />
          );
        })}

        {weeks.map((week, idx) => {
          const raw = values[idx];
          const val = raw ?? 0;
          const barH = raw !== null && val > 0 ? Math.max(4, (val / safeMax) * PLOT_H) : 0;
          const cx = PAD_LEFT + stepX * idx + stepX / 2;
          const x = cx - barWidth / 2;
          const y = PAD_TOP + PLOT_H - barH;
          const showLabel = raw !== null && val > 0 && (idx === weeks.length - 1 || val === safeMax);

          return (
            <g key={week.weekStart}>
              {barH > 0 ? (
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={6}
                  fill={barColor}
                  fillOpacity={idx === weeks.length - 1 ? 1 : 0.72}
                />
              ) : (
                <rect
                  x={x}
                  y={PAD_TOP + PLOT_H - 2}
                  width={barWidth}
                  height={2}
                  rx={1}
                  fill="var(--color-ink)"
                  fillOpacity={0.12}
                />
              )}
              {showLabel ? (
                <text
                  x={cx}
                  y={Math.max(12, y - 5)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--color-ink)"
                >
                  {val}
                </text>
              ) : null}
              <text
                x={cx}
                y={SVG_H - 8}
                textAnchor="middle"
                fontSize="10"
                fill="var(--color-ink-soft)"
              >
                {week.label}
              </text>
            </g>
          );
        })}
      </svg>
    </article>
  );
}

function LineWeeklyChart({
  title,
  weeks,
  values,
  unit,
  strokeColor,
}: {
  title: string;
  weeks: readonly WeeklyMetricPoint[];
  values: readonly (number | null)[];
  unit: string;
  strokeColor: string;
}) {
  const stepX = weeks.length > 1 ? PLOT_W / (weeks.length - 1) : PLOT_W;
  const points = weeks.map((week, idx) => {
    const val = values[idx];
    const x = weeks.length > 1 ? PAD_LEFT + stepX * idx : PAD_LEFT + PLOT_W / 2;
    const y = val !== null ? PAD_TOP + PLOT_H * (1 - Math.max(0, Math.min(100, val)) / 100) : null;
    return { week, val, x, y };
  });

  // Xây các đoạn đường liên tục (không nối qua tuần null)
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let currentSeg: Array<{ x: number; y: number }> = [];
  for (const pt of points) {
    if (pt.y !== null) {
      currentSeg.push({ x: pt.x, y: pt.y });
    } else if (currentSeg.length > 0) {
      segments.push(currentSeg);
      currentSeg = [];
    }
  }
  if (currentSeg.length > 0) segments.push(currentSeg);

  const latest = latestNonNull(
    weeks.map((w, idx) => ({ week: w, val: values[idx] })),
    (entry) => entry.val,
  );

  const ariaSummary = latest
    ? `${title}: mới nhất ${latest.value}${unit} (${progressCopy.charts.latestWeekLabel(latest.item.week.label)})`
    : `${title}: ${progressCopy.charts.noDataShort}`;

  return (
    <article className="rounded-3xl border border-ink/10 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
        <div className="text-right">
          {latest ? (
            <>
              <p className="font-display text-xl font-extrabold tabular-nums text-ink">
                {latest.value}
                <span className="ml-0.5 text-sm font-semibold text-ink-soft">{unit}</span>
              </p>
              <p className="text-xs text-ink-soft">
                {progressCopy.charts.latestWeekLabel(latest.item.week.label)}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-soft">{progressCopy.charts.noDataShort}</p>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label={ariaSummary}
        className="mt-4 h-40 w-full overflow-visible"
      >
        {[0, 50, 100].map((tick) => {
          const y = PAD_TOP + PLOT_H * (1 - tick / 100);
          return (
            <g key={tick}>
              <line
                x1={PAD_LEFT}
                y1={y}
                x2={SVG_W - PAD_RIGHT}
                y2={y}
                stroke="var(--color-ink)"
                strokeOpacity="0.08"
                strokeDasharray={tick === 0 ? undefined : "3 3"}
              />
              <text
                x={PAD_LEFT - 4}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fill="var(--color-ink-soft)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {segments.map((seg, segIdx) => {
          if (seg.length < 2) return null;
          const linePath = seg
            .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(" ");
          const baseY = PAD_TOP + PLOT_H;
          const areaPath = `${linePath} L ${seg[seg.length - 1].x.toFixed(1)} ${baseY} L ${seg[0].x.toFixed(1)} ${baseY} Z`;

          return (
            <g key={segIdx}>
              <path d={areaPath} fill={strokeColor} fillOpacity="0.1" />
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {points.map((pt) => (
          <g key={pt.week.weekStart}>
            {pt.y !== null && pt.val !== null ? (
              <>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={4}
                  fill="white"
                  stroke={strokeColor}
                  strokeWidth="2.5"
                />
                <text
                  x={pt.x}
                  y={Math.max(12, pt.y - 8)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--color-ink)"
                >
                  {pt.val}
                </text>
              </>
            ) : null}
            <text
              x={pt.x}
              y={SVG_H - 8}
              textAnchor="middle"
              fontSize="10"
              fill="var(--color-ink-soft)"
            >
              {pt.week.label}
            </text>
          </g>
        ))}
      </svg>
    </article>
  );
}

export function WeeklyCharts({ weeks }: { weeks: readonly WeeklyMetricPoint[] }) {
  const defaultGroup =
    LISTENING_ERROR_GROUPS.find((group) =>
      weeks.some((w) => w.errorGroupRates[group] !== null),
    ) ?? "final-sound";
  const [selectedGroup, setSelectedGroup] = useState<ListeningErrorGroup>(defaultGroup);

  const minutesValues = weeks.map((w) => w.minutes);
  const maxMinutes = Math.max(30, ...minutesValues);
  const listeningValues = weeks.map((w) => w.listeningAvg);
  const pronunciationValues = weeks.map((w) => w.pronunciationAvg);
  const selectedGroupValues = weeks.map((w) => w.errorGroupRates[selectedGroup]);

  return (
    <section aria-labelledby="weekly-charts-heading" className="space-y-4">
      <div>
        <h2 id="weekly-charts-heading" className="font-display text-2xl font-bold text-ink">
          {progressCopy.charts.sectionTitle}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">{progressCopy.charts.sectionSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarWeeklyChart
          title={progressCopy.charts.minutesTitle}
          weeks={weeks}
          values={minutesValues}
          maxValue={maxMinutes}
          unit={progressCopy.charts.minutesUnit}
          barColor="var(--color-azure)"
        />

        <LineWeeklyChart
          title={progressCopy.charts.listeningTitle}
          weeks={weeks}
          values={listeningValues}
          unit={progressCopy.charts.scoreUnit}
          strokeColor="var(--color-azure)"
        />

        <LineWeeklyChart
          title={progressCopy.charts.pronunciationTitle}
          weeks={weeks}
          values={pronunciationValues}
          unit={progressCopy.charts.scoreUnit}
          strokeColor="var(--color-tangerine)"
        />

        <article className="rounded-3xl border border-ink/10 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-ink">
              {progressCopy.charts.errorGroupsTitle}
            </h3>
            <span className="text-sm font-semibold text-azure">
              {listeningErrorGroupLabels[selectedGroup]}
            </span>
          </div>

          <div
            role="group"
            aria-label={progressCopy.charts.errorGroupSelectorLabel}
            className="mt-3 flex flex-wrap gap-2"
          >
            {LISTENING_ERROR_GROUPS.map((group) => {
              const active = group === selectedGroup;
              const latest = latestNonNull(weeks, (w) => w.errorGroupRates[group]);
              return (
                <button
                  key={group}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedGroup(group)}
                  className={
                    active
                      ? "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-azure px-3.5 text-sm font-semibold text-white shadow-sm transition-colors"
                      : "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-mist px-3.5 text-sm font-medium text-ink-soft transition-colors hover:text-ink"
                  }
                >
                  <span>{listeningErrorGroupLabels[group]}</span>
                  {latest ? (
                    <span className="tabular-nums opacity-85">{latest.value}%</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-2">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-label={`${progressCopy.charts.errorGroupsTitle} (${listeningErrorGroupLabels[selectedGroup]}): ${
                latestNonNull(weeks, (w) => w.errorGroupRates[selectedGroup])
                  ? `${latestNonNull(weeks, (w) => w.errorGroupRates[selectedGroup])?.value}%`
                  : progressCopy.charts.noDataShort
              }`}
              className="mt-2 h-36 w-full overflow-visible"
            >
              {[0, 50, 100].map((tick) => {
                const y = PAD_TOP + PLOT_H * (1 - tick / 100);
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_LEFT}
                      y1={y}
                      x2={SVG_W - PAD_RIGHT}
                      y2={y}
                      stroke="var(--color-ink)"
                      strokeOpacity="0.08"
                      strokeDasharray={tick === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={PAD_LEFT - 4}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="9"
                      fill="var(--color-ink-soft)"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {weeks.map((week, idx) => {
                const rate = selectedGroupValues[idx];
                const stepX = weeks.length > 0 ? PLOT_W / weeks.length : PLOT_W;
                const barWidth = Math.max(12, Math.min(24, stepX * 0.54));
                const cx = PAD_LEFT + stepX * idx + stepX / 2;
                const x = cx - barWidth / 2;
                const barH = rate !== null && rate > 0 ? Math.max(4, (rate / 100) * PLOT_H) : 0;
                const y = PAD_TOP + PLOT_H - barH;

                return (
                  <g key={week.weekStart}>
                    {rate !== null ? (
                      <>
                        <rect
                          x={x}
                          y={y}
                          width={barWidth}
                          height={Math.max(2, barH)}
                          rx={6}
                          fill="var(--color-azure)"
                          fillOpacity={idx === weeks.length - 1 ? 1 : 0.72}
                        />
                        <text
                          x={cx}
                          y={Math.max(12, y - 5)}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="var(--color-ink)"
                        >
                          {rate}%
                        </text>
                      </>
                    ) : (
                      <rect
                        x={x}
                        y={PAD_TOP + PLOT_H - 2}
                        width={barWidth}
                        height={2}
                        rx={1}
                        fill="var(--color-ink)"
                        fillOpacity={0.12}
                      />
                    )}
                    <text
                      x={cx}
                      y={SVG_H - 8}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--color-ink-soft)"
                    >
                      {week.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </article>
      </div>
    </section>
  );
}
