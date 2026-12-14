const compactFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
})

const numberFormatter = new Intl.NumberFormat("en-US")

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
})

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
})

/** 12400 -> "12.4k", 980 -> "980". */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) {
    return "—"
  }
  if (Math.abs(n) < 1000) {
    return formatNumber(n)
  }
  return compactFormatter
    .format(n)
    .replace(/([KMBT])/g, (unit) => unit.toLowerCase())
    .replace(/\.0([kmbt])$/, "$1")
}

/** 12400 -> "12,400". */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) {
    return "—"
  }
  return numberFormatter.format(n)
}

/** "3 days ago" / "just now" (future timestamps read as "just now"). */
export function formatRelative(
  iso: string | null | undefined,
  now: Date = new Date()
): string {
  if (!iso) {
    return "—"
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return "—"
  }

  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)
  if (seconds < 45) {
    return "just now"
  }

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`
  }

  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`
  }

  const days = Math.floor(hours / 24)
  if (days < 30) {
    return `${days} day${days === 1 ? "" : "s"} ago`
  }

  const months = Math.floor(days / 30)
  if (months < 12) {
    return `${months} month${months === 1 ? "" : "s"} ago`
  }

  const years = Math.floor(days / 365)
  return `${years} year${years === 1 ? "" : "s"} ago`
}

/** "Jan 5, 2024" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) {
    return "—"
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return "—"
  }
  return dateFormatter.format(date)
}

/** "Jan 5, 2024, 9:41 AM" */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return "—"
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return "—"
  }
  return dateTimeFormatter.format(date)
}

/** GitHub reports repo size in KB. 980 -> "980 KB", 20480 -> "20 MB". */
export function formatSizeKB(kb: number | null | undefined): string {
  if (kb == null || !Number.isFinite(kb)) {
    return "—"
  }
  if (kb < 1024) {
    return `${formatNumber(Math.round(kb))} KB`
  }
  const mb = kb / 1024
  if (mb < 1024) {
    return `${trimDecimal(mb)} MB`
  }
  return `${trimDecimal(mb / 1024)} GB`
}

function trimDecimal(n: number): string {
  return Number(n.toFixed(n >= 100 ? 0 : 1))
    .toString()
    .replace(/\.0$/, "")
}

/** Whole days between two dates (never negative). */
export function daysBetween(
  from: string | Date | null | undefined,
  to: string | Date = new Date()
): number | null {
  if (!from) {
    return null
  }
  const start = from instanceof Date ? from : new Date(from)
  const end = to instanceof Date ? to : new Date(to)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null
  }
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86_400_000))
}

/** Compact age: "46d", "2.4y". */
export function formatAgeDays(days: number | null): string {
  if (days == null || !Number.isFinite(days)) {
    return "—"
  }
  if (days < 365) {
    return `${formatNumber(days)}d`
  }
  return `${trimDecimal(days / 365)}y`
}

/** Relative time suffixed with days: "12d ago". */
export function formatDaysAgo(days: number | null): string {
  if (days == null || !Number.isFinite(days)) {
    return "—"
  }
  if (days === 0) {
    return "today"
  }
  return `${formatNumber(days)}d ago`
}