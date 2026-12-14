import { Skeleton } from "@/components/ui/skeleton"

const BREAKDOWN_ROWS = [
  { label: "w-52", detail: "w-64", points: "w-8" },
  { label: "w-40", detail: "w-24", points: "w-6" },
  { label: "w-36", detail: "w-20", points: "w-6" },
  { label: "w-44", detail: "w-28", points: "w-6" },
  { label: "w-48", detail: "w-72", points: "w-9" },
] as const

const STRIP_VALUE_WIDTHS = [
  "w-10",
  "w-8",
  "w-8",
  "w-10",
  "w-8",
  "w-12",
  "w-6",
  "w-10",
  "w-10",
  "w-8",
  "w-10",
  "w-14",
] as const

const BADGE_WIDTHS = ["w-14", "w-24", "w-16", "w-36", "w-20", "w-28"] as const

const LIST_ROWS = [
  { title: "w-3/4", meta: "w-1/3", tail: "w-16" },
  { title: "w-1/2", meta: "w-1/4", tail: "w-12" },
  { title: "w-2/3", meta: "w-2/5", tail: "w-20" },
  { title: "w-5/12", meta: "w-1/3", tail: "w-14" },
  { title: "w-3/5", meta: "w-1/4", tail: "w-16" },
  { title: "w-2/5", meta: "w-1/3", tail: "w-10" },
] as const

const CHART_PLACEHOLDERS = [
  { title: "w-20", height: "h-52" },
  { title: "w-36", height: "h-60" },
  { title: "w-24", height: "h-48" },
] as const

/** Mirrors the borderless row-by-row dashboard layout (header, score,
 *  stat strip, chart grid, tabbed lists) so loading doesn't shift layout. */
export function DashboardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading repository"
      className="mx-auto max-w-6xl space-y-4 px-4 py-6 md:space-y-6"
    >
      {/* Repo header row */}
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Skeleton className="size-12 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-6 w-52" />
              <Skeleton className="h-4 w-20" />
            </div>
            <Skeleton className="h-4 w-[28rem] max-w-full" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {BADGE_WIDTHS.map((width, index) => (
            <Skeleton className={`h-5 rounded-md ${width}`} key={width} />
          ))}
        </div>
        <Skeleton className="h-4 w-24" />
      </div>

      {/* Liveliness score row: gauge left, breakdown right */}
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <div className="grid items-start gap-6 sm:grid-cols-[300px_minmax(0,1fr)]">
          <div className="flex flex-col items-center gap-3">
            <Skeleton className="h-[175px] w-[230px] max-w-full rounded-t-full" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="divide-y">
              {BREAKDOWN_ROWS.map((row, index) => (
                <div
                  className="flex items-start justify-between gap-3 py-2"
                  key={index}
                >
                  <div className="min-w-0 space-y-1">
                    <Skeleton className={`h-4 max-w-full ${row.label}`} />
                    <Skeleton className={`h-3 max-w-full ${row.detail}`} />
                  </div>
                  <Skeleton className={`h-4 shrink-0 ${row.points}`} />
                </div>
              ))}
            </div>
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
      </div>

      {/* Stat strip */}
      <div className="flex divide-x divide-border overflow-x-auto rounded-xl border py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {STRIP_VALUE_WIDTHS.map((width, index) => (
          <div
            className="flex min-w-fit flex-1 items-center gap-1.5 px-3 py-2.5"
            key={index}
          >
            <Skeleton className="size-4 shrink-0 rounded-full" />
            <Skeleton className={`h-4 ${width}`} />
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2 lg:col-span-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-64 w-full" />
        </div>
        {CHART_PLACEHOLDERS.map((chart, index) => (
          <div className="flex flex-col gap-2 lg:col-span-2" key={index}>
            <Skeleton className={`h-4 ${chart.title}`} />
            <Skeleton className={`w-full ${chart.height}`} />
          </div>
        ))}
        {/* Languages pie placeholder: donut-sized block with legend lines */}
        <div className="flex flex-col gap-2 lg:col-span-2">
          <Skeleton className="h-4 w-24" />
          <div className="flex items-center justify-center gap-10 py-2">
            <Skeleton className="size-52 shrink-0 rounded-full sm:size-56" />
            <div className="hidden w-40 space-y-2.5 sm:block">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>
      </div>

      {/* Tabbed lists */}
      <div className="pt-1">
        <div className="flex gap-4">
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-8 w-32 rounded-md" />
          <Skeleton className="h-8 w-20 rounded-md" />
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-8 w-28 rounded-md" />
        </div>
        <div className="mt-2 divide-y">
          {LIST_ROWS.map((row, index) => (
            <div className="flex gap-3 px-1 py-2.5" key={index}>
              <Skeleton className="size-6 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className={`h-4 max-w-full ${row.title}`} />
                <Skeleton className={`h-3 max-w-full ${row.meta}`} />
              </div>
              <Skeleton className={`h-4 shrink-0 ${row.tail}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
