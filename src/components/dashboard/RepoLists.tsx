import {
  CircleDot,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  MessageSquare,
  Tag,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { motion } from "motion/react"
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { formatNumber, formatRelative } from "@/lib/format"
import { cn } from "@/lib/utils"
import type {
  CommitItem,
  Contributor,
  IssueItem,
  PullItem,
  ReleaseItem,
  RepoReport,
} from "@/lib/types"

function Avatar({
  src,
  name,
  className,
}: {
  src: string | null
  name: string
  className?: string
}) {
  if (!src) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground",
          className
        )}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    )
  }
  return (
    <img
      alt=""
      className={cn("size-6 shrink-0 rounded-full border bg-muted", className)}
      height={24}
      loading="lazy"
      src={src}
      width={24}
    />
  )
}

function CountBadge({ value }: { value: number }) {
  return (
    <span className="ml-1 rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-muted-foreground">
      {formatNumber(value)}
    </span>
  )
}

/**
 * Scrollable panel with dynamic scroll-fade masks: fades the top edge only
 * once scrolled down, and the bottom edge only while more content remains.
 * Scrollbar itself stays hidden.
 */
function FadeScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [fades, setFades] = useState({ top: false, bottom: true })

  const update = () => {
    const el = ref.current
    if (!el) return
    const top = el.scrollTop > 4
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4
    setFades((prev) =>
      prev.top === top && prev.bottom === bottom ? prev : { top, bottom }
    )
  }

  useEffect(() => {
    update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      className="max-h-[36rem] divide-y overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      onScroll={update}
      ref={ref}
      style={{
        maskImage: `linear-gradient(to bottom, transparent 0px, black ${fades.top ? 28 : 0}px, black calc(100% - ${fades.bottom ? 28 : 0}px), transparent 100%)`,
        WebkitMaskImage: `linear-gradient(to bottom, transparent 0px, black ${fades.top ? 28 : 0}px, black calc(100% - ${fades.bottom ? 28 : 0}px), transparent 100%)`,
      }}
    >
      {children}
    </div>
  )
}

