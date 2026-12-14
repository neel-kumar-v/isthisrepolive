import { daysBetween, scoreLiveliness } from "./liveliness"
import type {
  CommitItem,
  Contributor,
  DailyPoint,
  IssueItem,
  LanguageSlice,
  MonthlyPoint,
  PullItem,
  ReleaseItem,
  RepoMeta,
  RepoReport,
  StarPoint,
  WeeklyPoint,
} from "./types"

const MS_PER_DAY = 86_400_000

/** Deterministic linear congruential PRNG so demo data is stable across runs. */
function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function buildDemoReport(now: Date): RepoReport {
  const rng = createRng(4202026)
  const isoDaysAgo = (days: number, hourOffset = 14) =>
    new Date(now.getTime() - days * MS_PER_DAY - hourOffset * 3_600_000).toISOString()

  const createdAt = isoDaysAgo(365 * 3 + 12)
  const pushedAt = isoDaysAgo(2, 3)
  const updatedAt = isoDaysAgo(2, 3)

  const targetStars = 12400

  // 24 monthly points with plausible S-curve / ramp up to 12,400 stars
  const monthly: MonthlyPoint[] = []
  const starGrowth: StarPoint[] = [
    { date: createdAt.slice(0, 10), cumulative: 0 },
  ]

  // Prior 12 months before the 24-month window grew from 0 to ~1,900 stars
  const basePriorStars = 1900
  const monthlyStarGainTotal = targetStars - basePriorStars
  const weights: number[] = []
  for (let i = 0; i < 24; i++) {
    const t = (i + 1) / 24
    weights.push(0.4 + 1.4 * t + rng() * 0.25)
  }
  const weightSum = weights.reduce((a, b) => a + b, 0)

  let cumulativeStars = basePriorStars
  const currentYear = now.getUTCFullYear()
  const currentMonth = now.getUTCMonth()

  for (let idx = 0; idx < 24; idx++) {
    const offset = 23 - idx
    const monthStartDate = new Date(
      Date.UTC(currentYear, currentMonth - offset, 1)
    )
    const monthEndDate = new Date(
      Date.UTC(currentYear, currentMonth - offset + 1, 0)
    )
    const monthStr = monthStartDate.toISOString().slice(0, 10)
    const monthEndStr = monthEndDate.toISOString().slice(0, 10)

    const deltaStars =
      idx === 23
        ? targetStars - cumulativeStars
        : Math.round((weights[idx] / weightSum) * monthlyStarGainTotal)
    cumulativeStars = Math.min(targetStars, cumulativeStars + deltaStars)

    const activityScale = 0.6 + (idx / 23) * 0.8
    const commits = Math.round((28 + rng() * 24) * activityScale)
    const prOpened = Math.round((9 + rng() * 8) * activityScale)
    const prMerged = Math.max(1, Math.round(prOpened * (0.72 + rng() * 0.18)))
    const issuesOpened = Math.round((12 + rng() * 10) * activityScale)
    const issuesClosed = Math.max(
      1,
      Math.round(issuesOpened * (0.68 + rng() * 0.2))
    )
    const releasesCount = idx >= 18 || idx % 4 === 2 ? 1 : 0

    monthly.push({
      month: monthStr,
      commits,
      prOpened,
      prMerged,
      issuesOpened,
      issuesClosed,
      releases: releasesCount,
      starsCumulative: cumulativeStars,
    })

    starGrowth.push({
      date: monthEndStr,
      cumulative: cumulativeStars,
    })
  }

  // 52 weekly points ending this week
  const weekly: WeeklyPoint[] = []
  const todayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  )
  const dayOfWeek = new Date(todayUtcMs).getUTCDay()
  const thisWeekStartMs = todayUtcMs - dayOfWeek * MS_PER_DAY
  for (let w = 51; w >= 0; w--) {
    const weekStart = new Date(thisWeekStartMs - w * 7 * MS_PER_DAY)
      .toISOString()
      .slice(0, 10)
    const commits = Math.round(8 + rng() * 16)
    const additions = Math.round(commits * (45 + rng() * 75))
    const deletions = Math.round(additions * (0.35 + rng() * 0.3))
    weekly.push({ weekStart, commits, additions, deletions })
  }

  // 365 daily points for commit heatmap
  const daily: DailyPoint[] = []
  for (let d = 364; d >= 0; d--) {
    const dateObj = new Date(todayUtcMs - d * MS_PER_DAY)
    const dow = dateObj.getUTCDay()
    const isWeekend = dow === 0 || dow === 6
    const roll = rng()
    let count = 0
    if (isWeekend) {
      count = roll > 0.72 ? Math.floor(1 + rng() * 3) : 0
    } else {
      count = roll > 0.22 ? Math.floor(1 + rng() * 6) : 0
    }
    daily.push({
      date: dateObj.toISOString().slice(0, 10),
      count,
    })
  }

  const demoUsers = [
    { login: "elena-vance", name: "Elena Vance" },
    { login: "marcus-chen", name: "Marcus Chen" },
    { login: "priya-nair", name: "Priya Nair" },
    { login: "tobias-k", name: "Tobias Krause" },
    { login: "hana-sato", name: "Hana Sato" },
    { login: "devon-brooks", name: "Devon Brooks" },
    { login: "samira-ali", name: "Samira Ali" },
    { login: "noah-lind", name: "Noah Lindqvist" },
    { login: "carlos-m", name: "Carlos Mendez" },
    { login: "june-park", name: "June Park" },
  ]

  const avatar = (login: string) =>
    `https://avatars.githubusercontent.com/${login}?v=4`

  const commitMessages = [
    "feat(combobox): support virtualized keyboard navigation",
    "fix(dialog): restore focus trap on nested portals",
    "perf(table): memoize column width measurements",
    "docs(tooltip): clarify delayGroup timing behavior",
    "fix(select): prevent scroll jump when opening upward",
    "chore(deps): bump floating-ui utilities to 1.6.9",
    "feat(popover): add collisionPadding prop",
    "test(tabs): cover roving tabindex edge cases",
    "refactor(primitives): simplify slot ref forwarding",
    "fix(slider): clamp step values for fractional bounds",
  ]

  const commits: CommitItem[] = commitMessages.map((message, i) => {
    const user = demoUsers[i % demoUsers.length]
    const sha = `${(0x9a4f1b2c + i * 0x13579bd).toString(16).padStart(8, "0")}e84d2c7a91b3f041e5a8c6d2f109b7e3`
    return {
      sha,
      shortSha: sha.slice(0, 7),
      message,
      authorLogin: user.login,
      authorName: user.name,
      avatarUrl: avatar(user.login),
      date: isoDaysAgo(2 + i * 2, (i * 3) % 20),
      url: `https://github.com/acme/widget-kit/commit/${sha}`,
      additions: Math.round(18 + rng() * 140),
      deletions: Math.round(6 + rng() * 70),
    }
  })

  const pulls: PullItem[] = [
    {
      number: 842,
      title: "feat(combobox): virtualized list rendering for large datasets",
      state: "merged",
      merged: true,
      draft: false,
      authorLogin: "elena-vance",
      avatarUrl: avatar("elena-vance"),
      createdAt: isoDaysAgo(6),
      updatedAt: isoDaysAgo(2),
      closedAt: isoDaysAgo(2),
      mergedAt: isoDaysAgo(2),
      url: "https://github.com/acme/widget-kit/pull/842",
      additions: 248,
      deletions: 64,
      changedFiles: 7,
      labels: ["enhancement", "accessibility"],
      comments: 6,
    },
    {
      number: 845,
      title: "fix(date-picker): handle locale week start in RTL layouts",
      state: "open",
      merged: false,
      draft: false,
      authorLogin: "samira-ali",
      avatarUrl: avatar("samira-ali"),
      createdAt: isoDaysAgo(4),
      updatedAt: isoDaysAgo(3),
      closedAt: null,
      mergedAt: null,
      url: "https://github.com/acme/widget-kit/pull/845",
      additions: 84,
      deletions: 19,
      changedFiles: 4,
      labels: ["bug", "i18n"],
      comments: 3,
    },
    {
      number: 839,
      title: "fix(dialog): restore trigger focus when unmounted mid-transition",
      state: "merged",
      merged: true,
      draft: false,
      authorLogin: "marcus-chen",
      avatarUrl: avatar("marcus-chen"),
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(9),
      closedAt: isoDaysAgo(9),
      mergedAt: isoDaysAgo(9),
      url: "https://github.com/acme/widget-kit/pull/839",
      additions: 52,
      deletions: 14,
      changedFiles: 3,
      labels: ["bug", "focus-management"],
      comments: 4,
    },
    {
      number: 846,
      title: "feat(toast): swipe-to-dismiss velocity threshold tuning",
      state: "open",
      merged: false,
      draft: true,
      authorLogin: "devon-brooks",
      avatarUrl: avatar("devon-brooks"),
      createdAt: isoDaysAgo(3),
      updatedAt: isoDaysAgo(1),
      closedAt: null,
      mergedAt: null,
      url: "https://github.com/acme/widget-kit/pull/846",
      additions: 115,
      deletions: 38,
      changedFiles: 5,
      labels: ["enhancement"],
      comments: 2,
    },
    {
      number: 834,
      title: "perf(table): avoid re-measuring static columns on scroll",
      state: "merged",
      merged: true,
      draft: false,
      authorLogin: "priya-nair",
      avatarUrl: avatar("priya-nair"),
      createdAt: isoDaysAgo(24),
      updatedAt: isoDaysAgo(18),
      closedAt: isoDaysAgo(18),
      mergedAt: isoDaysAgo(18),
      url: "https://github.com/acme/widget-kit/pull/834",
      additions: 132,
      deletions: 89,
      changedFiles: 6,
      labels: ["performance"],
      comments: 5,
    },
    {
      number: 828,
      title: "docs: add React 19 server component usage examples",
      state: "merged",
      merged: true,
      draft: false,
      authorLogin: "hana-sato",
      avatarUrl: avatar("hana-sato"),
      createdAt: isoDaysAgo(35),
      updatedAt: isoDaysAgo(29),
      closedAt: isoDaysAgo(29),
      mergedAt: isoDaysAgo(29),
      url: "https://github.com/acme/widget-kit/pull/828",
      additions: 310,
      deletions: 22,
      changedFiles: 9,
      labels: ["documentation"],
      comments: 3,
    },
    {
      number: 821,
      title: "chore: drop legacy UMD bundle target",
      state: "closed",
      merged: false,
      draft: false,
      authorLogin: "tobias-k",
      avatarUrl: avatar("tobias-k"),
      createdAt: isoDaysAgo(48),
      updatedAt: isoDaysAgo(40),
      closedAt: isoDaysAgo(40),
      mergedAt: null,
      url: "https://github.com/acme/widget-kit/pull/821",
      additions: 12,
      deletions: 95,
      changedFiles: 2,
      labels: ["build"],
      comments: 7,
    },
    {
      number: 817,
      title: "feat(popover): support custom boundary element",
      state: "merged",
      merged: true,
      draft: false,
      authorLogin: "june-park",
      avatarUrl: avatar("june-park"),
      createdAt: isoDaysAgo(56),
      updatedAt: isoDaysAgo(49),
      closedAt: isoDaysAgo(49),
      mergedAt: isoDaysAgo(49),
      url: "https://github.com/acme/widget-kit/pull/817",
      additions: 76,
      deletions: 18,
      changedFiles: 4,
      labels: ["enhancement"],
      comments: 4,
    },
  ]

  const issues: IssueItem[] = [
    {
      number: 844,
      title: "Combobox input loses caret position when controlled value updates async",
      state: "open",
      authorLogin: "carlos-m",
      avatarUrl: avatar("carlos-m"),
      createdAt: isoDaysAgo(5),
      updatedAt: isoDaysAgo(3),
      closedAt: null,
      url: "https://github.com/acme/widget-kit/issues/844",
      labels: ["bug", "combobox"],
      comments: 4,
    },
    {
      number: 841,
      title: "Support CSS anchor positioning behind feature flag",
      state: "open",
      authorLogin: "noah-lind",
      avatarUrl: avatar("noah-lind"),
      createdAt: isoDaysAgo(12),
      updatedAt: isoDaysAgo(7),
      closedAt: null,
      url: "https://github.com/acme/widget-kit/issues/841",
      labels: ["enhancement", "rfc"],
      comments: 9,
    },
    {
      number: 838,
      title: "Dialog aria-describedby warning when Description is conditionally rendered",
      state: "closed",
      authorLogin: "june-park",
      avatarUrl: avatar("june-park"),
      createdAt: isoDaysAgo(20),
      updatedAt: isoDaysAgo(10),
      closedAt: isoDaysAgo(10),
      url: "https://github.com/acme/widget-kit/issues/838",
      labels: ["bug", "accessibility"],
      comments: 5,
    },
    {
      number: 835,
      title: "Select dropdown flickers on Safari 18 when inside sticky header",
      state: "closed",
      authorLogin: "hana-sato",
      avatarUrl: avatar("hana-sato"),
      createdAt: isoDaysAgo(28),
      updatedAt: isoDaysAgo(19),
      closedAt: isoDaysAgo(19),
      url: "https://github.com/acme/widget-kit/issues/835",
      labels: ["bug", "safari"],
      comments: 6,
    },
    {
      number: 830,
      title: "Add keyboard shortcut guide to Tooltip docs",
      state: "closed",
      authorLogin: "devon-brooks",
      avatarUrl: avatar("devon-brooks"),
      createdAt: isoDaysAgo(39),
      updatedAt: isoDaysAgo(30),
      closedAt: isoDaysAgo(30),
      url: "https://github.com/acme/widget-kit/issues/830",
      labels: ["documentation"],
      comments: 2,
    },
    {
      number: 825,
      title: "Tabs orientation='vertical' skips disabled items intermittently",
      state: "closed",
      authorLogin: "samira-ali",
      avatarUrl: avatar("samira-ali"),
      createdAt: isoDaysAgo(51),
      updatedAt: isoDaysAgo(42),
      closedAt: isoDaysAgo(42),
      url: "https://github.com/acme/widget-kit/issues/825",
      labels: ["bug", "tabs"],
      comments: 3,
    },
    {
      number: 822,
      title: "Expose tree-shakeable subpath exports for individual primitives",
      state: "open",
      authorLogin: "tobias-k",
      avatarUrl: avatar("tobias-k"),
      createdAt: isoDaysAgo(62),
      updatedAt: isoDaysAgo(34),
      closedAt: null,
      url: "https://github.com/acme/widget-kit/issues/822",
      labels: ["enhancement", "packaging"],
      comments: 8,
    },
    {
      number: 815,
      title: "Slider thumb jitter on touch devices during fast drag",
      state: "closed",
      authorLogin: "priya-nair",
      avatarUrl: avatar("priya-nair"),
      createdAt: isoDaysAgo(75),
      updatedAt: isoDaysAgo(60),
      closedAt: isoDaysAgo(60),
      url: "https://github.com/acme/widget-kit/issues/815",
      labels: ["bug", "mobile"],
      comments: 4,
    },
  ]

  const releases: ReleaseItem[] = [
    {
      tag: "v2.8.0",
      name: "v2.8.0 — Virtualized Combobox & Focus Fixes",
      publishedAt: isoDaysAgo(16),
      prerelease: false,
      draft: false,
      url: "https://github.com/acme/widget-kit/releases/tag/v2.8.0",
      body: "Adds virtualized rendering to Combobox and fixes nested Portal focus restoration.",
      authorLogin: "elena-vance",
    },
    {
      tag: "v2.7.2",
      name: "v2.7.2",
      publishedAt: isoDaysAgo(44),
      prerelease: false,
      draft: false,
      url: "https://github.com/acme/widget-kit/releases/tag/v2.7.2",
      body: "Patch release addressing Safari sticky-header positioning.",
      authorLogin: "marcus-chen",
    },
    {
      tag: "v2.7.1",
      name: "v2.7.1",
      publishedAt: isoDaysAgo(76),
      prerelease: false,
      draft: false,
      url: "https://github.com/acme/widget-kit/releases/tag/v2.7.1",
      body: "Improves Slider touch-drag responsiveness.",
      authorLogin: "priya-nair",
    },
    {
      tag: "v2.7.0",
      name: "v2.7.0 — Data Table Column Memoization",
      publishedAt: isoDaysAgo(112),
      prerelease: false,
      draft: false,
      url: "https://github.com/acme/widget-kit/releases/tag/v2.7.0",
      body: "Significant performance improvements for large tables.",
      authorLogin: "elena-vance",
    },
    {
      tag: "v2.6.0",
      name: "v2.6.0 — React 19 Support",
      publishedAt: isoDaysAgo(164),
      prerelease: false,
      draft: false,
      url: "https://github.com/acme/widget-kit/releases/tag/v2.6.0",
      body: "Full compatibility with React 19 ref props and server components.",
      authorLogin: "marcus-chen",
    },
    {
      tag: "v2.5.0",
      name: "v2.5.0 — Accessible Toast Queue",
      publishedAt: isoDaysAgo(215),
      prerelease: false,
      draft: false,
      url: "https://github.com/acme/widget-kit/releases/tag/v2.5.0",
      body: "Introduces screen-reader announcement queuing for Toast notifications.",
      authorLogin: "hana-sato",
    },
  ]

  const contributorCounts = [342, 268, 194, 145, 112, 87, 64, 49, 31, 22]
  const contributors: Contributor[] = demoUsers.map((u, idx) => ({
    login: u.login,
    avatarUrl: avatar(u.login),
    contributions: contributorCounts[idx],
    url: `https://github.com/${u.login}`,
    type: "User",
  }))

  const languages: LanguageSlice[] = [
    { name: "TypeScript", bytes: 482400, percent: 76.4, color: "#3178c6" },
    { name: "CSS", bytes: 74500, percent: 11.8, color: "#563d7c" },
    { name: "JavaScript", bytes: 41600, percent: 6.6, color: "#f1e05a" },
    { name: "HTML", bytes: 22100, percent: 3.5, color: "#e34c26" },
    { name: "Shell", bytes: 10700, percent: 1.7, color: "#89e051" },
  ]

  const meta: RepoMeta = {
    fullName: "acme/widget-kit",
    ownerLogin: "acme",
    ownerAvatarUrl: "https://avatars.githubusercontent.com/u/9919?v=4",
    ownerType: "Organization",
    description:
      "Accessible, composable UI primitives and headless React widgets built for design systems.",
    homepage: "https://widget-kit.example.dev",
    language: "TypeScript",
    license: "MIT",
    topics: [
      "react",
      "typescript",
      "design-system",
      "accessibility",
      "ui-components",
      "headless-ui",
    ],
    htmlUrl: "https://github.com/acme/widget-kit",
    stars: targetStars,
    forks: 1100,
    watchers: 285,
    openIssues: 41,
    sizeKB: 8420,
    createdAt,
    pushedAt,
    updatedAt,
    defaultBranch: "main",
    archived: false,
    disabled: false,
    isFork: false,
    parentFullName: null,
    visibility: "public",
  }

  const lastCommitAt = commits[0].date
  const lastReleaseAt = releases[0].publishedAt
  const lastMaintainerAt = pulls[0].mergedAt

  const recentItemsConsidered = pulls.length + issues.length
  const recentItemsResolved =
    pulls.filter((p) => p.state === "merged" || p.state === "closed").length +
    issues.filter((i) => i.state === "closed").length

  const liveliness = scoreLiveliness({
    now,
    pushedAt,
    lastCommitAt,
    lastReleaseAt,
    lastMaintainerAt,
    archived: false,
    websiteResponds: true,
    homepage: meta.homepage,
    recentItemsConsidered,
    recentItemsResolved,
    commitsLast52Weeks: weekly.reduce((sum, w) => sum + w.commits, 0),
  })

  const commitsLast52Weeks = weekly.reduce((sum, w) => sum + w.commits, 0)

  return {
    ref: {
      owner: "acme",
      repo: "widget-kit",
      fullName: "acme/widget-kit",
    },
    meta,
    fetchedAt: now.toISOString(),
    warnings: ["Demo data — not fetched from GitHub."],
    monthly,
    weekly,
    daily,
    starGrowth,
    starGrowthSampled: false,
    counts: {
      stars: targetStars,
      forks: 1100,
      watchers: 285,
      openIssuesOnly: 34,
      openPullRequests: 7,
      contributors: contributors.length,
      releases: 18,
      commitsLast52Weeks,
      commitsSampled: commits.length,
      daysSincePush: daysBetween(pushedAt, now),
      daysSinceRelease: daysBetween(lastReleaseAt, now),
      daysSinceLastCommit: daysBetween(lastCommitAt, now),
    },
    languages,
    commits,
    pulls,
    issues,
    releases,
    contributors,
    branches: buildDemoBranches(now),
    liveliness,
  }
}

