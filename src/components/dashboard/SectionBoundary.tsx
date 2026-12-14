import { Component, type ReactNode } from "react"

/** Localizes render failures so one section can't blank the whole dashboard. */
export class SectionBoundary extends Component<
  { label: string; children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error(`Liveliness ${this.props.label} failed to render:`, error)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-6 text-sm">
          <p className="font-medium">{this.props.label} failed to render</p>
          <p className="mt-1 text-muted-foreground">
            {this.state.error.message}. The rest of the dashboard is
            unaffected. A hard refresh (Ctrl+Shift+R) usually clears it.
          </p>
        </div>
      )
    }
    return this.props.children
  }
}
