import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Area } from "@/components/charts/area"
import { AreaChart } from "@/components/charts/area-chart"
import { Bar } from "@/components/charts/bar"
import { BarChart } from "@/components/charts/bar-chart"
import { BarXAxis } from "@/components/charts/bar-x-axis"
import { Grid } from "@/components/charts/grid"
import { HeatmapChart } from "@/components/charts/heatmap/heatmap-chart"
import { HeatmapCells } from "@/components/charts/heatmap/heatmap-cells"
import type { HeatmapColumn } from "@/components/charts/heatmap/heatmap-context"
import { HeatmapLegend } from "@/components/charts/heatmap/heatmap-legend"
import { HeatmapTooltip } from "@/components/charts/heatmap/heatmap-tooltip"
import { HeatmapXAxis } from "@/components/charts/heatmap/heatmap-x-axis"
import { HeatmapYAxis } from "@/components/charts/heatmap/heatmap-y-axis"
import { PieCenter } from "@/components/charts/pie-center"
import { PieChart } from "@/components/charts/pie-chart"
import { PieSlice } from "@/components/charts/pie-slice"
import { ChartTooltip } from "@/components/charts/tooltip/chart-tooltip"
import { XAxis } from "@/components/charts/x-axis"
import { formatCompact, formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { DailyPoint, LanguageSlice, RepoReport } from "@/lib/types"

import { SectionBoundary } from "./SectionBoundary"

const monthShort = new Intl.DateTimeFormat("en-US", { month: "short" })

const LANGUAGE_FALLBACK_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-1)",
]

function ChartCard({
  title,
  className,
  children,
}: {
  title: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <h3 className="text-sm font-medium">{title}</h3>
      <div>{children}</div>
    </div>
  )
}

function ChartEmpty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
      {children}
    </div>
  )
}

function ActivityChart({ monthly }: { monthly: RepoReport["monthly"] }) {
  const data = useMemo(
    () =>
      monthly.map((point) => ({
        date: new Date(point.month),
        commits: point.commits,
        prMerged: point.prMerged,
        issuesClosed: point.issuesClosed,
      })),
    [monthly]
  )

  return (
    <ChartCard
      className="lg:col-span-2"
      title="Activity"
    >
      {data.length === 0 ? (
        <ChartEmpty>No monthly activity data</ChartEmpty>
      ) : (
        <AreaChart
          aspectRatio="2.8 / 1"
          data={data}
          margin={{ top: 16, right: 12, bottom: 28, left: 4 }}
        >
          <Grid horizontal numTicksRows={4} />
          <Area
            dataKey="commits"
            fill="var(--chart-1)"
            stroke="var(--chart-1)"
          />
          <Area
            dataKey="prMerged"
            fill="var(--chart-2)"
            stroke="var(--chart-2)"
          />
          <Area
            dataKey="issuesClosed"
            fill="var(--chart-3)"
            stroke="var(--chart-3)"
          />
          <XAxis numTicks={6} />
          <ChartTooltip
            rows={(point) => [
              {
                color: "var(--chart-1)",
                label: "Commits",
                value: Number(point.commits ?? 0),
              },
              {
                color: "var(--chart-2)",
                label: "PRs merged",
                value: Number(point.prMerged ?? 0),
              },
              {
                color: "var(--chart-3)",
                label: "Issues closed",
                value: Number(point.issuesClosed ?? 0),
              },
            ]}
          />
        </AreaChart>
      )}
    </ChartCard>
  )
}

