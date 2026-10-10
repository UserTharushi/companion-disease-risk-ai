import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";

/**
 * Contains a rendering error to the section it happened in.
 *
 * Without this, one broken section (the symptom page's hook-order crash was
 * one) replaced the whole app with "App failed to start" and the user had to
 * reload blind. Now the navigation stays usable and the section offers a
 * retry. `resetKey` clears the error when the user moves to another section.
 */
type Props = { children: ReactNode; resetKey?: string };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const language = useLanguageStore.getState().language;
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-border bg-surface px-6 py-12 text-center shadow-xs">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-warning-light text-warning-fg">
          <AlertTriangle className="h-6 w-6" />
        </span>
        <p className="mt-4 text-lg font-semibold text-accent">{t(language, "errorTitle")}</p>
        <p className="mt-1 text-sm text-accent-subtle">{t(language, "errorBody")}</p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-fg shadow-xs hover:bg-primary-hover"
        >
          <RotateCcw className="h-4 w-4" />{t(language, "tryAgain")}
        </button>
      </div>
    );
  }
}
