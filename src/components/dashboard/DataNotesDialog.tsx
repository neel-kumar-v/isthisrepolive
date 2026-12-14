import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

/**
 * Small "Data notes" link-button (sits in the repo header meta row) that
 * opens a dialog listing sampling/limit caveats for this report.
 */
export function DataNotesDialog({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) {
    return null
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          className="text-xs text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground"
          type="button"
        >
          Data notes ({warnings.length})
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Data notes</DialogTitle>
          <DialogDescription>
            Sampling and coverage caveats for the numbers on this page.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
          {warnings.map((warning, index) => (
            <li key={`${index}-${warning}`}>{warning}</li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
