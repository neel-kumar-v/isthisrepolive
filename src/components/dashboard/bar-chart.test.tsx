// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { Bar } from "@/components/charts/bar"
import { BarChart } from "@/components/charts/bar-chart"
import { BarXAxis } from "@/components/charts/bar-x-axis"
import { Grid } from "@/components/charts/grid"
import { ChartTooltip } from "@/components/charts/tooltip/chart-tooltip"
import { demoReport } from "@/lib/demo"

// Regression test: BarChart must use BarXAxis (the generic XAxis throws
// "xScale is not a function" inside BarChart). Charts measure via
// clientWidth/getComputedStyle, which are 0 in jsdom, so stub layout APIs
// to force the real-sized code path.
beforeAll(() => {
  const RO = class {
    constructor(private cb: ResizeObserverCallback) {}
    observe(target: Element) {
      queueMicrotask(() =>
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
      )
    }
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as Record<string, unknown>).ResizeObserver = RO
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return 900
    },
  })
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get() {
      return 500
    },
  })
  const proto = (globalThis as { SVGGraphicsElement?: unknown }).SVGGraphicsElement as
    | { prototype: Record<string, unknown> }
    | undefined
  if (proto) {
    proto.prototype.getBBox = () => ({ x: 0, y: 0, width: 40, height: 12 })
    proto.prototype.getComputedTextLength = () => 40
  }
  Element.prototype.scrollIntoView = () => {}
})

afterEach(() => cleanup())

describe("BarChart with BarXAxis", () => {
  it("renders bars without throwing", async () => {
    const monthShort = new Intl.DateTimeFormat("en-US", { month: "short" })
    const data = demoReport.monthly.map((point) => {
      const d = new Date(point.month)
      return {
        monthLabel: `${monthShort.format(d)} ${String(d.getFullYear()).slice(2)}`,
        prOpened: point.prOpened,
        prMerged: point.prMerged,
        issuesOpened: point.issuesOpened,
        issuesClosed: point.issuesClosed,
      }
    })
    const { container } = render(
      <div style={{ width: 900 }}>
        <BarChart
          aspectRatio="1.7 / 1"
          data={data}
          margin={{ top: 16, right: 8, bottom: 28, left: 4 }}
          xDataKey="monthLabel"
        >
          <Grid horizontal numTicksRows={4} />
          <Bar dataKey="prOpened" fill="var(--chart-1)" groupGap={2} stroke="var(--chart-1)" />
          <Bar dataKey="prMerged" fill="var(--chart-2)" groupGap={2} stroke="var(--chart-2)" />
          <Bar dataKey="issuesOpened" fill="var(--chart-3)" groupGap={2} stroke="var(--chart-3)" />
          <Bar dataKey="issuesClosed" fill="var(--chart-4)" groupGap={2} stroke="var(--chart-4)" />
          <BarXAxis maxLabels={6} />
          <ChartTooltip />
        </BarChart>
      </div>
    )
    // Bklit charts reveal after mount animation; give them a beat.
    await new Promise((r) => setTimeout(r, 200))
    expect(container.querySelectorAll("svg").length).toBeGreaterThan(0)
    expect(container.querySelectorAll("rect").length).toBeGreaterThan(0)
  }, 20_000)
})