function PullRequestChart({ monthly }: { monthly: RepoReport["monthly"] }) {
  const data = useMemo(
    () =>
      monthly.map((point) => {
        const date = new Date(point.month)
        return {
          // Unique per month ("Jan 25") — bare month names repeat across
          // years and collapse onto the same band-scale category.
          monthLabel: `${monthShort.format(date)} ${String(date.getFullYear()).slice(2)}`,
          prOpened: point.prOpened,
          prMerged: point.prMerged,
          issuesOpened: point.issuesOpened,
          issuesClosed: point.issuesClosed,
        }
      }),
    [monthly]
  )

  return (
    <ChartCard
      className="lg:col-span-2"
      title="Issues & pull requests"
    >
      {data.length === 0 ? (
        <ChartEmpty>No issue or pull request data</ChartEmpty>
      ) : (
        <BarChart
          aspectRatio="1.7 / 1"
          data={data}
          margin={{ top: 16, right: 8, bottom: 28, left: 4 }}
          xDataKey="monthLabel"
        >
          <Grid horizontal numTicksRows={4} />
          <Bar
            dataKey="prOpened"
            fill="var(--chart-1)"
            groupGap={2}
            stroke="var(--chart-1)"
          />
          <Bar
            dataKey="prMerged"
            fill="var(--chart-2)"
            groupGap={2}
            stroke="var(--chart-2)"
          />
          <Bar
            dataKey="issuesOpened"
            fill="var(--chart-3)"
            groupGap={2}
            stroke="var(--chart-3)"
          />
          <Bar
            dataKey="issuesClosed"
            fill="var(--chart-4)"
            groupGap={2}
            stroke="var(--chart-4)"
          />
          {/* BarChart needs BarXAxis; the generic time-series XAxis expects a
              scaleTime function and throws "xScale is not a function" here. */}
          <BarXAxis maxLabels={6} />
          <ChartTooltip
            rows={(point) => [
              {
                color: "var(--chart-1)",
                label: "PRs opened",
                value: Number(point.prOpened ?? 0),
              },
              {
                color: "var(--chart-2)",
                label: "PRs merged",
                value: Number(point.prMerged ?? 0),
              },
              {
                color: "var(--chart-3)",
                label: "Issues opened",
                value: Number(point.issuesOpened ?? 0),
              },
              {
                color: "var(--chart-4)",
                label: "Issues closed",
                value: Number(point.issuesClosed ?? 0),
              },
            ]}
          />
        </BarChart>
      )}
    </ChartCard>
  )
}

