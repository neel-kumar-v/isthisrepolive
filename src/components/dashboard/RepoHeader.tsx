import {
  Archive,
  CalendarDays,
  GitBranch,
  GitFork,
  Link2,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { formatDate, formatSizeKB } from "@/lib/format"
import type { RepoReport } from "@/lib/types"

import { DataNotesDialog } from "./DataNotesDialog"

export function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "")
}

export function RepoHeader({
  report,
  isDemo,
}: {
  report: RepoReport
  isDemo: boolean
}) {
  const { meta } = report
  const visibleTopics = meta.topics.slice(0, 8)
  const extraTopics = meta.topics.length - visibleTopics.length

  return (
    <div>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <img
            alt=""
            className="size-12 shrink-0 rounded-lg border bg-muted object-cover"
            height={48}
            loading="lazy"
            src={meta.ownerAvatarUrl}
            width={48}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <a
                className="truncate text-lg font-semibold tracking-tight hover:underline"
                href={meta.htmlUrl}
                rel="noreferrer"
                target="_blank"
              >
                {meta.fullName}
              </a>
              {meta.homepage ? (
                <a
                  className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  href={meta.homepage}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Link2 aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">
                    {stripProtocol(meta.homepage)}
                  </span>
                </a>
              ) : null}
              {meta.archived ? (
                <Badge variant="destructive">
                  <Archive aria-hidden="true" />
                  Archived
                </Badge>
              ) : null}
              {isDemo ? <Badge variant="outline">Demo data</Badge> : null}
            </div>
            {meta.description ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {meta.description}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {meta.language ? (
            <Badge variant="secondary">{meta.language}</Badge>
          ) : null}
          {meta.license ? (
            <Badge variant="outline">{meta.license}</Badge>
          ) : null}
          {visibleTopics.map((topic) => (
            <Badge key={topic} variant="outline">
              {topic}
            </Badge>
          ))}
          {extraTopics > 0 ? (
            <Badge variant="outline">+{extraTopics}</Badge>
          ) : null}
          <Badge variant="outline">{formatSizeKB(meta.sizeKB)}</Badge>
          <Badge variant="outline">
            <CalendarDays aria-hidden="true" />
            Created {formatDate(meta.createdAt)}
          </Badge>
          <Badge variant="outline">
            <GitBranch aria-hidden="true" />
            {meta.defaultBranch}
          </Badge>
          {meta.isFork && meta.parentFullName ? (
            <Badge variant="outline">
              <GitFork aria-hidden="true" />
              Fork of {meta.parentFullName}
            </Badge>
          ) : null}
          {meta.disabled ? (
            <Badge variant="destructive">Disabled</Badge>
          ) : null}
          <DataNotesDialog warnings={report.warnings} />
        </div>
      </div>
    </div>
  )
}