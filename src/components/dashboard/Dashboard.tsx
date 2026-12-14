import type { RepoReport } from "@/lib/types"

import { ChartConfigProvider } from "@/components/charts/chart-config-context"

import { Charts } from "./Charts"
import { NetworkGraph } from "./NetworkGraph"
import { RepoHeader } from "./RepoHeader"
import { RepoLists } from "./RepoLists"
import { ScoreCard } from "./ScoreCard"
import { SectionBoundary } from "./SectionBoundary"
import { StatGrid } from "./StatGrid"

export function Dashboard({
  report,
  isDemo,
}: {
  report: RepoReport
  isDemo: boolean
}) {
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 md:space-y-6">
      <RepoHeader isDemo={isDemo} report={report} />
      <SectionBoundary label="Liveliness score">
        <ScoreCard liveliness={report.liveliness} />
      </SectionBoundary>
      <StatGrid report={report} />
      <SectionBoundary label="Charts">
        <ChartConfigProvider
          value={{ tooltipSpring: { stiffness: 900, damping: 55 } }}
        >
          <Charts report={report} />
        </ChartConfigProvider>
      </SectionBoundary>
      {(report.branches ?? []).some((lane) => lane.commits.length > 0) ? (
        <SectionBoundary label="Network graph">
          <NetworkGraph branches={report.branches} />
        </SectionBoundary>
      ) : null}
      <RepoLists report={report} />
    </div>
  )
}
