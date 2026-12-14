import type {
  BreakdownLine,
  Liveliness,
  LivelinessInput,
  LivelinessStatus,
} from "./types"

const MS_PER_DAY = 86_400_000
const MIN_VALID_DATE_MS = Date.UTC(2000, 0, 1)
const MAX_FUTURE_MS = MS_PER_DAY

interface DatedSignal {
  key: "push" | "commit" | "release" | "maintainer"
  label: string
  verb: string
  iso: string
  ms: number
  days: number
}

/**
 * Computes whole days elapsed between `earlier` and `later` (floored, >= 0).
 * Returns null if either date is missing or invalid.
 */
export function daysBetween(
  earlier: string | Date | null | undefined,
  later: string | Date = new Date()
): number | null {
  if (!earlier) return null
  const earlierMs =
    earlier instanceof Date ? earlier.getTime() : Date.parse(earlier)
  const laterMs = later instanceof Date ? later.getTime() : Date.parse(later)
  if (Number.isNaN(earlierMs) || Number.isNaN(laterMs)) return null
  return Math.max(0, Math.floor((laterMs - earlierMs) / MS_PER_DAY))
}

function parseSignalDate(
  iso: string | null | undefined,
  nowMs: number
): { iso: string; ms: number; days: number } | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return null
  if (ms < MIN_VALID_DATE_MS || ms > nowMs + MAX_FUTURE_MS) return null
  const days = Math.max(0, Math.floor((nowMs - ms) / MS_PER_DAY))
  return { iso, ms, days }
}

function basePointsForDays(days: number): number {
  // Deliberately stricter than the Civic Tech table. A single commit today
  // is easy to fake or automate, so one recent signal alone caps at 60
  // ("Likely Active" ceiling). Reaching "Active" (70+) requires earned
  // corroboration below: more recent signal types, real commit volume,
  // issue resolution, and a responding website.
  if (days <= 30) return 60
  if (days <= 90) return 50
  if (days <= 180) return 40
  if (days <= 365) return 30
  if (days <= 548) return 20
  if (days <= 1095) return 10
  if (days <= 1825) return 5
  return 2
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, value))
}

function statusFromScore(score: number | null): LivelinessStatus {
  if (score === null) return "Unknown"
  if (score >= 70) return "Active"
  if (score >= 45) return "Likely Active"
  if (score >= 20) return "Possibly Inactive"
  return "Inactive"
}

function formatDaysAgo(days: number): string {
  if (days === 0) return "today"
  if (days === 1) return "1 day ago"
  return `${days} days ago`
}

function formatDurationPhrase(days: number): string {
  if (days === 0) return "today"
  if (days === 1) return "yesterday"
  if (days < 60) return `${days} days ago`
  const months = Math.round(days / 30.44)
  if (months < 24) return `${months} months ago`
  const years = Math.round(days / 365.25)
  return `${years} years ago`
}

function buildSummary(
  status: LivelinessStatus,
  strongest: DatedSignal | null,
  archived: boolean,
  resolutionRate: number | null,
  websiteResponds: boolean | null
): string {
  if (status === "Unknown") {
    return "No dated repository activity signals were found to assess maintenance status."
  }

  if (archived) {
    if (strongest) {
      return `Archived repository. Last ${strongest.verb.toLowerCase()} ${formatDurationPhrase(strongest.days)}, no longer actively maintained.`
    }
    return "Archived repository with no recent dated activity."
  }

  if (!strongest) {
    if (websiteResponds === false) {
      return "No dated repository activity and the homepage is unreachable. Appears inactive."
    }
    return "Insufficient dated activity signals to assess recent maintenance."
  }

  const when = formatDurationPhrase(strongest.days)
  switch (status) {
    case "Active":
      if (resolutionRate !== null && resolutionRate >= 0.5) {
        return `${strongest.verb} ${when} and closing recent issues/PRs. Clearly maintained.`
      }
      if (websiteResponds === true) {
        return `${strongest.verb} ${when} with a live homepage. Clearly maintained.`
      }
      return `${strongest.verb} ${when}. Clearly maintained.`
    case "Likely Active":
      return `${strongest.verb} ${when}. Likely maintained, though recent signals are moderate.`
    case "Possibly Inactive":
      return `${strongest.verb} ${when}. Maintenance activity appears to have slowed.`
    case "Inactive":
      return `${strongest.verb} ${when}. Little to no recent maintenance activity.`
  }
}

/**
 * Scores repository liveliness on a 0..100 scale (or null when unknown)
 * based on dated activity signals, recent issue/PR resolution, website reachability,
 * and archival status.
 */
