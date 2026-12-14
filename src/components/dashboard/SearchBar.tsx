import { useId } from "react"

import { Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { parseRepoInput } from "@/lib/github"
import { cn } from "@/lib/utils"

interface SearchBarProps {
  value: string
  onValueChange: (value: string) => void
  onSubmit: (value: string) => void
  size?: "lg" | "sm"
  error?: string | null
  disabled?: boolean
  className?: string
}

export function SearchBar({
  value,
  onValueChange,
  onSubmit,
  size = "lg",
  error,
  disabled = false,
  className,
}: SearchBarProps) {
  const errorId = useId()
  const isLarge = size === "lg"

  return (
    <form
      className={cn("w-full", className)}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(value)
      }}
      role="search"
    >
      <div
        className={cn(
          "flex items-center rounded-xl border border-input bg-background shadow-sm transition-[box-shadow,border-color] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30",
          isLarge ? "h-12 gap-1 pl-3.5 pr-1.5" : "h-9 gap-0.5 pl-2.5 pr-1"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "shrink-0 select-none whitespace-nowrap font-normal text-muted-foreground",
            isLarge ? "text-base" : "text-sm"
          )}
        >
          github.com/
        </span>
        <Input
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? true : undefined}
          aria-label="GitHub repository"
          autoCapitalize="none"
          autoCorrect="off"
          className={cn(
            "min-w-0 flex-1 border-0 bg-transparent shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent",
            isLarge ? "h-10 px-1 text-base md:text-base" : "h-8 px-1 text-sm"
          )}
          disabled={disabled}
          onChange={(event) => onValueChange(event.target.value)}
          onPaste={(event) => {
            // Pasting a full GitHub URL (or github.com/owner/repo) fills the
            // input with just owner/repo, since the prefix is already shown.
            const text = event.clipboardData.getData("text").trim()
            const ref = parseRepoInput(text)
            if (ref) {
              event.preventDefault()
              onValueChange(ref.fullName)
            }
          }}
          placeholder="owner/repo"
          spellCheck={false}
          type="text"
          value={value}
        />
        <Button
          aria-label="Search"
          className={cn("shrink-0 rounded-lg", isLarge ? "h-9 w-10" : "h-7 w-8")}
          disabled={disabled}
          size="icon"
          type="submit"
        >
          <Search aria-hidden="true" className="size-4" />
        </Button>
      </div>
      {error ? (
        <p
          className={cn(
            "text-destructive",
            isLarge ? "mt-2 text-sm" : "mt-1 text-xs"
          )}
          id={errorId}
        >
          {error}
        </p>
      ) : null}
    </form>
  )
}