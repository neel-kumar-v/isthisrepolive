import { CircleAlert, Clock, TriangleAlert } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export type LoadErrorKind = "notfound" | "ratelimit" | "other"

export interface LoadError {
  kind: LoadErrorKind
  message: string
  resetAt: Date | null
}

export function ErrorAlert({
  error,
  onRetry,
}: {
  error: LoadError
  onRetry?: () => void
}) {
  if (error.kind === "notfound") {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>Repository not found</AlertTitle>
        <AlertDescription>
          Check the owner and repository name, then try again. Private
          repositories also need a token with access.
        </AlertDescription>
      </Alert>
    )
  }

  if (error.kind === "ratelimit") {
    const reset = error.resetAt ? error.resetAt.toLocaleString() : null
    return (
      <Alert>
        <Clock />
        <AlertTitle>GitHub rate limit reached</AlertTitle>
        <AlertDescription>
          <p>
            {reset
              ? `The unauthenticated limit resets at ${reset}.`
              : "The unauthenticated limit resets soon."}{" "}
            Add a GitHub token above to raise the limit from 60 to 5,000
            requests per hour.
          </p>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Alert variant="destructive">
      <TriangleAlert />
      <AlertTitle>Couldn&apos;t load this repository</AlertTitle>
      <AlertDescription>
        <p className="break-words">{error.message}</p>
        {onRetry ? (
          <Button
            className="mt-2"
            onClick={onRetry}
            size="sm"
            type="button"
            variant="outline"
          >
            Retry
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}