export function scoreLiveliness(input: LivelinessInput): Liveliness {
  const nowMs = input.now.getTime()

  const pushParsed = parseSignalDate(input.pushedAt, nowMs)
  const commitParsed = parseSignalDate(input.lastCommitAt, nowMs)
  const releaseParsed = parseSignalDate(input.lastReleaseAt, nowMs)
  const maintainerParsed = parseSignalDate(input.lastMaintainerAt, nowMs)

  const candidates: DatedSignal[] = []
  if (pushParsed) {
    candidates.push({
      key: "push",
      label: "GitHub push",
      verb: "Pushed",
      ...pushParsed,
    })
  }
  if (commitParsed) {
    candidates.push({
      key: "commit",
      label: "Latest commit",
      verb: "Committed",
      ...commitParsed,
    })
  }
  if (releaseParsed) {
    candidates.push({
      key: "release",
      label: "Latest release",
      verb: "Released",
      ...releaseParsed,
    })
  }
  if (maintainerParsed) {
    candidates.push({
      key: "maintainer",
      label: "Maintainer activity",
      verb: "Maintainer activity",
      ...maintainerParsed,
    })
  }

  // Strongest signal = most recent timestamp (highest ms, lowest days)
  const sortedSignals = [...candidates].sort((a, b) => b.ms - a.ms)
  const strongest = sortedSignals[0] ?? null

  const resolutionRate =
    input.recentItemsConsidered >= 5
      ? input.recentItemsResolved / input.recentItemsConsidered
      : null

  const signals: Liveliness["signals"] = {
    lastPushDays: pushParsed?.days ?? null,
    lastCommitDays: commitParsed?.days ?? null,
    lastReleaseDays: releaseParsed?.days ?? null,
    lastMaintainerDays: maintainerParsed?.days ?? null,
    resolutionRate,
    recentItemsConsidered: input.recentItemsConsidered,
    recentItemsResolved: input.recentItemsResolved,
    archived: input.archived,
    websiteResponds: input.websiteResponds,
  }

  // Unknown when there are NO dated signals and website is not explicitly failing
  if (!strongest && input.websiteResponds !== false) {
    const breakdown: BreakdownLine[] = [
      {
        label: "No dated activity signals",
        detail:
          "No valid push, commit, release, or maintainer activity dates found",
        points: 0,
      },
    ]
    if (input.websiteResponds === true) {
      breakdown.push({
        label: "Website responds",
        detail: input.homepage
          ? `${input.homepage} responded, but dated repository signals are missing`
          : "Project homepage responded, but dated repository signals are missing",
        points: 0,
      })
    }
    if (input.archived) {
      breakdown.push({
        label: "Archived repository",
        detail: "Repository is marked as archived",
        points: 0,
      })
    }

    return {
      score: null,
      status: "Unknown",
      basePoints: 0,
      breakdown,
      summary: buildSummary(
        "Unknown",
        null,
        input.archived,
        resolutionRate,
        input.websiteResponds
      ),
      lastActivityDate: null,
      signals,
    }
  }

  const basePoints = strongest ? basePointsForDays(strongest.days) : 0
  let score = basePoints
  const breakdown: BreakdownLine[] = []

  if (strongest) {
    breakdown.push({
      label: `Strongest signal: ${strongest.label}, ${formatDaysAgo(strongest.days)}`,
      detail: `Newest dated signal sets base points (${basePoints})`,
      points: basePoints,
    })

    for (const sig of sortedSignals.slice(1)) {
      breakdown.push({
        label: sig.label,
        detail: formatDaysAgo(sig.days),
        points: 0,
      })
    }
  }

  // 1. Corroboration: each additional signal type active within 90 days
  //    beyond the strongest adds +6. One lucky commit today cannot reach
  //    "Active" on its own; sustained maintainer activity across pushes,
  //    releases, and merged/closed work can.
  const recentTypes = candidates.filter((s) => s.days <= 90).length
  if (recentTypes > 1) {
    const rawDelta = (recentTypes - 1) * 6
    const next = clampScore(score + rawDelta)
    const applied = next - score
    score = next
    breakdown.push({
      label: "Corroborating recent signals",
      detail: `${recentTypes} signal types active within 90 days (+6 each beyond the strongest)`,
      points: applied,
    })
  }

  // 2. Commit volume in the last 52 weeks (GitHub stats), when known.
  const volume = input.commitsLast52Weeks ?? null
  if (volume !== null && volume >= 50) {
    const rawDelta = volume >= 200 ? 8 : 4
    const next = clampScore(score + rawDelta)
    const applied = next - score
    score = next
    breakdown.push({
      label: "Commit volume",
      detail: `${volume} commits in the last 52 weeks`,
      points: applied,
    })
  }

  // 3. Issue & PR resolution (skip if archived)
  if (!input.archived && input.recentItemsConsidered >= 5) {
    const rate = input.recentItemsResolved / input.recentItemsConsidered
    let rawDelta = 0
    if (rate >= 0.5) {
      rawDelta = 5
    } else if (input.recentItemsResolved === 0) {
      rawDelta = -5
    }
    const next = clampScore(score + rawDelta)
    const applied = next - score
    score = next
    breakdown.push({
      label: "Issue & PR resolution",
      detail: `${input.recentItemsResolved} of ${input.recentItemsConsidered} recent issues/PRs were closed or merged`,
      points: applied,
    })
  }

  // 4. Website reachability (stricter than Civic Tech's +15: +5 within a
  //    year, +2 otherwise)
  if (input.websiteResponds === true) {
    const withinYear = strongest !== null && strongest.days <= 365
    const rawDelta = withinYear ? 5 : 2
    const next = clampScore(score + rawDelta)
    const applied = next - score
    score = next
    breakdown.push({
      label: "Website responds",
      detail: input.homepage
        ? `${input.homepage} responded (${withinYear ? "active within 1 year" : "older/no dated activity"})`
        : `Homepage responded (${withinYear ? "active within 1 year" : "older/no dated activity"})`,
      points: applied,
    })
  } else if (input.websiteResponds === false) {
    const next = clampScore(score - 50)
    const applied = next - score
    score = next
    breakdown.push({
      label: "Website unreachable",
      detail: input.homepage
        ? `${input.homepage} failed to respond (-50 penalty)`
        : "Homepage failed to respond (-50 penalty)",
      points: applied,
    })
  }

  // 3. Archived cap
  if (input.archived && score > 15) {
    const applied = 15 - score
    score = 15
    breakdown.push({
      label: "Archived repository cap",
      detail: "Archived repositories are capped at 15 points",
      points: applied,
    })
  }

  const status = statusFromScore(score)
  return {
    score,
    status,
    basePoints,
    breakdown,
    summary: buildSummary(
      status,
      strongest,
      input.archived,
      resolutionRate,
      input.websiteResponds
    ),
    lastActivityDate: strongest?.iso ?? null,
    signals,
  }
}
