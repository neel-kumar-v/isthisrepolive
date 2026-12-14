import { useCallback, useEffect, useRef, useState } from "react"

import { Dashboard } from "@/components/dashboard/Dashboard"
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton"
import type { LoadError } from "@/components/dashboard/ErrorState"
import { Header } from "@/components/dashboard/Header"
import { Landing } from "@/components/dashboard/Landing"
import { demoReport } from "@/lib/demo"
import {
  fetchRepoReport,
  parseRepoInput,
  RateLimitError,
  RepoNotFoundError,
} from "@/lib/github"
import type { RepoRef, RepoReport } from "@/lib/types"

const TOKEN_KEY = "liveliness:token"
const THEME_KEY = "liveliness:theme"
const INVALID_INPUT_MESSAGE =
  "Enter a repository as owner/repo, e.g. facebook/react."

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore storage failures (private mode, quota).
  }
}

function getInitialDark(): boolean {
  const stored = readStored(THEME_KEY)
  if (stored === "dark") {
    return true
  }
  if (stored === "light") {
    return false
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false
}

function classifyError(err: unknown): LoadError {
  if (err instanceof RepoNotFoundError) {
    return { kind: "notfound", message: err.message, resetAt: null }
  }
  if (err instanceof RateLimitError) {
    return { kind: "ratelimit", message: err.message, resetAt: err.resetAt }
  }
  return {
    kind: "other",
    message:
      err instanceof Error
        ? err.message
        : "Something went wrong while talking to GitHub.",
    resetAt: null,
  }
}

function repoUrl(ref: RepoRef): string {
  return `${window.location.pathname}?repo=${encodeURIComponent(ref.fullName)}`
}

export function App() {
  const [report, setReport] = useState<RepoReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<LoadError | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [token, setToken] = useState(() => readStored(TOKEN_KEY) ?? "")
  const [dark, setDark] = useState(getInitialDark)

  const controllerRef = useRef<AbortController | null>(null)
  const lastRef = useRef<RepoRef | null>(null)
  const tokenRef = useRef(token)
  tokenRef.current = token

  const load = useCallback(async (ref: RepoRef) => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller

    lastRef.current = ref
    setLoading(true)
    setReport(null)
    setLoadError(null)
    setSearchError(null)
    window.history.replaceState({}, "", repoUrl(ref))

    try {
      const data = await fetchRepoReport(ref, {
        token: tokenRef.current || undefined,
        signal: controller.signal,
      })
      if (controller.signal.aborted) {
        return
      }
      setReport(data)
    } catch (err) {
      if (controller.signal.aborted) {
        return
      }
      setLoadError(classifyError(err))
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }, [])

  const loadDemo = useCallback(() => {
    controllerRef.current?.abort()
    lastRef.current = null
    setLoading(false)
    setReport(demoReport)
    setLoadError(null)
    setSearchError(null)
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}?demo=1`
    )
  }, [])

  const handleSearch = useCallback(
    (raw: string) => {
      const ref = parseRepoInput(raw)
      if (!ref) {
        setSearchError(INVALID_INPUT_MESSAGE)
        return
      }
      setSearchError(null)
      void load(ref)
    },
    [load]
  )

  const handleClear = useCallback(() => {
    controllerRef.current?.abort()
    lastRef.current = null
    setReport(null)
    setLoading(false)
    setLoadError(null)
    setSearchError(null)
    window.history.replaceState({}, "", window.location.pathname)
  }, [])

  const handleRetry = useCallback(() => {
    const ref = lastRef.current
    if (ref) {
      void load(ref)
    }
  }, [load])

  // Auto-load from ?repo= or ?demo=1.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("demo") === "1") {
      loadDemo()
      return
    }
    const repoParam = params.get("repo")
    if (repoParam) {
      const ref = parseRepoInput(repoParam)
      if (ref) {
        void load(ref)
      } else {
        setSearchError(INVALID_INPUT_MESSAGE)
      }
    }
  }, [load, loadDemo])

  // Abort in-flight requests on unmount.
  useEffect(() => () => controllerRef.current?.abort(), [])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle("dark", dark)
    root.style.colorScheme = dark ? "dark" : "light"
    writeStored(THEME_KEY, dark ? "dark" : "light")
  }, [dark])

  useEffect(() => {
    document.title = report
      ? `${report.meta.fullName} · Liveliness`
      : "Liveliness — GitHub repo health"
  }, [report])

  const handleTokenChange = useCallback((value: string) => {
    setToken(value)
    if (value) {
      writeStored(TOKEN_KEY, value)
    } else {
      try {
        window.localStorage.removeItem(TOKEN_KEY)
      } catch {
        // Ignore.
      }
    }
  }, [])

  const isDemo = report === demoReport

  return (
    <div className="min-h-svh bg-background text-foreground">
      {report ? (
        <Header
          dark={dark}
          isDemo={isDemo}
          onClear={handleClear}
          onSearch={handleSearch}
          onSearchErrorDismiss={() => setSearchError(null)}
          onToggleTheme={() => setDark((value) => !value)}
          report={report}
          searchError={searchError}
        />
      ) : null}

      {loading ? (
        <DashboardSkeleton />
      ) : report ? (
        <Dashboard isDemo={isDemo} report={report} />
      ) : (
        <Landing
          loadError={loadError}
          onDemo={loadDemo}
          onRetry={lastRef.current ? handleRetry : undefined}
          onSearch={handleSearch}
          onSearchErrorDismiss={() => setSearchError(null)}
          onTokenChange={handleTokenChange}
          searchError={searchError}
          token={token}
        />
      )}
    </div>
  )
}

export default App