function StarHistoryChart({ report }: { report: RepoReport }) {
  const data = useMemo(
    () =>
      report.starGrowth
        .map((point) => ({
          date: new Date(point.date),
          stars: point.cumulative,
        }))
        .filter((point) => !Number.isNaN(point.date.getTime()))
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [report.starGrowth]
  )

  const deltaByTime = useMemo(() => {
    const map = new Map<number, number>()
    data.forEach((point, index) => {
      const prev = index > 0 ? data[index - 1] : undefined
      map.set(
        point.date.getTime(),
        prev ? point.stars - prev.stars : point.stars
      )
    })
    return map
  }, [data])

  const stats = useMemo(() => {
    if (data.length === 0) return null
    const last = data[data.length - 1]
    const cumAt = (daysAgo: number): number | null => {
      const target = last.date.getTime() - daysAgo * 86_400_000
      let result: number | null = null
      for (const point of data) {
        if (point.date.getTime() <= target) result = point.stars
        else break
      }
      return result
    }
    const at30 = cumAt(30)
    const at90 = cumAt(90)
    return {
      total: last.stars,
      delta30: at30 === null ? null : last.stars - at30,
      delta90: at90 === null ? null : last.stars - at90,
    }
  }, [data])

  return (
    <ChartCard className="lg:col-span-2" title="Star history">
      {stats ? (
        <div className="mb-1 flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            <span className="font-medium text-foreground tabular-nums">
              {formatCompact(stats.total)}
            </span>{" "}
            stars
          </span>
          {stats.delta30 !== null ? (
            <span>
              +
              <span className="font-medium text-foreground tabular-nums">
                {formatNumber(stats.delta30)}
              </span>{" "}
              last 30d
            </span>
          ) : null}
          {stats.delta90 !== null ? (
            <span>
              +
              <span className="font-medium text-foreground tabular-nums">
                {formatNumber(stats.delta90)}
              </span>{" "}
              last 90d
            </span>
          ) : null}
        </div>
      ) : null}
      {data.length >= 2 ? (
        <div className="[&_svg]:[filter:url(#star-rough)]">
          <svg aria-hidden="true" className="absolute h-0 w-0">
            <defs>
              <filter id="star-rough" x="-5%" y="-5%" width="110%" height="110%">
                <feTurbulence
                  baseFrequency="0.02"
                  numOctaves="2"
                  result="noise"
                  seed="7"
                  type="fractalNoise"
                />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.5" />
              </filter>
            </defs>
          </svg>
          <AreaChart
            aspectRatio="2.2 / 1"
            data={data}
            margin={{ top: 16, right: 12, bottom: 28, left: 4 }}
          >
            <Grid horizontal numTicksRows={4} />
            <Area
              dataKey="stars"
              fill="var(--chart-1)"
              fillOpacity={0.18}
              stroke="var(--chart-1)"
              strokeWidth={2.5}
            />
            <XAxis numTicks={6} />
            <ChartTooltip
              rows={(point) => {
                const when =
                  point.date instanceof Date
                    ? point.date.getTime()
                    : new Date(String(point.date)).getTime()
                const delta = deltaByTime.get(when)
                const rows = [
                  {
                    color: "var(--chart-1)",
                    label: "Stars",
                    value: Number(point.stars ?? 0),
                  },
                ]
                if (delta !== undefined) {
                  rows.push({
                    color: "var(--chart-2)",
                    label: "Added since previous point",
                    value: delta,
                  })
                }
                return rows
              }}
            />
          </AreaChart>
        </div>
      ) : (
        <div className="flex h-40 flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 text-center">
          <p className="text-sm text-muted-foreground">
            Star history needs a GitHub token
          </p>
          <p className="text-xs text-muted-foreground">
            GitHub requires authentication for stargazer timestamps. Add one
            on the search page and this chart fills in.
          </p>
        </div>
      )}
    </ChartCard>
  )
}

const DAY_MS = 86_400_000

function parseDayKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) {
    return null
  }
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  )
  return Number.isNaN(date.getTime()) ? null : date
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

/** One Sun–Sat column per week, zero-filled across the whole daily range. */
export function buildHeatmapColumns(daily: DailyPoint[]): HeatmapColumn[] {
  const counts = new Map<string, number>()
  for (const point of daily) {
    if (!parseDayKey(point.date)) {
      continue
    }
    counts.set(point.date, (counts.get(point.date) ?? 0) + point.count)
  }
  if (counts.size === 0) {
    return []
  }

  const sortedKeys = [...counts.keys()].sort()
  const firstDay = parseDayKey(sortedKeys[0] ?? "")
  const lastDay = parseDayKey(sortedKeys[sortedKeys.length - 1] ?? "")
  if (!(firstDay && lastDay)) {
    return []
  }

  const start = new Date(firstDay)
  start.setDate(start.getDate() - start.getDay())

  const weeks: HeatmapColumn[] = []
  for (
    let weekStart = new Date(start);
    weekStart.getTime() <= lastDay.getTime();
    weekStart = new Date(weekStart.getTime() + 7 * DAY_MS)
  ) {
    const bins = Array.from({ length: 7 }, (_, row) => {
      const date = new Date(weekStart.getTime() + row * DAY_MS)
      return {
        bin: row,
        count: counts.get(dayKey(date)) ?? 0,
        date,
      }
    })
    weeks.push({ bin: weeks.length, bins })
  }

  return weeks
    .slice(-60)
    .map((column, bin) => ({ bin, bins: column.bins }))
}

