import { describe, expect, it } from "vitest"
import { demoReport } from "./demo"
import { parseRepoInput } from "./github"
import { daysBetween, scoreLiveliness } from "./liveliness"

const NOW = new Date("2026-06-15T12:00:00Z")

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString()
}

describe("parseRepoInput", () => {
  it("parses plain owner/repo", () => {
    expect(parseRepoInput("facebook/react")).toEqual({
      owner: "facebook",
      repo: "react",
      fullName: "facebook/react",
    })
  })

  it("parses github.com/owner/repo and full URLs", () => {
    expect(parseRepoInput("github.com/vercel/next.js")).toEqual({
      owner: "vercel",
      repo: "next.js",
      fullName: "vercel/next.js",
    })
    expect(parseRepoInput("https://github.com/vitejs/vite/")).toEqual({
      owner: "vitejs",
      repo: "vite",
      fullName: "vitejs/vite",
    })
    expect(
      parseRepoInput("https://github.com/tailwindlabs/tailwindcss.git")
    ).toEqual({
      owner: "tailwindlabs",
      repo: "tailwindcss",
      fullName: "tailwindlabs/tailwindcss",
    })
    expect(
      parseRepoInput("https://github.com/facebook/react/issues/12345")
    ).toEqual({
      owner: "facebook",
      repo: "react",
      fullName: "facebook/react",
    })
  })

  it("rejects empty, single-segment, and non-GitHub inputs", () => {
    expect(parseRepoInput("")).toBeNull()
    expect(parseRepoInput("   ")).toBeNull()
    expect(parseRepoInput("react")).toBeNull()
    expect(parseRepoInput("https://github.com/facebook")).toBeNull()
    expect(parseRepoInput("https://gitlab.com/group/project")).toBeNull()
    expect(parseRepoInput("../secret")).toBeNull()
  })
})

