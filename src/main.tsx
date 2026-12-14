import { TooltipProvider } from "@/components/ui/tooltip"
import {
  Component,
  StrictMode,
  type ErrorInfo,
  type ReactNode,
} from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import "./index.css"

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; componentStack: string }
> {
  state = { error: null as Error | null, componentStack: "" }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Liveliness failed to render:", error, info.componentStack)
    this.setState({ componentStack: (info.componentStack ?? "").trim() })
  }

  render() {
    const { error, componentStack } = this.state
    if (error) {
      const stackLines = (error.stack ?? "")
        .split("\n")
        .slice(0, 8)
        .join("\n")
      return (
        <div style={{ padding: 24, fontFamily: "sans-serif", maxWidth: 900 }}>
          <h1 style={{ fontSize: 18 }}>Liveliness hit an error</h1>
          <p style={{ fontSize: 14, fontWeight: 600 }}>{error.message}</p>
          <p style={{ fontSize: 14 }}>
            Try a hard refresh (Ctrl+Shift+R). If it persists, screenshot this
            whole block — it pinpoints the failing component.
          </p>
          {componentStack ? (
            <pre
              style={{
                fontSize: 11,
                whiteSpace: "pre-wrap",
                overflowX: "auto",
                opacity: 0.85,
              }}
            >
              {componentStack}
            </pre>
          ) : null}
          {stackLines ? (
            <pre
              style={{
                fontSize: 11,
                whiteSpace: "pre-wrap",
                overflowX: "auto",
                opacity: 0.7,
              }}
            >
              {stackLines}
            </pre>
          ) : null}
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <TooltipProvider>
        <App />
      </TooltipProvider>
    </AppErrorBoundary>
  </StrictMode>,
)
