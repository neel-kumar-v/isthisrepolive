import { Activity, ExternalLink, Moon, Sun } from "lucide-react"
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
          title="Liveliness — back to search"
          type="button"
          variant="ghost"
        >
          <Activity aria-hidden="true" />
          <span className="font-semibold">Liveliness</span>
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
              <ExternalLink aria-hidden="true" />
              View on GitHub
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