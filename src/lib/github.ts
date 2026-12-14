import { daysBetween, scoreLiveliness } from "./liveliness"
import type {
  BranchCommit,
  BranchLane,
  CommitItem,
  Contributor,
  DailyPoint,
  IssueItem,
  LanguageSlice,
  MonthlyPoint,
  PullItem,
  ReleaseItem,
  RepoMeta,
  RepoRef,
  RepoReport,
  StarPoint,
  WeeklyPoint,
} from "./types"

const GITHUB_API_BASE = "https://api.github.com"
const MS_PER_DAY = 86_400_000

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  Go: "#00ADD8",
  Rust: "#dea584",
  Java: "#b07219",
  "C++": "#f34b7d",
  C: "#555555",
  Ruby: "#701516",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Shell: "#89e051",
  Vue: "#41b883",
}

const FALLBACK_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#ef4444",
]

export class GitHubApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "GitHubApiError"
    this.status = status
  }
}

export class RepoNotFoundError extends GitHubApiError {
  constructor(fullName: string) {
    super(404, `Repository "${fullName}" was not found on GitHub.`)
    this.name = "RepoNotFoundError"
  }
}

export class RateLimitError extends GitHubApiError {
  resetAt: Date | null

  constructor(message: string, resetAt: Date | null) {
    super(403, message)
    this.name = "RateLimitError"
    this.resetAt = resetAt
  }
}

// Raw GitHub API response shapes (local, not exported)
interface RawRepo {
  full_name: string
  name: string
  owner: {
    login: string
    avatar_url: string
    type: string
  }
  description: string | null
  homepage: string | null
  language: string | null
  license: { spdx_id?: string | null; name?: string | null } | null
  topics?: string[]
  html_url: string
  stargazers_count: number
  forks_count: number
  subscribers_count?: number
  watchers_count: number
  open_issues_count: number
  size: number
  created_at: string
  pushed_at: string
  updated_at: string
  default_branch: string
  archived: boolean
  disabled: boolean
  fork: boolean
  parent?: { full_name: string } | null
  visibility?: string
}

interface RawRelease {
  tag_name: string
  name: string | null
  published_at: string | null
  prerelease: boolean
  draft: boolean
  html_url: string
  body: string | null
  author: { login: string } | null
}

interface RawContributor {
  login?: string
  avatar_url?: string
  contributions: number
  html_url?: string
  type?: string
}

interface RawCommit {
  sha: string
  html_url: string
  commit: {
    message: string
    author: { name: string | null; date: string } | null
    committer: { date: string } | null
  }
  author: { login: string; avatar_url: string } | null
  parents?: Array<{ sha: string }>
}

interface RawBranch {
  name: string
  commit?: { sha: string }
  protected?: boolean
}

interface RawPull {
  number: number
  title: string
  state: "open" | "closed"
  draft?: boolean
  user: { login: string; avatar_url: string } | null
  created_at: string
  updated_at: string
  closed_at: string | null
  merged_at: string | null
  html_url: string
  labels: Array<{ name?: string } | string>
  comments?: number
  head?: { ref?: string; sha?: string } | null
  base?: { ref?: string } | null
}

interface RawIssue {
  number: number
  title: string
  state: "open" | "closed"
  user: { login: string; avatar_url: string } | null
  created_at: string
  updated_at: string
  closed_at: string | null
  html_url: string
  labels: Array<{ name?: string } | string>
  comments: number
  pull_request?: unknown
}

interface RawCommitActivity {
  days: number[]
  total: number
  week: number
}

type RawCodeFrequency = [number, number, number]

interface RawSearchResponse {
  total_count: number
}

interface RawStargazer {
  starred_at: string
  user: { login: string } | null
}

const VALID_SEGMENT = /^[A-Za-z0-9._-]+$/

/**
 * Parses a repository reference from "owner/repo", "github.com/owner/repo",
 * or a full GitHub URL (with optional trailing .git, slash, or extra path segments).
 */
export function parseRepoInput(input: string): RepoRef | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  let pathPart = trimmed

  if (/^git@github\.com:/i.test(trimmed)) {
    pathPart = trimmed.replace(/^git@github\.com:/i, "")
  } else if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      const host = parsed.hostname.toLowerCase()
      if (host !== "github.com" && host !== "www.github.com") {
        return null
      }
      pathPart = parsed.pathname
    } catch {
      return null
    }
  } else if (/^(www\.)?github\.com\//i.test(trimmed)) {
    try {
      const parsed = new URL(`https://${trimmed}`)
      pathPart = parsed.pathname
    } catch {
      return null
    }
  } else if (trimmed.includes("://")) {
    return null
  }

  const segments = pathPart
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter(Boolean)

  if (segments.length < 2) return null

  const owner = segments[0]
  const repo = segments[1].replace(/\.git$/i, "")

  if (
    !owner ||
    !repo ||
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".." ||
    !VALID_SEGMENT.test(owner) ||
    !VALID_SEGMENT.test(repo)
  ) {
    return null
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
  }
}

function parseRateLimitReset(res: Response): Date | null {
  const raw = res.headers.get("x-ratelimit-reset")
  if (!raw) return null
  const seconds = Number(raw)
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return new Date(seconds * 1000)
}