/** Animates container height (previous panel height -> auto) on tab switch. */
function AnimatedPanel({
  children,
  initialHeight,
}: {
  children: ReactNode
  initialHeight?: number
}) {
  return (
    <motion.div
      animate={{ height: "auto", opacity: 1 }}
      className="overflow-hidden"
      initial={{ height: initialHeight ?? 0, opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
    >
      {children}
    </motion.div>
  )
}

function EmptyRow({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-4 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

function firstLine(message: string): string {
  const [line] = message.split("\n")
  return line?.trim() || message.trim() || "(no commit message)"
}

function CommitRow({ commit }: { commit: CommitItem }) {
  const author = commit.authorLogin ?? commit.authorName ?? "Unknown author"
  const hasChanges = commit.additions != null || commit.deletions != null

  return (
    <li className="flex gap-3 px-4 py-2.5">
      <Avatar name={author} src={commit.avatarUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <a
            className="line-clamp-1 text-sm hover:underline"
            href={commit.url}
            rel="noreferrer"
            target="_blank"
            title={commit.message}
          >
            {firstLine(commit.message)}
          </a>
          <time
            className="shrink-0 text-xs text-muted-foreground"
            dateTime={commit.date}
            title={new Date(commit.date).toLocaleString()}
          >
            {formatRelative(commit.date)}
          </time>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className="max-w-48 truncate">{author}</span>
          <a
            className="font-mono text-[11px] hover:text-foreground"
            href={commit.url}
            rel="noreferrer"
            target="_blank"
          >
            {commit.shortSha || commit.sha.slice(0, 7)}
          </a>
          {hasChanges ? (
            <span className="tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400">
                +{formatNumber(commit.additions ?? 0)}
              </span>{" "}
              <span className="text-destructive dark:text-red-400">
                −{formatNumber(commit.deletions ?? 0)}
              </span>
            </span>
          ) : null}
        </div>
      </div>
    </li>
  )
}

function PullStateIcon({ pull }: { pull: PullItem }) {
  const merged = pull.merged || pull.state === "merged"
  if (merged) {
    return (
      <GitMerge
        aria-label="Merged"
        className="size-4 shrink-0 text-purple-600 dark:text-purple-400"
      />
    )
  }
  if (pull.state === "closed") {
    return (
      <GitPullRequestClosed
        aria-label="Closed"
        className="size-4 shrink-0 text-destructive dark:text-red-400"
      />
    )
  }
  return (
    <GitPullRequestArrow
      aria-label="Open"
      className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
    />
  )
}

function PullRow({ pull }: { pull: PullItem }) {
  const author = pull.authorLogin ?? "ghost"
  const hasChanges =
    pull.additions != null || pull.deletions != null || pull.changedFiles != null

  return (
    <li className="flex gap-3 px-4 py-2.5">
      <Avatar className="mt-0.5" name={author} src={pull.avatarUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-1.5">
            <PullStateIcon pull={pull} />
            <a
              className="line-clamp-1 text-sm hover:underline"
              href={pull.url}
              rel="noreferrer"
              target="_blank"
            >
              {pull.title}
            </a>
          </div>
          {hasChanges ? (
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              +{formatNumber(pull.additions ?? 0)} −
              {formatNumber(pull.deletions ?? 0)}
              {pull.changedFiles != null
                ? ` · ${formatNumber(pull.changedFiles)} files`
                : ""}
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-5.5 text-xs text-muted-foreground">
          <span>#{pull.number}</span>
          <span className="max-w-40 truncate">by {author}</span>
          <time dateTime={pull.createdAt}>
            {formatRelative(pull.createdAt)}
          </time>
          {pull.draft ? (
            <Badge className="h-4 px-1 text-[10px]" variant="secondary">
              Draft
            </Badge>
          ) : null}
          {pull.labels.slice(0, 3).map((label) => (
            <Badge
              className="h-4 px-1 text-[10px] font-normal"
              key={label}
              variant="outline"
            >
              {label}
            </Badge>
          ))}
          {pull.comments > 0 ? (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare aria-hidden="true" className="size-3" />
              {formatNumber(pull.comments)}
            </span>
          ) : null}
        </div>
      </div>
    </li>
  )
}

function IssueRow({ issue }: { issue: IssueItem }) {
  const author = issue.authorLogin ?? "ghost"
  const isOpen = issue.state === "open"

  return (
    <li className="flex gap-3 px-4 py-2.5">
      <Avatar className="mt-0.5" name={author} src={issue.avatarUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-start gap-1.5">
          <CircleDot
            aria-label={isOpen ? "Open" : "Closed"}
            className={cn(
              "mt-0.5 size-4 shrink-0",
              isOpen
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-purple-600 dark:text-purple-400"
            )}
          />
          <a
            className="line-clamp-1 text-sm hover:underline"
            href={issue.url}
            rel="noreferrer"
            target="_blank"
          >
            {issue.title}
          </a>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-5.5 text-xs text-muted-foreground">
          <span>#{issue.number}</span>
          <span className="max-w-40 truncate">by {author}</span>
          <time dateTime={issue.createdAt}>
            {formatRelative(issue.createdAt)}
          </time>
          {issue.labels.slice(0, 3).map((label) => (
            <Badge
              className="h-4 px-1 text-[10px] font-normal"
              key={label}
              variant="outline"
            >
              {label}
            </Badge>
          ))}
          {issue.comments > 0 ? (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare aria-hidden="true" className="size-3" />
              {formatNumber(issue.comments)}
            </span>
          ) : null}
        </div>
      </div>
    </li>
  )
}

function ReleaseRow({ release }: { release: ReleaseItem }) {
  return (
    <li className="flex gap-3 px-4 py-3">
      <Tag
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <a
            className="text-sm font-medium hover:underline"
            href={release.url}
            rel="noreferrer"
            target="_blank"
          >
            {release.name || release.tag}
          </a>
          {release.name && release.name !== release.tag ? (
            <span className="font-mono text-xs text-muted-foreground">
              {release.tag}
            </span>
          ) : null}
          {release.prerelease ? (
            <Badge className="h-4 px-1 text-[10px]" variant="secondary">
              Pre-release
            </Badge>
          ) : null}
          {release.draft ? (
            <Badge className="h-4 px-1 text-[10px]" variant="secondary">
              Draft
            </Badge>
          ) : null}
          <time className="ml-auto text-xs text-muted-foreground">
            {release.publishedAt
              ? formatRelative(release.publishedAt)
              : "unpublished"}
          </time>
        </div>
        {release.body ? (
          <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
            {release.body}
          </p>
        ) : null}
      </div>
    </li>
  )
}

function ContributorRow({
  contributor,
  index,
}: {
  contributor: Contributor
  index: number
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {index + 1}
      </span>
      <Avatar name={contributor.login} src={contributor.avatarUrl} />
      <a
        className="min-w-0 flex-1 truncate text-sm hover:underline"
        href={contributor.url}
        rel="noreferrer"
        target="_blank"
      >
        {contributor.login}
      </a>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
        {formatNumber(contributor.contributions)} commits
      </span>
    </li>
  )
}

export function RepoLists({ report }: { report: RepoReport }) {
  const tabs = [
    { value: "commits", label: "Commits", count: report.commits.length },
    { value: "pulls", label: "Pull requests", count: report.pulls.length },
    { value: "issues", label: "Issues", count: report.issues.length },
    {
      value: "releases",
      label: "Releases",
      count: report.releases.length,
    },
    {
      value: "contributors",
      label: "Contributors",
      count: report.contributors.length,
    },
  ]

  const [activeTab, setActiveTab] = useState("commits")
  const contentRef = useRef<HTMLDivElement>(null)
  const prevHeightRef = useRef<number | undefined>(undefined)
  const listWrapRef = useRef<HTMLDivElement>(null)
  const [indicator, setIndicator] = useState({ x: 0, width: 0 })

  // Single sliding indicator measured from the active trigger: animates
  // x/width between tabs and never flashes on the destination tab first.
  useLayoutEffect(() => {
    const measure = () => {
      const root = listWrapRef.current
      if (!root) return
      const triggers =
        root.querySelectorAll<HTMLElement>('[data-slot="tabs-trigger"]')
      const idx = tabs.findIndex((t) => t.value === activeTab)
      const el = triggers[idx]
      if (!el) return
      setIndicator((prev) =>
        prev.x === el.offsetLeft && prev.width === el.offsetWidth
          ? prev
          : { x: el.offsetLeft, width: el.offsetWidth }
      )
    }
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [activeTab, tabs])

  // Measure the outgoing panel first so the incoming one animates from its
  // height instead of collapsing to 0 (which yanks scroll position), and
  // restore scrollY if layout shift still moves the page during animation.
  const handleTabChange = (value: string) => {
    const y = window.scrollY
    prevHeightRef.current = contentRef.current?.offsetHeight
    setActiveTab(value)
    const start = performance.now()
    const restore = () => {
      if (Math.abs(window.scrollY - y) > 2) {
        window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior })
      }
      if (performance.now() - start < 450) requestAnimationFrame(restore)
    }
    requestAnimationFrame(restore)
  }

  return (
    <div className="pt-1">
      <Tabs onValueChange={handleTabChange} value={activeTab}>
        <div className="relative px-4" ref={listWrapRef}>
          <TabsList
            className="w-full justify-start overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            variant="line"
          >
            {tabs.map((tab) => (
              <TabsTrigger
                className="relative focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-0"
                key={tab.value}
                value={tab.value}
              >
                {tab.label}
                <CountBadge value={tab.count} />
              </TabsTrigger>
            ))}
          </TabsList>
          <motion.span
            aria-hidden="true"
            animate={{ width: indicator.width, x: indicator.x }}
            className="absolute bottom-[2px] left-0 h-[1.5px] bg-primary"
            initial={false}
            transition={{ type: "spring", stiffness: 500, damping: 40 }}
          />
        </div>

        <div ref={contentRef}>
        <TabsContent className="mt-0" value="commits">
          <AnimatedPanel initialHeight={prevHeightRef.current}>
            <FadeScroll>
            {report.commits.length === 0 ? (
              <EmptyRow>No commits available.</EmptyRow>
            ) : (
              report.commits.map((commit) => (
                <CommitRow commit={commit} key={commit.sha} />
              ))
            )}
            </FadeScroll>
          </AnimatedPanel>
        </TabsContent>

        <TabsContent className="mt-0" value="pulls">
          <AnimatedPanel initialHeight={prevHeightRef.current}>
            <FadeScroll>
            {report.pulls.length === 0 ? (
              <EmptyRow>No recent pull requests.</EmptyRow>
            ) : (
              report.pulls.map((pull) => (
                <PullRow key={pull.number} pull={pull} />
              ))
            )}
            </FadeScroll>
          </AnimatedPanel>
        </TabsContent>

        <TabsContent className="mt-0" value="issues">
          <AnimatedPanel initialHeight={prevHeightRef.current}>
            <FadeScroll>
            {report.issues.length === 0 ? (
              <EmptyRow>No recent issues.</EmptyRow>
            ) : (
              report.issues.map((issue) => (
                <IssueRow issue={issue} key={issue.number} />
              ))
            )}
            </FadeScroll>
          </AnimatedPanel>
        </TabsContent>

        <TabsContent className="mt-0" value="releases">
          <AnimatedPanel initialHeight={prevHeightRef.current}>
            <FadeScroll>
            {report.releases.length === 0 ? (
              <EmptyRow>No releases published.</EmptyRow>
            ) : (
              report.releases.map((release) => (
                <ReleaseRow
                  key={`${release.tag}-${release.publishedAt ?? ""}`}
                  release={release}
                />
              ))
            )}
            </FadeScroll>
          </AnimatedPanel>
        </TabsContent>

        <TabsContent className="mt-0" value="contributors">
          <AnimatedPanel initialHeight={prevHeightRef.current}>
            <FadeScroll>
            {report.contributors.length === 0 ? (
              <EmptyRow>No contributor data.</EmptyRow>
            ) : (
              report.contributors.map((contributor, index) => (
                <ContributorRow
                  contributor={contributor}
                  index={index}
                  key={contributor.login}
                />
              ))
            )}
            </FadeScroll>
          </AnimatedPanel>
        </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}