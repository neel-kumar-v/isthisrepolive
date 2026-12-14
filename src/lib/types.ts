export interface RepoRef {
  owner: string
  repo: string
  fullName: string
}

export interface RepoMeta {
  fullName: string
  ownerLogin: string
  ownerAvatarUrl: string
  ownerType: "User" | "Organization" | string
  description: string | null
  homepage: string | null
  language: string | null
  license: string | null
  topics: string[]
  htmlUrl: string
  stars: number
  forks: number
  watchers: number
  openIssues: number // GitHub API count: open issues + open PRs
  sizeKB: number
  createdAt: string
  pushedAt: string
  updatedAt: string
  defaultBranch: string
  archived: boolean
  disabled: boolean
  isFork: boolean
  parentFullName: string | null
  visibility: string
}

export interface MonthlyPoint {
  /** ISO date of the first day of the month, e.g. 2026-01-01 */
  month: string
  commits: number
  prOpened: number
  prMerged: number
  issuesOpened: number
  issuesClosed: number
  releases: number
  starsCumulative: number | null
}

export interface WeeklyPoint {
  weekStart: string
  commits: number
  additions: number
  deletions: number
}

export interface DailyPoint {
  date: string // YYYY-MM-DD
  count: number
}

export interface StarPoint {
  date: string // YYYY-MM-DD
  cumulative: number
}

export interface CommitItem {
  sha: string
  shortSha: string
  message: string
  authorLogin: string | null
  authorName: string | null
  avatarUrl: string | null
  date: string
  url: string
  additions: number | null
  deletions: number | null
}

export type ItemState = "open" | "closed" | "merged"

export interface PullItem {
  number: number
  title: string
  state: ItemState
  merged: boolean
  draft: boolean
  authorLogin: string | null
  avatarUrl: string | null
  createdAt: string
  updatedAt: string
  closedAt: string | null
  mergedAt: string | null
  url: string
  additions: number | null
  deletions: number | null
  changedFiles: number | null
  labels: string[]
  comments: number
  /** Source branch ref/sha and target branch (used to build network lanes). */
  headRef?: string | null
  headSha?: string | null
  baseRef?: string | null
}

export interface IssueItem {
  number: number
  title: string
  state: "open" | "closed"
  authorLogin: string | null
  avatarUrl: string | null
  createdAt: string
  updatedAt: string
  closedAt: string | null
  url: string
  labels: string[]
  comments: number
}

export interface ReleaseItem {
  tag: string
  name: string | null
  publishedAt: string | null
  prerelease: boolean
  draft: boolean
  url: string
  body: string | null
  authorLogin: string | null
}

export interface Contributor {
  login: string
  avatarUrl: string
  contributions: number
  url: string
  type: string
}

export interface LanguageSlice {
  name: string
  bytes: number
  percent: number
  color: string
}

export interface ReportCounts {
  stars: number
  forks: number
  watchers: number
  openIssuesOnly: number
  openPullRequests: number
  contributors: number
  releases: number
  commitsLast52Weeks: number | null
  commitsSampled: number
  daysSincePush: number | null
  daysSinceRelease: number | null
  daysSinceLastCommit: number | null
}

export type LivelinessStatus =
  | "Active"
  | "Likely Active"
  | "Possibly Inactive"
  | "Inactive"
  | "Unknown"

export interface BreakdownLine {
  label: string
  detail: string
  points: number
}

export interface Liveliness {
  score: number | null
  status: LivelinessStatus
  basePoints: number
  breakdown: BreakdownLine[]
  summary: string
  lastActivityDate: string | null
  signals: {
    lastPushDays: number | null
    lastCommitDays: number | null
    lastReleaseDays: number | null
    lastMaintainerDays: number | null
    resolutionRate: number | null // 0..1 over recent items, null when not enough data
    recentItemsConsidered: number
    recentItemsResolved: number
    archived: boolean
    websiteResponds: boolean | null
  }
}

export interface BranchCommit {
  sha: string
  shortSha: string
  message: string
  date: string
  url: string
  isMerge: boolean
  authorLogin: string | null
  /** Parent commit shas (first = previous tip on same branch; rest = merged-in tips). */
  parents: string[]
}

export interface BranchLane {
  name: string
  isDefault: boolean
  commits: BranchCommit[]
}

export interface RepoReport {
  ref: RepoRef
  meta: RepoMeta
  fetchedAt: string
  warnings: string[]
  monthly: MonthlyPoint[]
  weekly: WeeklyPoint[]
  daily: DailyPoint[]
  starGrowth: StarPoint[]
  starGrowthSampled: boolean
  counts: ReportCounts
  languages: LanguageSlice[]
  commits: CommitItem[]
  pulls: PullItem[]
  issues: IssueItem[]
  releases: ReleaseItem[]
  contributors: Contributor[]
  branches: BranchLane[]
  liveliness: Liveliness
}

/** Pure input for the scoring formula (testable without network). */
export interface LivelinessInput {
  now: Date
  pushedAt: string | null
  lastCommitAt: string | null
  lastReleaseAt: string | null
  /** Most recent maintainer action: merged PR, or issue/PR closed by someone other than its author. */
  lastMaintainerAt: string | null
  archived: boolean
  /** null = unknown / not probed */
  websiteResponds: boolean | null
  homepage: string | null
  /** Of the most recently updated issues+PRs kept to the last 180 days (>=5 needed). */
  recentItemsConsidered: number
  recentItemsResolved: number
  /** Total commits in the last 52 weeks from GitHub stats, when available. */
  commitsLast52Weeks?: number | null
}