describe("scoreLiveliness", () => {
  it("scores a fresh active repo at 88 Active (base 60 + corroboration)", () => {
    const res = scoreLiveliness({
      now: NOW,
      pushedAt: daysAgo(3),
      lastCommitAt: daysAgo(3),
      lastReleaseAt: daysAgo(20),
      lastMaintainerAt: daysAgo(5),
      archived: false,
      websiteResponds: true,
      homepage: "https://example.dev",
      recentItemsConsidered: 20,
      recentItemsResolved: 12,
    })

    // 60 base (<=30d) + 18 corroboration (4 types <=90d) + 5 resolution + 5 website = 88
    expect(res.score).toBe(88)
    expect(res.status).toBe("Active")
    expect(res.basePoints).toBe(60)
    expect(res.signals.lastPushDays).toBe(3)
    expect(res.signals.lastReleaseDays).toBe(20)
    expect(res.signals.resolutionRate).toBeCloseTo(0.6)
    expect(res.breakdown[0].points).toBe(60)
    expect(res.breakdown.reduce((s, b) => s + b.points, 0)).toBe(88)
  })

  it("scores a stale repo (push 2y, no release) low", () => {
    const res = scoreLiveliness({
      now: NOW,
      pushedAt: daysAgo(730),
      lastCommitAt: daysAgo(730),
      lastReleaseAt: null,
      lastMaintainerAt: null,
      archived: false,
      websiteResponds: null,
      homepage: null,
      recentItemsConsidered: 0,
      recentItemsResolved: 0,
    })

    // 730d <= 1095d -> base 10 (stricter table)
    expect(res.score).toBe(10)
    expect(res.status).toBe("Inactive")
    expect(res.basePoints).toBe(10)
    expect(res.signals.resolutionRate).toBeNull()
  })

  it("caps archived repositories at 15 and skips resolution bonus", () => {
    const res = scoreLiveliness({
      now: NOW,
      pushedAt: daysAgo(5),
      lastCommitAt: daysAgo(5),
      lastReleaseAt: daysAgo(10),
      lastMaintainerAt: daysAgo(5),
      archived: true,
      websiteResponds: true,
      homepage: "https://example.dev",
      recentItemsConsidered: 10,
      recentItemsResolved: 10,
    })

    expect(res.score).toBe(15)
    expect(res.status).toBe("Inactive")
    expect(res.signals.archived).toBe(true)
    const capLine = res.breakdown.find((b) =>
      b.label.toLowerCase().includes("archived")
    )
    expect(capLine).toBeDefined()
    expect(capLine!.points).toBe(-68) // 60 base + 18 corroboration + 5 website = 83, capped to 15
    expect(res.breakdown.reduce((s, b) => s + b.points, 0)).toBe(15)
  })

  it("applies -5 when >=5 recent items have 0 resolved", () => {
    const res = scoreLiveliness({
      now: NOW,
      pushedAt: daysAgo(10),
      lastCommitAt: null,
      lastReleaseAt: null,
      lastMaintainerAt: null,
      archived: false,
      websiteResponds: null,
      homepage: null,
      recentItemsConsidered: 8,
      recentItemsResolved: 0,
    })

    // base 60 (single signal) - 5 resolution = 55
    expect(res.score).toBe(55)
    expect(res.signals.resolutionRate).toBe(0)
    const resLine = res.breakdown.find((b) =>
      b.label.toLowerCase().includes("resolution")
    )
    expect(resLine).toBeDefined()
    expect(resLine!.points).toBe(-5)
  })

  it("returns Unknown when there are no dated signals and website is null or true", () => {
    const resNull = scoreLiveliness({
      now: NOW,
      pushedAt: null,
      lastCommitAt: "1999-01-01T00:00:00Z", // before 2000-01-01 -> discarded
      lastReleaseAt: daysAgo(-5), // >1 day in future -> discarded
      lastMaintainerAt: null,
      archived: false,
      websiteResponds: null,
      homepage: null,
      recentItemsConsidered: 0,
      recentItemsResolved: 0,
    })

    expect(resNull.score).toBeNull()
    expect(resNull.status).toBe("Unknown")
    expect(resNull.basePoints).toBe(0)
    expect(resNull.lastActivityDate).toBeNull()
    expect(resNull.breakdown.length).toBeGreaterThan(0)
  })

  it("returns 0 Inactive when no dated signals exist and website is down", () => {
    const res = scoreLiveliness({
      now: NOW,
      pushedAt: null,
      lastCommitAt: null,
      lastReleaseAt: null,
      lastMaintainerAt: null,
      archived: false,
      websiteResponds: false,
      homepage: "https://down.example.dev",
      recentItemsConsidered: 0,
      recentItemsResolved: 0,
    })

    expect(res.score).toBe(0)
    expect(res.status).toBe("Inactive")
    expect(res.basePoints).toBe(0)
  })

  it("gives +2 for website responding when newest signal is older than 365 days", () => {
    const res = scoreLiveliness({
      now: NOW,
      pushedAt: daysAgo(400),
      lastCommitAt: null,
      lastReleaseAt: null,
      lastMaintainerAt: null,
      archived: false,
      websiteResponds: true,
      homepage: "https://old.example.dev",
      recentItemsConsidered: 0,
      recentItemsResolved: 0,
    })

    // 400d <= 548d -> base 20, +2 website (older than a year) -> 22 Possibly Inactive
    expect(res.score).toBe(22)
    expect(res.status).toBe("Possibly Inactive")
  })
})

describe("daysBetween and demoReport", () => {
  it("computes whole days safely", () => {
    expect(daysBetween(daysAgo(10), NOW)).toBe(10)
    expect(daysBetween(null, NOW)).toBeNull()
  })

  it("provides a consistent demoReport fixture", () => {
    expect(demoReport.ref.fullName).toBe("acme/widget-kit")
    expect(demoReport.monthly).toHaveLength(24)
    expect(demoReport.weekly).toHaveLength(52)
    expect(demoReport.daily).toHaveLength(365)
    expect(demoReport.commits).toHaveLength(10)
    expect(demoReport.pulls).toHaveLength(8)
    expect(demoReport.issues).toHaveLength(8)
    expect(demoReport.releases).toHaveLength(6)
    expect(demoReport.contributors).toHaveLength(10)
    expect(demoReport.languages).toHaveLength(5)
    expect(demoReport.starGrowthSampled).toBe(false)
    expect(demoReport.liveliness.status).toBe("Active")
    // 60 base + 18 corroboration + volume/resolution/website bonuses = 96
    expect(demoReport.liveliness.score).toBe(96)
  })
})