function CommitHeatmap({ daily }: { daily: DailyPoint[] }) {
  const data = useMemo(() => buildHeatmapColumns(daily), [daily])

  return (
    <ChartCard
      className="lg:col-span-2"
      title="Commit activity"
    >
      {data.length === 0 ? (
        <ChartEmpty>No daily commit data</ChartEmpty>
      ) : (
        <>
          <HeatmapChart
            data={data}
            gap={2}
            margin={{ top: 24, right: 8, bottom: 0, left: 32 }}
            weekStartDay={0}
          >
            <HeatmapCells />
            <HeatmapYAxis labelFormat="initial" tickFilter="odd" />
            <HeatmapXAxis />
            <HeatmapTooltip />
          </HeatmapChart>
          <div className="mt-1 flex justify-end">
            <HeatmapLegend />
          </div>
        </>
      )}
    </ChartCard>
  )
}

function languageColor(slice: LanguageSlice, index: number): string {
  return slice.color || LANGUAGE_FALLBACK_COLORS[index % 6] || "var(--chart-1)"
}

/** Adaptive-precision percent for the pie center: 95.7, 2.5, 0.12, 0.004… */
function formatExactPercent(percent: number): string {
  if (!Number.isFinite(percent) || percent <= 0) return "0"
  return String(parseFloat(percent.toPrecision(3)))
}