function buildHeaders(token?: string, accept = "application/vnd.github.v3+json"): HeadersInit {
  const headers: Record<string, string> = { Accept: accept }
  const cleanToken = token?.trim()
  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`
  }
  return headers
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string }
    if (data?.message) return data.message
  } catch {
    // ignore JSON parse failure
  }
  return res.statusText || `HTTP ${res.status}`
}

async function fetchJson<T>(
  path: string,
  opts?: { token?: string; signal?: AbortSignal; accept?: string }
): Promise<{ status: number; data: T | null; headers: Headers }> {
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: buildHeaders(opts?.token, opts?.accept),
    signal: opts?.signal,
  })

  if (res.status === 202 || res.status === 204) {
    return { status: res.status, data: null, headers: res.headers }
  }

  if (!res.ok) {
    const msg = await readErrorMessage(res)
    if (res.status === 404) {
      throw new GitHubApiError(404, msg)
    }
    const remaining = res.headers.get("x-ratelimit-remaining")
    if (
      (res.status === 403 || res.status === 429) &&
      (remaining === "0" || /rate limit/i.test(msg))
    ) {
      throw new RateLimitError(msg, parseRateLimitReset(res))
    }
    throw new GitHubApiError(res.status, msg)
  }

  const data = (await res.json()) as T
  return { status: res.status, data, headers: res.headers }
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError"
}

function parseLastPageFromLink(linkHeader: string | null): number | null {
  if (!linkHeader) return null
  const match = linkHeader.match(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/)
  if (!match) return null
  const num = Number(match[1])
  return Number.isFinite(num) && num > 0 ? num : null
}

function normalizeHomepageUrl(url: string | null): string | null {
  if (!url) return null
  const trimmed = url.trim()
  if (!trimmed) return null
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`
  try {
    const parsed = new URL(withScheme)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

/**
 * Probes whether a project homepage is reachable from the browser.
 * Note: uses `mode: "no-cors"` so HTTP status codes cannot be read — only
 * network reachability (resolves -> true, rejects/times out -> false).
 */
export async function probeWebsite(
  url: string | null,
  signal?: AbortSignal
): Promise<boolean | null> {
  const normalized = normalizeHomepageUrl(url)
  if (!normalized) return null
  if (signal?.aborted) return false

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 4000)

  const onExternalAbort = () => controller.abort()
  signal?.addEventListener("abort", onExternalAbort, { once: true })

  try {
    await fetch(normalized, {
      mode: "no-cors",
      signal: controller.signal,
    })
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener("abort", onExternalAbort)
  }
}

function mapLanguages(raw: Record<string, number> | null): LanguageSlice[] {
  if (!raw) return []
  const entries = Object.entries(raw).filter(([, bytes]) => bytes > 0)
  const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0)
  if (total === 0) return []

  entries.sort((a, b) => b[1] - a[1])

  let fallbackIdx = 0
  return entries.map(([name, bytes]) => {
    const color =
      LANGUAGE_COLORS[name] ??
      FALLBACK_COLORS[fallbackIdx++ % FALLBACK_COLORS.length]
    return {
      name,
      bytes,
      percent: Math.round((bytes / total) * 1000) / 10,
      color,
    }
  })
}

function extractLabels(
  labels: Array<{ name?: string } | string> | undefined
): string[] {
  if (!labels) return []
  return labels
    .map((l) => (typeof l === "string" ? l : l.name ?? ""))
    .filter(Boolean)
}

function buildStarGrowth(
  starredDates: string[],
  createdAt: string,
  totalStars: number,
  sampled: boolean
): StarPoint[] {
  if (starredDates.length === 0) return []

  const monthCounts = new Map<string, number>()
  for (const iso of starredDates) {
    const ym = iso.slice(0, 7)
    if (ym.length === 7) {
      monthCounts.set(ym, (monthCounts.get(ym) ?? 0) + 1)
    }
  }
  if (monthCounts.size === 0) return []

  const sortedMonths = Array.from(monthCounts.keys()).sort()
  const firstMonth = sortedMonths[0]
  const lastMonth = sortedMonths[sortedMonths.length - 1]
  const scale = sampled && starredDates.length > 0 ? totalStars / starredDates.length : 1

  const points: StarPoint[] = [
    { date: createdAt.slice(0, 10), cumulative: 0 },
  ]

  let [year, month] = firstMonth.split("-").map(Number)
  const [endYear, endMonth] = lastMonth.split("-").map(Number)
  let running = 0

  while (year < endYear || (year === endYear && month <= endMonth)) {
    const ym = `${year}-${String(month).padStart(2, "0")}`
    running += monthCounts.get(ym) ?? 0
    const monthEnd = new Date(Date.UTC(year, month, 0))
      .toISOString()
      .slice(0, 10)
    const cumulative = sampled ? Math.round(running * scale) : running

    if (monthEnd > points[0].date) {
      points.push({ date: monthEnd, cumulative })
    }

    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }

  return points.length >= 2 ? points : []
}

function buildMonthlySeries(
  now: Date,
  weekly: WeeklyPoint[],
  commits: CommitItem[],
  pulls: PullItem[],
  issues: IssueItem[],
  releases: ReleaseItem[],
  starGrowth: StarPoint[]
): MonthlyPoint[] {
  const months: MonthlyPoint[] = []
  const monthIndex = new Map<string, MonthlyPoint>()

  const currentYear = now.getUTCFullYear()
  const currentMonth = now.getUTCMonth() // 0-indexed

  for (let offset = 23; offset >= 0; offset--) {
    const d = new Date(Date.UTC(currentYear, currentMonth - offset, 1))
    const isoMonth = d.toISOString().slice(0, 10)
    const ym = isoMonth.slice(0, 7)
    const point: MonthlyPoint = {
      month: isoMonth,
      commits: 0,
      prOpened: 0,
      prMerged: 0,
      issuesOpened: 0,
      issuesClosed: 0,
      releases: 0,
      starsCumulative: null,
    }
    months.push(point)
    monthIndex.set(ym, point)
  }

  // Commits: use weekly commit_activity for months covered by weekly data,
  // and fall back to sampled commits for older months.
  const weeklyMonths = new Set<string>()
  if (weekly.length > 0) {
    for (const w of weekly) {
      const ym = w.weekStart.slice(0, 7)
      weeklyMonths.add(ym)
      const pt = monthIndex.get(ym)
      if (pt) {
        pt.commits += w.commits
      }
    }
  }

  for (const c of commits) {
    const ym = c.date.slice(0, 7)
    if (!weeklyMonths.has(ym)) {
      const pt = monthIndex.get(ym)
      if (pt) pt.commits += 1
    }
  }

  for (const p of pulls) {
    const openPt = monthIndex.get(p.createdAt.slice(0, 7))
    if (openPt) openPt.prOpened += 1
    if (p.mergedAt) {
      const mergedPt = monthIndex.get(p.mergedAt.slice(0, 7))
      if (mergedPt) mergedPt.prMerged += 1
    }
  }

  for (const issue of issues) {
    const openPt = monthIndex.get(issue.createdAt.slice(0, 7))
    if (openPt) openPt.issuesOpened += 1
    if (issue.closedAt) {
      const closedPt = monthIndex.get(issue.closedAt.slice(0, 7))
      if (closedPt) closedPt.issuesClosed += 1
    }
  }

  for (const rel of releases) {
    if (rel.publishedAt) {
      const relPt = monthIndex.get(rel.publishedAt.slice(0, 7))
      if (relPt) relPt.releases += 1
    }
  }

  if (starGrowth.length > 0) {
    const starByMonth = new Map<string, number>()
    for (const sp of starGrowth) {
      starByMonth.set(sp.date.slice(0, 7), sp.cumulative)
    }
    const lastGrowth = starGrowth[starGrowth.length - 1]
    const lastGrowthYm = lastGrowth.date.slice(0, 7)
    const firstGrowthYm = starGrowth[0].date.slice(0, 7)

    let carry: number | null = null
    for (const m of months) {
      const ym = m.month.slice(0, 7)
      if (starByMonth.has(ym)) {
        carry = starByMonth.get(ym)!
        m.starsCumulative = carry
      } else if (ym > lastGrowthYm) {
        m.starsCumulative = lastGrowth.cumulative
      } else if (ym >= firstGrowthYm && carry !== null) {
        m.starsCumulative = carry
      }
    }
  }

  return months
}

