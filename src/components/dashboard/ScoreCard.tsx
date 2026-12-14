import { ChevronDown, ExternalLink } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useState } from "react"

import { Gauge } from "@/components/charts/gauge"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { Liveliness, LivelinessStatus } from "@/lib/types"

// Smooth red -> yellow -> green gradient across the gauge (no gray band):
// 24 narrow zones with HSL-interpolated colors (hue 4 -> 48 -> 160).
const GAUGE_ZONES = Array.from({ length: 24 }, (_, i) => {
  const mid = (i + 0.5) / 24
  const hue =
    mid < 0.5 ? 4 + (48 - 4) * (mid / 0.5) : 48 + (160 - 48) * ((mid - 0.5) / 0.5)
  const saturation = Math.round(78 - 13 * mid)
  return {
    from: (i / 24) * 100,
    to: ((i + 1) / 24) * 100,
    color: `hsl(${Math.round(hue)} ${saturation}% 55%)`,
  }
})

const BASE_POINT_ROWS: Array<[string, number]> = [
  ["Newest signal within 30 days", 60],
  ["Within 90 days", 50],
  ["Within 180 days", 40],
  ["Within a year", 30],
  ["Within 18 months", 20],
  ["Within 3 years", 10],
  ["Within 5 years", 5],
  ["Older", 2],
]

const STATUS_STYLES: Record<LivelinessStatus, string> = {
  Active:
    "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  "Likely Active":
    "border-teal-600/30 bg-teal-500/10 text-teal-700 dark:text-teal-400",
  "Possibly Inactive":
    "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  Inactive:
    "border-destructive/30 bg-destructive/10 text-destructive dark:text-red-400",
  Unknown: "border-border bg-muted text-muted-foreground",
}

export function ScoreCard({ liveliness }: { liveliness: Liveliness }) {
  const { score, status, breakdown, summary } = liveliness
  const [howOpen, setHowOpen] = useState(false)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-medium">Liveliness score</h2>
        <Badge
          className={cn("shrink-0", STATUS_STYLES[status])}
          variant="outline"
        >
          {status}
        </Badge>
      </div>

      <div className="grid items-start gap-6 sm:grid-cols-[300px_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3 text-center">
          {score != null ? (
            <>
              <Gauge
                centerValue={score}
                className="w-full max-w-[230px] shrink-0"
                defaultLabel="liveliness"
                minWidth={200}
                totalNotches={36}
                value={score}
                zoneDisplay="fill"
                zones={GAUGE_ZONES}
              />
              <p className="text-sm text-muted-foreground">{summary}</p>
            </>
          ) : (
            <div className="flex items-center gap-4 px-4 py-5 text-left">
              <div className="text-3xl font-semibold tabular-nums text-muted-foreground">
                —
              </div>
              <div>
                <div className="text-sm font-medium">Unknown</div>
                <p className="text-sm text-muted-foreground">{summary}</p>
              </div>
            </div>
          )}
          <div className="w-full text-left">
            <button
              aria-expanded={howOpen}
              className="flex items-center gap-1 text-xs font-medium hover:text-foreground"
              onClick={() => setHowOpen((open) => !open)}
              type="button"
            >
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-3.5 transition-transform duration-200",
                  howOpen && "rotate-180"
                )}
              />
              How this score works
            </button>
            <AnimatePresence initial={false}>
              {howOpen ? (
                <motion.div
                  animate={{ height: "auto", opacity: 1 }}
                  className="overflow-hidden"
                  exit={{ height: 0, opacity: 0 }}
                  initial={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
                >
                  <div className="mt-2 space-y-3 text-xs leading-relaxed text-muted-foreground">
                    <p>
                      Start with the newest activity. Push, commit,
                      release, merged PR, closed issue. Whichever
                      happened last sets the base. One signal on its own
                      tops out at 60, so a single commit today gets you
                      to Likely Active at best. Never Active by itself.
                    </p>
                    <div className="space-y-1">
                      {BASE_POINT_ROWS.map(([label, points]) => (
                        <div
                          className="flex items-center justify-between gap-4"
                          key={label}
                        >
                          <span>{label}</span>
                          <span className="font-medium text-foreground tabular-nums">
                            {points}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p>
                      Then the points you can earn. Each extra kind of
                      activity in the last 90 days adds 6. Commit volume
                      helps a bit. 50+ commits in a year is 4 points,
                      200+ is 8. Closing at least half of recent issues
                      and PRs is worth 5. Closing none of them costs 5.
                      A website that loads adds 5, or 2 if the last
                      signal is over a year old. A website that does not
                      load costs 50. Archived repos stop at 15 no matter
                      what.
                    </p>
                    <a
                      className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
                      href="https://github.com/Civic-Tech-Field-Guide/liveliness"
                      rel="noreferrer"
                      target="_blank"
                    >
                      Civic-Tech-Field-Guide/liveliness
                      <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          {breakdown.length > 0 ? (
            <ul className="divide-y">
              {breakdown.map((line, index) => (
                <li
                  className="flex items-start justify-between gap-3 py-2"
                  key={`${line.label}-${index}`}
                >
                  <div className="min-w-0">
                    <div className="text-sm leading-snug">{line.label}</div>
                    <div className="text-xs leading-snug text-muted-foreground">
                      {line.detail}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-medium tabular-nums",
                      line.points > 0 &&
                        "text-emerald-600 dark:text-emerald-400",
                      line.points < 0 && "text-destructive dark:text-red-400",
                      line.points === 0 && "text-muted-foreground"
                    )}
                  >
                    {line.points > 0 ? `+${line.points}` : line.points}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

        </div>
      </div>
    </div>
  )
}