function LanguagesChart({ languages }: { languages: LanguageSlice[] }) {
  const totalBytes = languages.reduce((sum, slice) => sum + slice.bytes, 0)

  // Minimum slice size: tiny slices (<1.5% of code) get a floor for their
  // visual angle only, so they stay visible/hoverable. Legend and center
  // percentages always use the true byte shares (percentByLabel below).
  const MIN_SLICE_FRACTION = 0.015
  const data = useMemo(() => {
    const sorted = [...languages].sort((a, b) => b.bytes - a.bytes)
    const total = sorted.reduce((sum, slice) => sum + slice.bytes, 0)
    const minValue = total * MIN_SLICE_FRACTION
    const top = sorted.slice(0, 6).map((slice, index) => ({
      label: slice.name,
      value: Math.max(slice.bytes, minValue),
      color: languageColor(slice, index),
    }))
    const otherBytes = sorted
      .slice(6)
      .reduce((sum, slice) => sum + slice.bytes, 0)
    if (otherBytes > 0) {
      top.push({
        label: "Other",
        value: Math.max(otherBytes, minValue),
        color: "var(--muted-foreground)",
      })
    }
    return top
  }, [languages])

  const percentByLabel = useMemo(() => {
    const map = new Map<string, number>()
    const sorted = [...languages].sort((a, b) => b.bytes - a.bytes)
    let covered = 0
    for (const slice of sorted.slice(0, 6)) {
      const pct = totalBytes > 0 ? (slice.bytes / totalBytes) * 100 : 0
      map.set(slice.name, pct)
      covered += pct
    }
    if (sorted.length > 6) {
      map.set("Other", Math.max(0, 100 - covered))
    }
    return map
  }, [languages, totalBytes])

  const primary = data[0]
  const primaryPercent =
    primary && totalBytes > 0
      ? Math.round((primary.value / totalBytes) * 100)
      : 0

  // Hover sync between pie and legend, following PFA's AllocationPieChart:
  // hovering either side highlights both; leaving the whole scope clears.
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const scopeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setHoveredIndex(null)
  }, [data])
  const clearIfOutside = useCallback((target: EventTarget | null) => {
    const inScope =
      target instanceof Node && scopeRef.current?.contains(target) === true
    if (!inScope) setHoveredIndex(null)
  }, [])

  return (
    <ChartCard className="lg:col-span-2" title="Languages">
      {data.length === 0 ? (
        <ChartEmpty>No language data</ChartEmpty>
      ) : (
        <div
          className="flex w-full min-w-0 flex-col items-center gap-8 sm:flex-row sm:items-start sm:justify-center sm:gap-12"
          onMouseLeave={() => setHoveredIndex(null)}
          ref={scopeRef}
        >
          <PieChart
            className="shrink-0"
            data={data}
            hoveredIndex={hoveredIndex}
            innerRadius={90}
            onHoverChange={setHoveredIndex}
            padAngle={0.02}
            size={280}
          >
            {data.map((slice, index) => (
              <PieSlice
                hoverEffect="grow"
                hoverOffset={6}
                index={index}
                key={slice.label}
                showGlow={false}
              />
            ))}
            <PieCenter defaultLabel={primary?.label ?? "Languages"}>
              {({ isHovered, label, data: slice }) => {
                const rawPercent =
                  percentByLabel.get(slice.label) ?? primaryPercent
                // Center readout shows the actual share with enough digits
                // to be truthful (legend stays "<0.1%" for tiny slices).
                const percent = formatExactPercent(rawPercent)
                return (
                  <div className="flex flex-col items-center text-center">
                    <span className="max-w-full truncate text-sm font-medium">
                      {label}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {isHovered ? `${percent}%` : `${formatExactPercent(primaryPercent)}%`}
                    </span>
                  </div>
                )
              }}
            </PieCenter>
          </PieChart>

          <div className="flex w-full max-w-xs flex-col gap-1">
            {data.map((slice, index) => {
              const percent = percentByLabel.get(slice.label) ?? 0
              const isHovered = hoveredIndex === index
              return (
                <button
                  aria-pressed={isHovered}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs transition-colors select-none",
                    isHovered
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  key={slice.label}
                  onBlur={(event) => clearIfOutside(event.relatedTarget)}
                  onFocus={() => setHoveredIndex(index)}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={(event) =>
                    clearIfOutside(event.relatedTarget)
                  }
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="max-w-36 truncate font-medium">
                    {slice.label}
                  </span>
                  <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">
                    {percent < 0.1 ? "<0.1" : percent.toFixed(1)}%
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </ChartCard>
  )
}

export function Charts({ report }: { report: RepoReport }) {
  // Only render a chart when it actually has data to show ("some data" is
  // enough; empty series hide their card entirely and the grid reflows so
  // later charts move up into the freed slot).
  //
  // Window slicing: monthly data spans 24 months, but commit stats from
  // GitHub only cover the last 52 weeks and PR/issue counts come from the
  // most recently updated items sample. Showing all 24 months makes the
  // older half a misleading flat zero, so charts start at their
  // data-covered window (last 12 months for activity; from the first
  // sampled PR/issue month within that window for Issues & PRs).
  const activityMonthly = report.monthly.slice(-12)
  const lastYear = report.monthly.slice(-12)
  const firstPrIdx = lastYear.findIndex(
    (m) => m.prOpened + m.prMerged + m.issuesOpened + m.issuesClosed > 0
  )
  const prStart =
    firstPrIdx === -1 ? lastYear.length : Math.min(firstPrIdx, lastYear.length - 3)
  const prMonthly = lastYear.slice(prStart)

  const hasActivity = activityMonthly.some(
    (m) => m.commits + m.prMerged + m.issuesClosed > 0
  )
  const hasPrIssues = prMonthly.some(
    (m) => m.prOpened + m.prMerged + m.issuesOpened + m.issuesClosed > 0
  )

  const hasHeatmap = report.daily.some((d) => d.count > 0)
  const hasLanguages =
    report.languages.length > 0 &&
    report.languages.reduce((sum, l) => sum + l.bytes, 0) > 0

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {hasActivity ? (
        <SectionBoundary label="Activity chart">
          <ActivityChart monthly={activityMonthly} />
        </SectionBoundary>
      ) : null}
      {hasPrIssues ? (
        <SectionBoundary label="Issues & pull requests chart">
          <PullRequestChart monthly={prMonthly} />
        </SectionBoundary>
      ) : null}
      <SectionBoundary label="Star history chart">
        <StarHistoryChart report={report} />
      </SectionBoundary>
      {hasHeatmap ? (
        <SectionBoundary label="Commit heatmap">
          <CommitHeatmap daily={report.daily} />
        </SectionBoundary>
      ) : null}
      {hasLanguages ? (
        <SectionBoundary label="Languages chart">
          <LanguagesChart languages={report.languages} />
        </SectionBoundary>
      ) : null}
    </div>
  )
}