import { Activity, Moon, Sun } from "lucide-react"

function GithubMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="currentColor"
      viewBox="0 0 24 24"
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  )
}
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import type { RepoReport } from "@/lib/types"

import { SearchBar } from "./SearchBar"

interface HeaderProps {
  report: RepoReport
  isDemo: boolean
  onSearch: (input: string) => void
  onClear: () => void
  searchError: string | null
  onSearchErrorDismiss: () => void
  dark: boolean
  onToggleTheme: () => void
}

export function Header({
  report,
  isDemo,
  onSearch,
  onClear,
  searchError,
  onSearchErrorDismiss,
  dark,
  onToggleTheme,
}: HeaderProps) {
  const [input, setInput] = useState("")

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2">
        <Button
          className="-ml-2 gap-1.5 px-2"
          onClick={onClear}
          size="sm"
          title="Back to search"
          type="button"
          variant="ghost"
        >
          <Activity aria-hidden="true" />
          <span className="font-semibold">Is this repo live?</span>
        </Button>

        <div className="order-last w-full sm:order-none sm:w-auto sm:max-w-sm sm:flex-1 sm:pl-1">
          <SearchBar
            error={searchError}
            onValueChange={(value) => {
              setInput(value)
              if (searchError) {
                onSearchErrorDismiss()
              }
            }}
            onSubmit={onSearch}
            size="sm"
            value={input}
          />
        </div>

        <div className="ml-auto flex items-center gap-1">
          {isDemo ? (
            <Badge className="hidden sm:inline-flex" variant="outline">
              Demo data
            </Badge>
          ) : null}
          <Button
            asChild
            className="hidden sm:inline-flex"
            size="sm"
            variant="outline"
          >
            <a
              href={report.meta.htmlUrl}
              rel="noreferrer"
              target="_blank"
            >
              <GithubMark className="size-4" />
              View
            </a>
          </Button>
          <Button
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={onToggleTheme}
            size="icon-sm"
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
            type="button"
            variant="ghost"
          >
            {dark ? (
              <Sun aria-hidden="true" />
            ) : (
              <Moon aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
    </header>
  )
}