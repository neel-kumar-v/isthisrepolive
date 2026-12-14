import { Activity, Sparkles } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { ErrorAlert, type LoadError } from "./ErrorState"
import { SearchBar } from "./SearchBar"

const EXAMPLES = [
  "facebook/react",
  "vercel/next.js",
  "Civic-Tech-Field-Guide/liveliness",
]

interface LandingProps {
  token: string
  onTokenChange: (token: string) => void
  onSearch: (input: string) => void
  onDemo: () => void
  searchError: string | null
  onSearchErrorDismiss: () => void
  loadError: LoadError | null
  onRetry?: () => void
}

export function Landing({
  token,
  onTokenChange,
  onSearch,
  onDemo,
  searchError,
  onSearchErrorDismiss,
  loadError,
  onRetry,
}: LandingProps) {
  const [input, setInput] = useState("")

  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl space-y-5">
        <header className="flex flex-col items-center gap-1.5 text-center">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Activity className="size-5" aria-hidden="true" />
            </span>
            <h1 className="text-2xl font-semibold tracking-tight">
              Is this repo live?
            </h1>
          </div>
        </header>

        <SearchBar
          error={searchError}
          onValueChange={(value) => {
            setInput(value)
            if (searchError) {
              onSearchErrorDismiss()
            }
          }}
          onSubmit={onSearch}
          value={input}
        />

        <div className="flex flex-wrap items-center justify-center gap-2">
          {EXAMPLES.map((example) => (
            <Button
              key={example}
              onClick={() => {
                setInput(example)
                onSearch(example)
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              {example}
            </Button>
          ))}
          <Button
            onClick={onDemo}
            size="sm"
            type="button"
            variant="outline"
          >
            <Sparkles aria-hidden="true" />
            Demo data
          </Button>
        </div>

        <details className="rounded-lg border bg-card px-3 py-2 text-sm">
          <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground">
            GitHub token (optional)
          </summary>
          <div className="mt-2 space-y-1.5">
            <Input
              aria-label="GitHub personal access token"
              autoComplete="off"
              onChange={(event) => onTokenChange(event.target.value)}
              placeholder="ghp_…"
              spellCheck={false}
              type="password"
              value={token}
            />
            <p className="text-xs text-muted-foreground">
              Saved in this browser. Unauthenticated requests are limited to 60
              per hour; a token raises the limit to 5,000 and unlocks private
              repositories you can access.
            </p>
          </div>
        </details>

        {loadError ? <ErrorAlert error={loadError} onRetry={onRetry} /> : null}
      </div>
    </div>
  )
}