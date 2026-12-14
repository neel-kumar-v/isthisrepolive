import { useMemo, useState } from "react"

import type { BranchLane } from "@/lib/types"

const LANE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--muted-foreground)",
] as const

const MONTH_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "2-digit",
})

const MAX_DOTS_PER_LANE = 140

function truncateLabel(name: string, max = 20): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name
}

/** Evenly strides a sorted list down to at most `max` entries. */
function sampleCommits<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items
  const stride = items.length / max
  return Array.from({ length: max }, (_, i) => items[Math.floor(i * stride)])
}

interface PlacedCommit {
  laneIndex: number
  x: number
  y: number
  commit: BranchLane["commits"][number]
}

interface MergeConnector {
  x: number
  fromLane: number
  toLane: number
  color: string
}

/**
 * Simplified GitHub Insights network graph: the default branch runs along
 * the top, other branches fork off it (vertical connector at their first
 * commit) and merge back (vertical connector at the merge commit, detected
 * when a merge's second parent lives on another lane). The whole sampled
 * window is fitted to the width — no cropping or panning.
 */
interface HoveredCommit {
  commit: BranchLane["commits"][number]
  laneName: string
  x: number
  y: number
}

export function NetworkGraph({ branches }: { branches: BranchLane[] }) {
  const [hovered, setHovered] = useState<HoveredCommit | null>(null)
  const [highlightedLane, setHighlightedLane] = useState<string | null>(null)
  const { lanes, geometry, placedByLane, mergeConnectors } = useMemo(() => {
    const withCommits = branches.filter((lane) => lane.commits.length > 0)
    // Default lane on top; other lanes by most recent fork (first commit) first.
    const ordered = [
      ...withCommits.filter((lane) => lane.isDefault),
      ...withCommits
        .filter((lane) => !lane.isDefault)
        .sort(
          (a, b) =>
            Date.parse(b.commits[0]?.date ?? 0) -
            Date.parse(a.commits[0]?.date ?? 0)
        ),
    ]

    if (ordered.length === 0) {
      return {
        lanes: ordered,
        geometry: null,
        placedByLane: [] as PlacedCommit[][],
        mergeConnectors: [] as MergeConnector[],
      }
    }

    let minMs = Number.POSITIVE_INFINITY
    let maxMs = Number.NEGATIVE_INFINITY
    for (const lane of ordered) {
      for (const commit of lane.commits) {
        const ms = Date.parse(commit.date)
        if (ms < minMs) minMs = ms
        if (ms > maxMs) maxMs = ms
      }
    }
    const padMs = 2 * 86_400_000
    const start = minMs - padMs
    const end = maxMs + padMs

    const width = 1000
    const labelW = 150
    const plotX0 = labelW + 10
    const plotX1 = width - 15
    const rowH = 40
    const topPad = 26
    const height = topPad + ordered.length * rowH + 16
    const x = (ms: number) =>
      plotX0 + ((ms - start) / Math.max(end - start, 1)) * (plotX1 - plotX0)
    const laneY = (index: number) => topPad + index * rowH + rowH / 2

    const monthTicks: Array<{ ms: number; label: string }> = []
    const cursor = new Date(start)
    cursor.setUTCDate(1)
    cursor.setUTCHours(0, 0, 0, 0)
    if (cursor.getTime() < start) cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    while (cursor.getTime() <= end) {
      monthTicks.push({
        ms: cursor.getTime(),
        label: MONTH_FORMAT.format(cursor),
      })
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    }

    const laneOfSha = new Map<string, number>()
    ordered.forEach((lane, laneIndex) => {
      for (const commit of lane.commits) laneOfSha.set(commit.sha, laneIndex)
    })

    const placed: PlacedCommit[][] = ordered.map((lane, laneIndex) =>
      sampleCommits(lane.commits, MAX_DOTS_PER_LANE).map((commit) => ({
        laneIndex,
        x: x(Date.parse(commit.date)),
        y: laneY(laneIndex),
        commit,
      }))
    )

    const connectors: MergeConnector[] = []
    ordered.forEach((lane, laneIndex) => {
      for (const commit of lane.commits) {
        if (!commit.parents || commit.parents.length < 2) continue
        for (const parentSha of commit.parents.slice(1)) {
          const targetLane = laneOfSha.get(parentSha)
          if (targetLane === undefined || targetLane === laneIndex) continue
          connectors.push({
            x: x(Date.parse(commit.date)),
            fromLane: laneIndex,
            toLane: targetLane,
            color: LANE_COLORS[targetLane % LANE_COLORS.length],
          })
        }
      }
    })

    return {
      lanes: ordered,
      geometry: { width, height, rowH, topPad, plotX0, plotX1, x, laneY, monthTicks },
      placedByLane: placed,
      mergeConnectors: connectors,
    }
  }, [branches])

  if (!geometry) return null
  const { width, height, topPad, plotX0, plotX1, laneY, monthTicks } = geometry
  const laneColor = (index: number) =>
    lanes[index]?.isDefault
      ? "var(--foreground)"
      : LANE_COLORS[index % LANE_COLORS.length]

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Network</h3>

      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {lanes.map((lane, index) => (
          <span
            className="inline-flex cursor-default items-center gap-1.5 rounded text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            key={lane.name}
            onBlur={() => setHighlightedLane(null)}
            onFocus={() => setHighlightedLane(lane.name)}
            onMouseEnter={() => setHighlightedLane(lane.name)}
            onMouseLeave={() => setHighlightedLane(null)}
            tabIndex={0}
          >
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: laneColor(index) }}
            />
            <span className="max-w-44 truncate">{lane.name}</span>
            {lane.isDefault ? (
              <span className="text-muted-foreground/70">(default)</span>
            ) : null}
            <span className="tabular-nums">· {lane.commits.length}</span>
          </span>
        ))}
      </div>

      <div className="relative">
      {hovered ? (
        <div
          className="pointer-events-none absolute z-10 w-56 -translate-x-1/2 -translate-y-[135%] rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: `${(hovered.x / width) * 100}%`,
            top: `${(hovered.y / height) * 100}%`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px]">
              {hovered.commit.shortSha}
            </span>
            <span className="text-muted-foreground">
              {hovered.commit.authorLogin ?? "unknown"}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 leading-snug">
            {hovered.commit.message}
          </p>
          <p className="mt-0.5 truncate text-muted-foreground">
            {hovered.laneName} · {hovered.commit.date.slice(0, 10)}
          </p>
        </div>
      ) : null}
      <svg
        aria-label="Branch network graph"
        className="w-full"
        onMouseLeave={() => setHovered(null)}
        role="img"
        viewBox={`0 0 ${width} ${height}`}
      >
        {monthTicks.map((tick) => (
          <g key={tick.ms}>
            <line
              stroke="var(--chart-grid)"
              strokeDasharray="2 4"
              x1={geometry.x(tick.ms)}
              x2={geometry.x(tick.ms)}
              y1={topPad}
              y2={height - 16}
            />
            <text
              fill="var(--chart-label)"
              fontSize={11}
              textAnchor="middle"
              x={geometry.x(tick.ms)}
              y={14}
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* Merge connectors (drawn under dots) */}
        {mergeConnectors.map((connector, index) => (
          <g
            key={`merge-${index}`}
            style={{
              opacity:
                highlightedLane &&
                lanes[connector.fromLane]?.name !== highlightedLane &&
                lanes[connector.toLane]?.name !== highlightedLane
                  ? 0.15
                  : 1,
              transition: "opacity 150ms ease",
            }}
          >
            <line
              opacity={0.7}
              stroke={connector.color}
              strokeWidth={1.4}
              x1={connector.x}
              x2={connector.x}
              y1={laneY(connector.fromLane)}
              y2={laneY(connector.toLane)}
            />
            <circle
              cx={connector.x}
              cy={laneY(connector.toLane)}
              fill={connector.color}
              r={3}
            />
          </g>
        ))}

        {lanes.map((lane, laneIndex) => {
          const color = laneColor(laneIndex)
          const y = laneY(laneIndex)
          const placed = placedByLane[laneIndex] ?? []
          const firstX = placed[0]?.x ?? plotX0
          const lastX = placed[placed.length - 1]?.x ?? firstX
          const tipLabelAnchor = lastX > plotX1 - 130 ? "end" : "middle"
          return (
            <g
              key={lane.name}
              style={{
                opacity:
                  highlightedLane && highlightedLane !== lane.name ? 0.18 : 1,
                transition: "opacity 150ms ease",
              }}
            >
              {/* Fork connector from the default lane down to this lane */}
              {laneIndex > 0 ? (
                <line
                  opacity={0.7}
                  stroke={color}
                  strokeWidth={1.4}
                  x1={firstX}
                  x2={firstX}
                  y1={laneY(0)}
                  y2={y}
                />
              ) : null}
              {/* Lane line through its commits */}
              <line
                stroke={color}
                strokeWidth={lane.isDefault ? 2 : 1.6}
                x1={firstX}
                x2={lastX}
                y1={y}
                y2={y}
              />
              <text
                fill="var(--foreground)"
                fontSize={12}
                opacity={0.8}
                textAnchor="end"
                x={plotX0 - 10}
                y={y + 4}
              >
                {truncateLabel(lane.name)}
              </text>
              {/* Tip label under the lane end */}
              <text
                fill={color}
                fontSize={10}
                opacity={0.9}
                textAnchor={tipLabelAnchor}
                x={lastX}
                y={y + 16}
              >
                {truncateLabel(lane.name)}
              </text>
              {placed.map((point) => (
                <a
                  href={point.commit.url}
                  key={point.commit.sha}
                  rel="noreferrer"
                  target="_blank"
                >
                  <title>
                    {point.commit.shortSha} · {point.commit.message} ·{" "}
                    {point.commit.date} · {lane.name}
                  </title>
                  <circle
                    className="cursor-pointer outline-none"
                    cx={point.x}
                    cy={point.y}
                    fill={point.commit.isMerge ? "var(--background)" : color}
                    onBlur={() => setHovered(null)}
                    onFocus={() =>
                      setHovered({
                        commit: point.commit,
                        laneName: lane.name,
                        x: point.x,
                        y: point.y,
                      })
                    }
                    onMouseEnter={() =>
                      setHovered({
                        commit: point.commit,
                        laneName: lane.name,
                        x: point.x,
                        y: point.y,
                      })
                    }
                    onMouseLeave={() => setHovered(null)}
                    r={
                      hovered?.commit.sha === point.commit.sha
                        ? point.commit.isMerge
                          ? 6
                          : 5
                        : point.commit.isMerge
                          ? 4.5
                          : 3
                    }
                    stroke={point.commit.isMerge ? color : undefined}
                    strokeWidth={point.commit.isMerge ? 1.8 : undefined}
                    tabIndex={0}
                  />
                </a>
              ))}
            </g>
          )
        })}
      </svg>
      </div>
    </div>
  )
}