function buildDailySeries(
  now: Date,
  commits: CommitItem[],
  weeklyDayCounts?: Map<string, number[]>
): DailyPoint[] {
  const countsByDay = new Map<string, number>()
  for (const c of commits) {
    const day = c.date.slice(0, 10)
    countsByDay.set(day, (countsByDay.get(day) ?? 0) + 1)
  }

  // GitHub's commit_activity stats carry exact per-day counts (days[7],
  // Sunday-first) for the last 52 weeks. Prefer those over the sampled
  // commit list, which only reaches back ~200 commits and would otherwise
  // make older months look empty. Sampled commits remain the fallback for
  // weeks the stats endpoint has not computed yet (HTTP 202).
  const sundayKey = (d: Date): string => {
    const day = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
    )
    day.setUTCDate(day.getUTCDate() - day.getUTCDay())
    return day.toISOString().slice(0, 10)
  }

  const days: DailyPoint[] = []
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  )
  for (let offset = 364; offset >= 0; offset--) {
    const dateObj = new Date(todayUtc - offset * MS_PER_DAY)
    const date = dateObj.toISOString().slice(0, 10)
    const exactWeek = weeklyDayCounts?.get(sundayKey(dateObj))
    const exact = exactWeek?.[dateObj.getUTCDay()]
    days.push({ date, count: exact ?? countsByDay.get(date) ?? 0 })
  }
  return days
}

async function fetchStargazers(
  fullName: string,
  totalStars: number,
  opts?: { token?: string; signal?: AbortSignal }
): Promise<{ dates: string[]; sampled: boolean; warning?: string }> {
  if (totalStars <= 0) {
    return { dates: [], sampled: false }
  }

  const totalPagesNeeded = Math.ceil(totalStars / 100)
  const sampled = totalStars > 2000
  const maxPages = sampled ? Math.min(5, totalPagesNeeded) : totalPagesNeeded
  const dates: string[] = []
  let needsAuth = false

  for (let start = 1; start <= maxPages; start += 5) {
    const batch: Promise<{ data: RawStargazer[] | null }>[] = []
    for (let page = start; page < start + 5 && page <= maxPages; page++) {
      batch.push(
        fetchJson<RawStargazer[]>(
          `/repos/${fullName}/stargazers?per_page=100&page=${page}`,
          {
            token: opts?.token,
            signal: opts?.signal,
            accept: "application/vnd.github.star+json",
          }
        )
      )
    }

    const results = await Promise.allSettled(batch)
    for (const r of results) {
      if (r.status === "fulfilled" && r.value.data) {
        for (const item of r.value.data) {
          if (item.starred_at) dates.push(item.starred_at)
        }
      } else if (r.status === "rejected") {
        if (isAbortError(r.reason)) throw r.reason
        // GitHub requires authentication for stargazer timestamps.
        if (r.reason instanceof GitHubApiError && r.reason.status === 401) {
          needsAuth = true
        }
      }
    }
  }

  if (dates.length === 0) {
    return {
      dates: [],
      sampled,
      warning: needsAuth
        ? "Star growth unavailable without a GitHub token — GitHub requires authentication for stargazer timestamps (add a token above to enable it)"
        : "Stargazer timeline could not be loaded",
    }
  }

  return { dates, sampled }
}

// --- Local response cache -------------------------------------------------
// GitHub's unauthenticated budget is 60 core + 10 search requests/hour per IP,
// and one report costs ~20. Caching the assembled report in localStorage for
// 10 minutes makes repeat views (back button, re-search, remount) free.
// Tradeoff: data can be up to TTL stale; key includes auth state because an
// unauthenticated report lacks star-growth timestamps a token would unlock.
const REPORT_CACHE_PREFIX = "liveliness:report:v14:"
const REPORT_CACHE_TTL_MS = 10 * 60 * 1000

function reportCacheKey(ref: RepoRef, hasToken: boolean): string {
  return `${REPORT_CACHE_PREFIX}${hasToken ? "auth:" : "anon:"}${ref.fullName.toLowerCase()}`
}

function readCachedReport(key: string): RepoReport | null {
  try {
    if (typeof localStorage === "undefined") return null
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { expiresAt: number; report: RepoReport }
    if (!parsed.report || Date.now() > parsed.expiresAt) return null
    return parsed.report
  } catch {
    return null
  }
}

function writeCachedReport(key: string, report: RepoReport): void {
  try {
    if (typeof localStorage === "undefined") return
    localStorage.setItem(
      key,
      JSON.stringify({ expiresAt: Date.now() + REPORT_CACHE_TTL_MS, report })
    )
  } catch {
    // Quota / private mode — caching is best-effort only.
  }
}

