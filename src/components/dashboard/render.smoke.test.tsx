// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { Dashboard } from "./Dashboard"
import { TooltipProvider } from "@/components/ui/tooltip"
import { demoReport } from "@/lib/demo"
import type { RepoReport } from "@/lib/types"

// jsdom stubs for chart measurement APIs
beforeAll(() => {
  const RO = class {
    constructor(private cb: ResizeObserverCallback) {}
    observe(target: Element) {
      this.cb(
        [
          {
            target,
            contentRect: new DOMRect(0, 0, 900, 420),
            borderBoxSize: [],
            contentBoxSize: [],
            devicePixelContentBoxSize: [],
          } as unknown as ResizeObserverEntry,
        ],
        this as unknown as ResizeObserver
      )
    }
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as Record<string, unknown>).ResizeObserver = RO
  const proto = (globalThis as { SVGGraphicsElement?: unknown }).SVGGraphicsElement as
    | { prototype: Record<string, unknown> }
    | undefined
  if (proto) {
    proto.prototype.getBBox = () => ({ x: 0, y: 0, width: 40, height: 12 })
    proto.prototype.getComputedTextLength = () => 40
  }
  if (!window.matchMedia) {
    window.matchMedia = ((q: string) => ({
      matches: false,
      media: q,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
      onchange: null,
    })) as typeof window.matchMedia
  }
  Element.prototype.scrollIntoView = () => {}
})

afterEach(() => cleanup())

function blitzShaped(): RepoReport {
  const r = structuredClone(demoReport)
  r.meta.fullName = "DioxusLabs/blitz"
  r.meta.description = "A radically modular HTML/CSS rendering engine"
  r.meta.homepage = "https://blitz.is"
  r.meta.language = "Rust"
  r.meta.license = "Apache-2.0"
  r.meta.topics = []
  r.meta.stars = 4645
  r.meta.forks = 312
  r.meta.openIssues = 574
  r.languages = [
    { name: "Rust", bytes: 9200000, percent: 92.0, color: "#dea584" },
    { name: "CSS", bytes: 400000, percent: 4.0, color: "#563d7c" },
    { name: "HTML", bytes: 300000, percent: 3.0, color: "#e34c26" },
    { name: "C", bytes: 100000, percent: 1.0, color: "#555555" },
  ]
  r.starGrowth = []
  r.starGrowthSampled = true
  r.commits = r.commits.map((c, i) =>
    i % 3 === 0 ? { ...c, authorLogin: null, authorName: null, avatarUrl: null } : c
  )
  r.releases = r.releases.map((rel) => ({ ...rel, body: null, name: null }))
  r.monthly = r.monthly.map((m, i) => ({ ...m, releases: i % 5 === 0 ? 1 : 0 }))
  r.warnings = ["Star growth unavailable without a GitHub token"]
  return r
}

describe("dashboard render smoke", () => {
  it("renders demo report", () => {
    const { container } = render(
      <TooltipProvider>
        <Dashboard isDemo report={demoReport} />
      </TooltipProvider>
    )
    expect(container.textContent).toContain("acme/widget-kit")
    expect(screen.getAllByText(/Liveliness score/i).length).toBeGreaterThan(0)
  })

  it("renders blitz-shaped report", () => {
    const { container } = render(
      <TooltipProvider>
        <Dashboard isDemo={false} report={blitzShaped()} />
      </TooltipProvider>
    )
    expect(container.textContent).toContain("DioxusLabs/blitz")
    expect(container.textContent).toContain("Rust")
  })
})
