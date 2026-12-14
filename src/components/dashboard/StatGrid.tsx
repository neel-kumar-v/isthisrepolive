import {
  CalendarDays,
  CircleDot,
  Eye,
  GitCommitHorizontal,
  GitFork,
  GitPullRequest,
  HardDrive,
  Radio,
  Rocket,
  Star,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  daysBetween,
  formatAgeDays,
  formatCompact,
  formatDateTime,
  formatNumber,
  formatRelative,
  formatSizeKB,
} from "@/lib/format"
import type { RepoReport } from "@/lib/types"

interface Segment {
  icon: LucideIcon
  label: string
  value: string
  detail: string
}

/** Compact relative time for the strip: "14m", "3h", "2d", "5mo", "1y". */
function relativeShort(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "—"
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return "—"
  const diffMs = Math.max(0, nowMs - ms)
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return `${Math.max(minutes, 1)}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d`
  const months = Math.round(days / 30.44)
  if (months < 12) return `${months}mo`
  const years = Math.round(days / 365.25)
  return `${years}y`
}

function countSegment(
  icon: LucideIcon,
  label: string,
  value: number | null,
  detailExtra?: string
): Segment {
  if (value == null || !Number.isFinite(value)) {
    return { icon, label, value: "—", detail: `${label}: no data` }
  }
  return {
    icon,
    label,
    value: formatCompact(value),
    detail: `${label}: ${formatNumber(value)}${detailExtra ?? ""}`,
  }
}

/**
 * One connected strip of stat segments (icon + value), each with a tooltip
 * carrying the full label and exact number. Replaces the old card grid.
 */
export function StatGrid({ report }: { report: RepoReport }) {
  const { counts, meta } = report
  const nowMs = Date.parse(report.fetchedAt) || Date.now()
  const repoAgeDays = daysBetween(meta.createdAt, report.fetchedAt)
  const contributorsCapped = counts.contributors >= 30
  const lastRelease = report.releases[0]?.publishedAt ?? null

  const segments: Segment[] = [
    countSegment(Star, "Stars", counts.stars),
    countSegment(GitFork, "Forks", counts.forks),
    countSegment(Eye, "Watchers", counts.watchers),
    countSegment(GitPullRequest, "Open PRs", counts.openPullRequests),
    countSegment(CircleDot, "Open issues", counts.openIssuesOnly),
    contributorsCapped
      ? {
          icon: Users,
          label: "Contributors",
          value: "30+",
          detail:
            "Contributors: 30+ (contributor list is capped at 30 in this view, so the true total may be higher)",
        }
      : countSegment(Users, "Contributors", counts.contributors),
    countSegment(Tag, "Releases", counts.releases),
    countSegment(
      GitCommitHorizontal,
      "Commits (52w)",
      counts.commitsLast52Weeks,
      " in the last 52 weeks"
    ),
    {
      icon: Radio,
      label: "Last push",
      value: relativeShort(meta.pushedAt, nowMs),
      detail: `Last push: ${formatRelative(meta.pushedAt)} (${formatDateTime(meta.pushedAt)})`,
    },
    {
      icon: Rocket,
      label: "Last release",
      value: lastRelease
        ? relativeShort(lastRelease, nowMs)
        : counts.daysSinceRelease != null
          ? `${formatNumber(counts.daysSinceRelease)}d`
          : "—",
      detail: lastRelease
        ? `Last release: ${formatRelative(lastRelease)} (${formatDateTime(lastRelease)})`
        : counts.daysSinceRelease != null
          ? `Last release: ${formatNumber(counts.daysSinceRelease)} days ago`
          : "Last release: no releases found",
    },
    {
      icon: CalendarDays,
      label: "Repo age",
      value: formatAgeDays(repoAgeDays),
      detail:
        repoAgeDays == null
          ? "Repo age: no data"
          : `Repo age: ${formatNumber(repoAgeDays)} days since creation (${formatDateTime(meta.createdAt)})`,
    },
    {
      icon: HardDrive,
      label: "Size",
      value: formatSizeKB(meta.sizeKB),
      detail: `Size: ${formatSizeKB(meta.sizeKB)} (${formatNumber(meta.sizeKB)} KB)`,
    },
  ]

  return (
    <div className="flex divide-x divide-border overflow-x-auto rounded-xl border py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {segments.map((segment) => {
        const Icon = segment.icon
        return (
          <Tooltip key={segment.label}>
            <TooltipTrigger asChild>
              <div
                className="flex min-w-fit flex-1 items-center justify-start gap-1.5 px-3 py-2.5 text-sm whitespace-nowrap"
                tabIndex={0}
              >
                <Icon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="font-semibold tabular-nums">
                  {segment.value}
                </span>
                <span className="sr-only">{segment.label}</span>
              </div>
            </TooltipTrigger>
            <TooltipContent>{segment.detail}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