function buildDemoBranches(now: Date): RepoReport["branches"] {
  const dayMs = 86_400_000
  const commit = (
    daysAgo: number,
    message: string,
    isMerge = false,
    authorLogin: string | null = "octocat",
    laneTag = "a"
  ): RepoReport["branches"][number]["commits"][number] => ({
    sha: `${laneTag}${daysAgo}`.padStart(40, "0"),
    shortSha: `${daysAgo}`.padStart(7, "0"),
    message,
    date: new Date(now.getTime() - daysAgo * dayMs).toISOString(),
    url: "https://github.com/acme/widget-kit/commit/demo",
    isMerge,
    authorLogin,
    parents: [],
  })
  const spread = (
    count: number,
    messages: string[],
    mergeEvery = 0,
    laneTag = "a"
  ): RepoReport["branches"][number]["commits"] =>
    Array.from({ length: count }, (_, i) => {
      const daysAgo = Math.round(170 - (i * 165) / Math.max(count - 1, 1))
      const isMerge = mergeEvery > 0 && (i + 1) % mergeEvery === 0
      return commit(
        daysAgo,
        isMerge
          ? `Merge pull request #${120 + i} from acme/${messages[i % messages.length]}`
          : messages[i % messages.length],
        isMerge,
        i % 3 === 0 ? "hubot" : "octocat",
        laneTag
      )
    })
  const mainCommits = spread(36, ["feat: add widget", "fix: polling leak", "chore: bump deps", "perf: memoize render"], 9, "a")
  const authCommits = spread(9, ["wip: token refresh", "feat: session store"], 0, "b")
  const typoCommits = spread(4, ["docs: fix typo"], 0, "c")
  // Wire the first main merge commit to the auth lane's first commit so the
  // network graph draws a real merge connector in demo mode.
  const authFirstSha = authCommits[0]?.sha
  const typoFirstSha = typoCommits[0]?.sha
  let mergesWired = 0
  for (const c of mainCommits) {
    if (!c.isMerge) continue
    const sourceSha = mergesWired === 0 ? authFirstSha : mergesWired === 1 ? typoFirstSha : undefined
    if (sourceSha) c.parents = [c.sha, sourceSha]
    mergesWired += 1
  }
  return [
    { name: "main", isDefault: true, commits: mainCommits },
    { name: "feat/auth-refresh", isDefault: false, commits: authCommits },
    { name: "fix/typo-readme", isDefault: false, commits: typoCommits },
  ]
}

export const demoReport: RepoReport = buildDemoReport(new Date())