/**
 * Fetches repository metadata, recent activity, stats, stargazers, and liveliness score.
 * Results are cached in localStorage for 10 minutes (see REPORT_CACHE_TTL_MS).
 */
export async function fetchRepoReport(
  ref: RepoRef,
  opts?: { token?: string; signal?: AbortSignal }
): Promise<RepoReport> {
  const now = new Date()
  const warnings: string[] = []
  const cacheKey = reportCacheKey(ref, Boolean(opts?.token))
  const cached = readCachedReport(cacheKey)
  if (cached && !opts?.signal?.aborted) return cached

  // 1. Core repository metadata (throws RepoNotFoundError / RateLimitError / GitHubApiError)
  let rawRepo: RawRepo
  try {
    const res = await fetchJson<RawRepo>(`/repos/${ref.owner}/${ref.repo}`, opts)
    if (!res.data) {
      throw new GitHubApiError(500, "Empty response for repository metadata")
    }
    rawRepo = res.data
  } catch (err) {
    if (err instanceof GitHubApiError && err.status === 404) {
      throw new RepoNotFoundError(ref.fullName)
    }
    throw err
  }

  const canonicalFullName = rawRepo.full_name || ref.fullName

  // 2. Secondary endpoints + website probe in parallel
  const searchQuery = (q: string) =>
    fetchJson<RawSearchResponse>(
      `/search/issues?q=${encodeURIComponent(q)}&per_page=1`,
      opts
    )

  // Pulls/issues are fetched as separate open and closed samples. A single
  // state=all list sorted by "updated" is dominated by open items (CI
  // pushes keep them at the top), so closed/merged history — and with it
  // the monthly closed/merged counts — gets crowded out entirely.
  const fetchPages = async <T extends { number: number }>(
    paths: string[]
  ) => {
    const settled = await Promise.allSettled(
      paths.map((path) => fetchJson<T[]>(path, opts))
    )
    const seen = new Set<number>()
    const data: T[] = []
    let status = 200
    let headers = settled[0].status === "fulfilled" ? settled[0].value.headers : new Headers()
    for (const result of settled) {
      if (result.status !== "fulfilled") continue
      if (headers === undefined) headers = result.value.headers
      for (const item of result.value.data ?? []) {
        if (seen.has(item.number)) continue
        seen.add(item.number)
        data.push(item)
      }
    }
    if (settled[0].status === "fulfilled") status = settled[0].value.status
    if (data.length === 0 && settled.every((r) => r.status === "rejected")) {
      throw settled[0].status === "rejected" ? settled[0].reason : new Error("fetch failed")
    }
    data.sort((a, b) =>
      String((b as { updated_at?: string }).updated_at ?? "").localeCompare(
        String((a as { updated_at?: string }).updated_at ?? "")
      )
    )
    return { status, data, headers }
  }

  const [
    languagesRes,
    releasesRes,
    contributorsRes,
    commitsP1Res,
    pullsRes,
    issuesRes,
    commitActivityRes,
    codeFreqRes,
    openPrSearchRes,
    openIssueSearchRes,
    stargazersRes,
    branchesRes,
    websiteRes,
  ] = await Promise.allSettled([
    fetchJson<Record<string, number>>(
      `/repos/${canonicalFullName}/languages`,
      opts
    ),
    fetchJson<RawRelease[]>(
      `/repos/${canonicalFullName}/releases?per_page=30`,
      opts
    ),
    fetchJson<RawContributor[]>(
      `/repos/${canonicalFullName}/contributors?per_page=30&anon=false`,
      opts
    ),
    fetchJson<RawCommit[]>(
      `/repos/${canonicalFullName}/commits?per_page=100&page=1`,
      opts
    ),
    fetchPages<RawPull>([
      `/repos/${canonicalFullName}/pulls?state=open&sort=updated&direction=desc&per_page=100&page=1`,
      `/repos/${canonicalFullName}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=1`,
      `/repos/${canonicalFullName}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=2`,
    ]),
    fetchPages<RawIssue>([
      `/repos/${canonicalFullName}/issues?state=open&sort=updated&direction=desc&per_page=100&page=1`,
      `/repos/${canonicalFullName}/issues?state=closed&sort=updated&direction=desc&per_page=100&page=1`,
      `/repos/${canonicalFullName}/issues?state=closed&sort=updated&direction=desc&per_page=100&page=2`,
    ]),
    fetchJson<RawCommitActivity[]>(
      `/repos/${canonicalFullName}/stats/commit_activity`,
      opts
    ),
    fetchJson<RawCodeFrequency[]>(
      `/repos/${canonicalFullName}/stats/code_frequency`,
      opts
    ),
    // Only the two strip-critical search totals go in this first batch;
    // quarterly history queries run later and get the rest of the search
    // budget (10/min unauthenticated, 30/min with a token).
    searchQuery(`repo:${canonicalFullName} is:pr is:open`),
    searchQuery(`repo:${canonicalFullName} is:issue is:open`),
    // GitHub requires authentication for stargazer timestamps (401 otherwise),
    // so unauthenticated reports skip these calls entirely and save quota.
    opts?.token
      ? fetchStargazers(canonicalFullName, rawRepo.stargazers_count, opts)
      : Promise.resolve({
          dates: [] as string[],
          sampled: false,
          warning:
            "Star growth unavailable without a GitHub token — GitHub requires authentication for stargazer timestamps (add a token above to enable it)",
        }),
    fetchJson<RawBranch[]>(
      `/repos/${canonicalFullName}/branches?per_page=100`,
      opts
    ),
    probeWebsite(rawRepo.homepage, opts?.signal),
  ])

  if (opts?.signal?.aborted) {
    throw new DOMException("Aborted", "AbortError")
  }

  // Languages
  let languages: LanguageSlice[] = []
  if (languagesRes.status === "fulfilled") {
    languages = mapLanguages(languagesRes.value.data)
  } else {
    warnings.push("Failed to load language breakdown")
  }

  // Releases + exact total count via Link header if >=30
  let releases: ReleaseItem[] = []
  let totalReleasesCount = 0
  if (releasesRes.status === "fulfilled" && releasesRes.value.data) {
    releases = releasesRes.value.data.map((r) => ({
      tag: r.tag_name,
      name: r.name,
      publishedAt: r.published_at,
      prerelease: r.prerelease,
      draft: r.draft,
      url: r.html_url,
      body: r.body,
      authorLogin: r.author?.login ?? null,
    }))
    totalReleasesCount = releases.length
    if (releases.length === 30) {
      try {
        const countRes = await fetchJson<RawRelease[]>(
          `/repos/${canonicalFullName}/releases?per_page=1`,
          opts
        )
        const lastPage = parseLastPageFromLink(countRes.headers.get("link"))
        if (lastPage !== null) {
          totalReleasesCount = lastPage
        }
      } catch (err) {
        if (isAbortError(err)) throw err
      }
    }
  } else if (releasesRes.status === "rejected") {
    warnings.push("Failed to load releases")
  }

  // Contributors
  let contributors: Contributor[] = []
  if (contributorsRes.status === "fulfilled" && contributorsRes.value.data) {
    contributors = contributorsRes.value.data
      .filter((c): c is RawContributor & { login: string } => Boolean(c.login))
      .map((c) => ({
        login: c.login,
        avatarUrl: c.avatar_url ?? "",
        contributions: c.contributions,
        url: c.html_url ?? `https://github.com/${c.login}`,
        type: c.type ?? "User",
      }))
    if (contributors.length === 30) {
      warnings.push("Contributor list capped at 30 in this view")
    }
  } else if (contributorsRes.status === "rejected") {
    warnings.push("Failed to load contributors")
  }

  // Commits (up to 2 pages = 200)
  const rawCommits: RawCommit[] = []
  if (commitsP1Res.status === "fulfilled" && commitsP1Res.value.data) {
    rawCommits.push(...commitsP1Res.value.data)
    if (commitsP1Res.value.data.length === 100) {
      try {
        const p2Res = await fetchJson<RawCommit[]>(
          `/repos/${canonicalFullName}/commits?per_page=100&page=2`,
          opts
        )
        if (p2Res.data) {
          rawCommits.push(...p2Res.data)
        }
      } catch (err) {
        if (isAbortError(err)) throw err
        warnings.push("Failed to load second page of recent commits")
      }
    }
  } else if (commitsP1Res.status === "rejected") {
    const err = commitsP1Res.reason
    // 409 Conflict indicates an empty repository with no commits
    if (!(err instanceof GitHubApiError && err.status === 409)) {
      warnings.push("Failed to load recent commits")
    }
  }

  const commits: CommitItem[] = rawCommits.map((c) => {
    const firstLine = (c.commit.message || "").split(/\r?\n/, 1)[0] ?? ""
    const date =
      c.commit.author?.date ?? c.commit.committer?.date ?? now.toISOString()
    return {
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      message: firstLine,
      authorLogin: c.author?.login ?? null,
      authorName: c.commit.author?.name ?? null,
      avatarUrl: c.author?.avatar_url ?? null,
      date,
      url: c.html_url,
      additions: null,
      deletions: null,
    }
  })

  if (commits.length >= 200) {
    warnings.push(
      "Commit list is sampled from the 200 most recent commits"
    )
  }

  // Pulls
  let pulls: PullItem[] = []
  if (pullsRes.status === "fulfilled" && pullsRes.value.data) {
    pulls = pullsRes.value.data.map((p) => ({
      number: p.number,
      title: p.title,
      state: p.merged_at ? "merged" : p.state === "closed" ? "closed" : "open",
      merged: Boolean(p.merged_at),
      draft: Boolean(p.draft),
      authorLogin: p.user?.login ?? null,
      avatarUrl: p.user?.avatar_url ?? null,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      closedAt: p.closed_at,
      mergedAt: p.merged_at,
      url: p.html_url,
      additions: null,
      deletions: null,
      changedFiles: null,
      labels: extractLabels(p.labels),
      comments: p.comments ?? 0,
      headRef: p.head?.ref ?? null,
      headSha: p.head?.sha ?? null,
      baseRef: p.base?.ref ?? null,
    }))
  } else if (pullsRes.status === "rejected") {
    warnings.push("Failed to load pull requests")
  }

  // Issues (exclude PRs)
  let issues: IssueItem[] = []
  if (issuesRes.status === "fulfilled" && issuesRes.value.data) {
    issues = issuesRes.value.data
      .filter((item) => !item.pull_request)
      .map((i) => ({
        number: i.number,
        title: i.title,
        state: i.state,
        authorLogin: i.user?.login ?? null,
        avatarUrl: i.user?.avatar_url ?? null,
        createdAt: i.created_at,
        updatedAt: i.updated_at,
        closedAt: i.closed_at,
        url: i.html_url,
        labels: extractLabels(i.labels),
        comments: i.comments,
      }))
  } else if (issuesRes.status === "rejected") {
    warnings.push("Failed to load issues")
  }

  if (pulls.length >= 300 || issues.length >= 300) {
    warnings.push(
      "Monthly PR and issue breakdowns are sampled from recently updated open and closed pull requests and issues"
    )
  }

  // Weekly stats (commit_activity + code_frequency)
  const weeklyMap = new Map<number, WeeklyPoint>()
  const weeklyDayCounts = new Map<string, number[]>()
  let hasCommitActivity = false
  // GitHub computes commit_activity asynchronously: a 202 (empty body)
  // means "not ready yet". Wait briefly and retry once — this is the data
  // behind the accurate last-52-weeks commit series and heatmap.
  let commitActivityData =
    commitActivityRes.status === "fulfilled"
      ? commitActivityRes.value.data
      : null
  if (!commitActivityData && !opts?.signal?.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    try {
      const retry = await fetchJson<RawCommitActivity[]>(
        `/repos/${canonicalFullName}/stats/commit_activity`,
        opts
      )
      if (retry.data) commitActivityData = retry.data
    } catch {
      // Fall through to the unavailable warning below.
    }
  }

  if (Array.isArray(commitActivityData) && commitActivityData.length > 0) {
    hasCommitActivity = true
    for (const entry of commitActivityData) {
      const commitsCount =
        typeof entry.total === "number"
          ? entry.total
          : entry.days.reduce((sum, d) => sum + d, 0)
      weeklyMap.set(entry.week, {
        weekStart: new Date(entry.week * 1000).toISOString().slice(0, 10),
        commits: commitsCount,
        additions: 0,
        deletions: 0,
      })
      if (Array.isArray(entry.days) && entry.days.length === 7) {
        weeklyDayCounts.set(
          new Date(entry.week * 1000).toISOString().slice(0, 10),
          entry.days.map((d) => (typeof d === "number" ? d : 0))
        )
      }
    }
  } else {
    warnings.push(
      "Weekly commit activity stats are unavailable or still being computed by GitHub"
    )
  }

  if (
    codeFreqRes.status === "fulfilled" &&
    Array.isArray(codeFreqRes.value.data) &&
    codeFreqRes.value.data.length > 0
  ) {
    for (const [week, additions, deletions] of codeFreqRes.value.data) {
      const existing = weeklyMap.get(week)
      if (existing) {
        existing.additions = Math.max(0, additions)
        existing.deletions = Math.abs(deletions)
      }
    }
  } else {
    warnings.push(
      "Code frequency stats are unavailable or still being computed by GitHub"
    )
  }

  const weekly = Array.from(weeklyMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, point]) => point)

  // Search counts with graceful fallbacks
  const extractSearchCount = (
    res: PromiseSettledResult<{ data: RawSearchResponse | null }>
  ): number | null =>
    res.status === "fulfilled" && res.value.data
      ? res.value.data.total_count
      : null

  const openPrCount = extractSearchCount(openPrSearchRes)
  const openIssueCount = extractSearchCount(openIssueSearchRes)
  if (openPrCount === null || openIssueCount === null) {
    warnings.push(
      "GitHub Search API quota unavailable for issue/PR totals; using approximations"
    )
  }
  const openPullRequests =
    openPrCount ?? pulls.filter((p) => p.state === "open").length
  const openIssuesOnly =
    openIssueCount ?? Math.max(0, rawRepo.open_issues_count - openPullRequests)

  // Stargazers
  let starGrowth: StarPoint[] = []
  let starGrowthSampled = false
  if (stargazersRes.status === "fulfilled") {
    starGrowthSampled = stargazersRes.value.sampled
    if (stargazersRes.value.warning) {
      warnings.push(stargazersRes.value.warning)
    }
    starGrowth = buildStarGrowth(
      stargazersRes.value.dates,
      rawRepo.created_at,
      rawRepo.stargazers_count,
      starGrowthSampled
    )
  } else {
    warnings.push("Failed to load stargazer growth history")
  }

  const websiteResponds =
    websiteRes.status === "fulfilled" ? websiteRes.value : null

  // Derived dates & liveliness inputs
  const lastCommitAt = commits[0]?.date ?? null
  const publishedReleases = releases
    .filter((r) => !r.draft && r.publishedAt)
    .sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!))
  const lastReleaseAt = publishedReleases[0]?.publishedAt ?? null

  // Maintainer activity: latest merged PR (mergedAt), falling back to latest
  // closed issue (closedAt) as a weak proxy when no merged PRs exist since list
  // endpoints do not include who closed an issue.
  const mergedDates = pulls
    .map((p) => p.mergedAt)
    .filter((d): d is string => Boolean(d))
    .sort((a, b) => Date.parse(b) - Date.parse(a))
  const closedIssueDates = issues
    .map((i) => i.closedAt)
    .filter((d): d is string => Boolean(d))
    .sort((a, b) => Date.parse(b) - Date.parse(a))
  const lastMaintainerAt = mergedDates[0] ?? closedIssueDates[0] ?? null

  const cutoff180Ms = now.getTime() - 180 * MS_PER_DAY
  const recentPulls = pulls.filter(
    (p) => Date.parse(p.updatedAt) >= cutoff180Ms
  )
  const recentIssues = issues.filter(
    (i) => Date.parse(i.updatedAt) >= cutoff180Ms
  )
  const recentItemsConsidered = recentPulls.length + recentIssues.length
  const recentItemsResolved =
    recentPulls.filter((p) => {
      if (p.state !== "closed" && p.state !== "merged") return false
      const resolvedAt = p.mergedAt ?? p.closedAt
      return resolvedAt ? Date.parse(resolvedAt) >= cutoff180Ms : false
    }).length +
    recentIssues.filter((i) => {
      if (i.state !== "closed") return false
      return i.closedAt ? Date.parse(i.closedAt) >= cutoff180Ms : false
    }).length

  const liveliness = scoreLiveliness({
    now,
    pushedAt: rawRepo.pushed_at ?? null,
    lastCommitAt,
    lastReleaseAt,
    lastMaintainerAt,
    archived: rawRepo.archived,
    websiteResponds,
    homepage: rawRepo.homepage || null,
    recentItemsConsidered,
    recentItemsResolved,
    commitsLast52Weeks: hasCommitActivity
      ? weekly.reduce((sum, w) => sum + w.commits, 0)
      : null,
  })

  const meta: RepoMeta = {
    fullName: canonicalFullName,
    ownerLogin: rawRepo.owner.login,
    ownerAvatarUrl: rawRepo.owner.avatar_url,
    ownerType: rawRepo.owner.type,
    description: rawRepo.description,
    homepage: rawRepo.homepage || null,
    language: rawRepo.language,
    license: rawRepo.license?.spdx_id || rawRepo.license?.name || null,
    topics: rawRepo.topics ?? [],
    htmlUrl: rawRepo.html_url,
    stars: rawRepo.stargazers_count,
    forks: rawRepo.forks_count,
    watchers: rawRepo.subscribers_count ?? rawRepo.watchers_count,
    openIssues: rawRepo.open_issues_count,
    sizeKB: rawRepo.size,
    createdAt: rawRepo.created_at,
    pushedAt: rawRepo.pushed_at,
    updatedAt: rawRepo.updated_at,
    defaultBranch: rawRepo.default_branch,
    archived: rawRepo.archived,
    disabled: rawRepo.disabled,
    isFork: rawRepo.fork,
    parentFullName: rawRepo.parent?.full_name ?? null,
    visibility: rawRepo.visibility ?? "public",
  }

  const monthly = buildMonthlySeries(
    now,
    weekly,
    commits,
    pulls,
    issues,
    releases,
    starGrowth
  )

  // Accurate monthly PR/issue totals from the Search API (one query per
  // series per month). List samples alone only reach back a few months on
  // high-velocity repos (200 closed PRs can span weeks), which made older
  // months look empty. Search is a separate rate bucket (10/min
  // unauthenticated, 30/min with a token): run newest-first in small
  // sequential batches, stop at the first rate limit, and fall back to
  // sampled counts for months/series whose query never ran.
  {
    const last12 = monthly.slice(-12)
    type SeriesKey = "prOpened" | "prMerged" | "issuesOpened" | "issuesClosed"
    // Series order matters under the unauthenticated search budget
    // (10/min): issue series are queried for all quarters first so older
    // months get accurate totals even when later queries rate-limit.
    // With a token (30/min) every query fits regardless of order.
    const seriesDefs: Array<{ key: SeriesKey; q: (a: string, b: string) => string }> = [
      { key: "issuesClosed", q: (a, b) => `repo:${canonicalFullName} is:issue closed:${a}..${b}` },
      { key: "issuesOpened", q: (a, b) => `repo:${canonicalFullName} is:issue created:${a}..${b}` },
      { key: "prOpened", q: (a, b) => `repo:${canonicalFullName} is:pr created:${a}..${b}` },
      { key: "prMerged", q: (a, b) => `repo:${canonicalFullName} is:pr is:merged merged:${a}..${b}` },
    ]
    interface MonthQuery {
      series: SeriesKey
      monthIndex: number
      range: string
    }
    const queries: MonthQuery[] = []
    const totals = new Map<string, number>()

    // Past-month search totals are immutable, so cache them in
    // localStorage forever: depth accumulates across loads (each load
    // spends its fresh search bucket on the newest still-missing months)
    // until the full year is exact, token or not.
    const searchCacheKey = (series: SeriesKey, month: string) =>
      `liveliness:search:v1:${canonicalFullName.toLowerCase()}:${series}:${month}`
    const currentMonth = now.toISOString().slice(0, 7)
    const readCachedTotal = (series: SeriesKey, month: string) => {
      if (month.slice(0, 7) >= currentMonth) return undefined
      try {
        if (typeof localStorage === "undefined") return undefined
        const raw = localStorage.getItem(searchCacheKey(series, month))
        if (raw === null) return undefined
        const value = Number(raw)
        return Number.isFinite(value) ? value : undefined
      } catch {
        return undefined
      }
    }
    const writeCachedTotal = (series: SeriesKey, month: string, total: number) => {
      try {
        if (typeof localStorage === "undefined") return
        localStorage.setItem(searchCacheKey(series, month), String(total))
      } catch {
        // Best-effort only.
      }
    }

    // Month-major, newest month first: if the search bucket empties
    // mid-run, the most recent months (the right edge of the charts) keep
    // exact totals and older months fall back to sampled counts.
    for (let monthIndex = last12.length - 1; monthIndex >= 0; monthIndex--) {
      const point = last12[monthIndex]
      if (!point) continue
      const date = new Date(point.month)
      const endIso = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)
      )
        .toISOString()
        .slice(0, 10)
      for (const def of seriesDefs) {
        const cached = readCachedTotal(def.key, point.month)
        if (cached !== undefined) {
          totals.set(`${def.key}:${monthIndex}`, cached)
        } else {
          queries.push({
            series: def.key,
            monthIndex,
            range: def.q(point.month, endIso),
          })
        }
      }
    }
    let searchRateLimited = false
    for (let i = 0; i < queries.length; i += 6) {
      if (searchRateLimited || opts?.signal?.aborted) break
      const chunk = queries.slice(i, i + 6)
      const results = await Promise.allSettled(
        chunk.map((query) => searchQuery(query.range))
      )
      results.forEach((result, j) => {
        const query = chunk[j]
        if (!query) return
        if (
          result.status === "fulfilled" &&
          typeof result.value.data?.total_count === "number"
        ) {
          totals.set(`${query.series}:${query.monthIndex}`, result.value.data.total_count)
          const point = last12[query.monthIndex]
          if (point) {
            writeCachedTotal(query.series, point.month, result.value.data.total_count)
          }
        } else if (
          result.status === "rejected" &&
          result.reason instanceof GitHubApiError &&
          (result.reason.status === 403 || result.reason.status === 429)
        ) {
          searchRateLimited = true
        }
      })
    }

    if (totals.size > 0) {
      for (const def of seriesDefs) {
        last12.forEach((point, idx) => {
          const total = totals.get(`${def.key}:${idx}`)
          if (total !== undefined) point[def.key] = total
        })
      }
      warnings.push(
        "Monthly PR and issue counts use GitHub Search totals per month where quota allows, otherwise sampled items"
      )
    }
    if (searchRateLimited && !opts?.token) {
      warnings.push(
        "Some monthly issue/PR counts are sampled because the unauthenticated Search quota (10/min) ran out. Add a GitHub token for full 12-month history in one load (past months are then cached automatically)"
      )
    }

  }
  // Branch network lanes (GitHub Insights-style graph). Default branch first,
  // then up to 5 others; commits sampled over the last 180 days.
  const branches: BranchLane[] = []
  if (branchesRes.status === "fulfilled" && branchesRes.value.data) {
    const allBranches = branchesRes.value.data
    const defaultBranch = rawRepo.default_branch
    // Lanes that actually merge: source branches of recently merged PRs.
    // Their refs are usually deleted right after merging, so fetch their
    // commits by head SHA (still reachable through the merge commit)
    // rather than by branch name. This is what makes merge connectors
    // into the default branch detectable at all.
    const mergedByHead = new Map<
      string,
      { count: number; sha: string; latest: string }
    >()
    for (const p of pulls) {
      if (!p.merged || !p.headRef || !p.headSha) continue
      if (p.headRef === (p.baseRef ?? defaultBranch)) continue
      const existing = mergedByHead.get(p.headRef)
      const latest = p.mergedAt ?? ""
      if (existing) {
        existing.count += 1
        existing.sha = p.headSha
        if (latest > existing.latest) existing.latest = latest
      } else {
        mergedByHead.set(p.headRef, { count: 1, sha: p.headSha, latest })
      }
    }
    // Top lanes by merge frequency, plus the most recently merged branches
    // (even if merged only once) so just-merged, since-deleted branches show.
    const mergedPicks: Array<{ name: string; fetchRef: string }> = []
    const byCount = [...mergedByHead.entries()].sort(
      (a, b) => b[1].count - a[1].count
    )
    for (const [name, info] of byCount.slice(0, 3)) {
      mergedPicks.push({ name, fetchRef: info.sha })
    }
    const byRecent = [...mergedByHead.entries()].sort((a, b) =>
      b[1].latest.localeCompare(a[1].latest)
    )
    for (const [name, info] of byRecent) {
      if (mergedPicks.length >= 5) break
      if (!mergedPicks.some((pick) => pick.name === name)) {
        mergedPicks.push({ name, fetchRef: info.sha })
      }
    }
    const laneSpecs: Array<{ name: string; fetchRef: string }> = [
      { name: defaultBranch, fetchRef: defaultBranch },
      ...mergedPicks,
    ]
    if (laneSpecs.length < 3) {
      for (const b of allBranches) {
        if (laneSpecs.length >= 3) break
        if (
          b.name === defaultBranch ||
          laneSpecs.some((s) => s.name === b.name)
        ) {
          continue
        }
        laneSpecs.push({ name: b.name, fetchRef: b.name })
      }
    }
    if (allBranches.length > laneSpecs.length) {
      warnings.push(
        "Network graph shows the default branch and its most frequently merged branches"
      )
    }
    const laneNames = laneSpecs.map((s) => s.name)
    const since = new Date(now.getTime() - 180 * MS_PER_DAY).toISOString()
    const laneResults = await Promise.allSettled(
      laneSpecs.map(async (spec) => {
        const name = spec.name
        const fetchPage = (extra: string) =>
          fetchJson<RawCommit[]>(
            `/repos/${canonicalFullName}/commits?sha=${encodeURIComponent(spec.fetchRef)}&since=${encodeURIComponent(since)}&per_page=100${extra}`,
            opts
          )
        const first = await fetchPage("")
        let items = first.data ?? []
        if (name === defaultBranch && items.length >= 100) {
          const oldest =
            items[items.length - 1]?.commit.author?.date ??
            items[items.length - 1]?.commit.committer?.date
          if (oldest) {
            try {
              const second = await fetchPage(
                `&until=${encodeURIComponent(oldest)}`
              )
              if (second.data) {
                const seen = new Set(items.map((c) => c.sha))
                items = [
                  ...items,
                  ...second.data.filter((c) => !seen.has(c.sha)),
                ]
              }
            } catch {
              // Keep the first page only.
            }
          }
        }
        return items
      })
    )
    laneNames.forEach((name, idx) => {
      const res = laneResults[idx]
      if (!res || res.status !== "fulfilled") {
        if (name === defaultBranch) warnings.push("Network graph unavailable")
        return
      }
      const laneCommits: BranchCommit[] = res.value
        .map((c) => {
          const date =
            c.commit.author?.date ?? c.commit.committer?.date ?? now.toISOString()
          return {
            sha: c.sha,
            shortSha: c.sha.slice(0, 7),
            message: (c.commit.message || "").split(/\r?\n/, 1)[0] ?? "",
            date,
            url: c.html_url,
            isMerge: (c.parents?.length ?? 0) > 1,
            authorLogin: c.author?.login ?? null,
            parents: (c.parents ?? []).map((p) => p.sha),
          }
        })
        .filter((c) => !Number.isNaN(Date.parse(c.date)))
        .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
      if (laneCommits.length === 0) return
      branches.push({
        name,
        isDefault: name === defaultBranch,
        commits: laneCommits,
      })
    })
    if (branches.length > 0) {
      warnings.push(
        "Network graph dots are sampled (newest 100 commits per branch in the last 180 days; default branch up to 200)"
      )
    }
  } else {
    warnings.push("Network graph unavailable")
  }

  const daily = buildDailySeries(now, commits, weeklyDayCounts)
  if (hasCommitActivity && commits.length >= 200) {
    warnings.push(
      "Daily heatmap uses GitHub's per-day commit counts from commit activity stats, so older weeks are exact totals rather than sampled commits"
    )
  }

  const report: RepoReport = {
    ref: {
      owner: rawRepo.owner.login,
      repo: rawRepo.name,
      fullName: canonicalFullName,
    },
    meta,
    fetchedAt: now.toISOString(),
    warnings,
    monthly,
    weekly,
    daily,
    starGrowth,
    starGrowthSampled,
    counts: {
      stars: rawRepo.stargazers_count,
      forks: rawRepo.forks_count,
      watchers: rawRepo.subscribers_count ?? rawRepo.watchers_count,
      openIssuesOnly,
      openPullRequests,
      contributors: contributors.length,
      releases: totalReleasesCount,
      commitsLast52Weeks: hasCommitActivity
        ? weekly.reduce((sum, w) => sum + w.commits, 0)
        : null,
      commitsSampled: commits.length,
      daysSincePush: daysBetween(rawRepo.pushed_at, now),
      daysSinceRelease: daysBetween(lastReleaseAt, now),
      daysSinceLastCommit: daysBetween(lastCommitAt, now),
    },
    languages,
    commits,
    pulls,
    issues,
    releases,
    contributors,
    branches,
    liveliness,
  }
  writeCachedReport(cacheKey, report)
  return report
}
