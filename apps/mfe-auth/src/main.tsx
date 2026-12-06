import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConfirmHost } from "./components/ConfirmHost";
import App from "./App";
import { Toaster } from "./components/Toaster";
import { TooltipProvider } from "./components/ui/tooltip";
// Sinhala / Tamil fonts bundled with the app (variable, every weight 100-900), so headings are bold on every
// phone: with Google's copy a slow or blocked font request left phones on their own one-weight system font.
import "@fontsource-variable/noto-sans-sinhala";
import "@fontsource-variable/noto-sans-tamil";
import "./index.css";
import "./lib/theme"; // initialize theme on load
import { installSessionGuard } from "./lib/session-guard";
import { installAppUpdates } from "./lib/app-update";

installSessionGuard();
if (!import.meta.env.DEV) installAppUpdates();

const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);

// Only the dev server (vite dev, port 3001): a cached worker there serves stale
// code while editing. Production builds keep theirs — push needs it.
if ("serviceWorker" in navigator && isLocalHost && import.meta.env.DEV) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    registrations.forEach((registration) => {
      registration.unregister();
    });
  });
}

// Last-resort screen when the app cannot start at all (nothing else has
// rendered, so it cannot rely on React, Tailwind or translations). It used to
// print the raw error in red monospace; the detail now goes to the console.
const STARTUP_FAILURE_HTML = `
  <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f0f9f7;font-family:Inter,system-ui,sans-serif">
    <div style="max-width:380px;text-align:center">
      <img src="/apple-touch-icon.png" alt="" width="56" height="56" style="display:block;margin:0 auto 16px;border-radius:14px" />
      <h1 style="margin:0;font-size:20px;color:#13304a">SathSuwā couldn't start</h1>
      <p style="margin:8px 0 20px;font-size:14px;color:#283e4e">Something went wrong while loading. Reloading usually fixes it.</p>
      <button onclick="location.reload()" style="height:40px;padding:0 18px;border:0;border-radius:8px;background:#156b55;color:#fff;font-size:14px;font-weight:600;cursor:pointer">Reload</button>
    </div>
  </div>`;

// Catch uncaught JS errors and show them on screen instead of a silent blank page
window.addEventListener("error", (e) => {
  const root = document.getElementById("root");
  if (root && !root.hasChildNodes()) {
    console.error("[startup]", e.message);
    root.innerHTML = STARTUP_FAILURE_HTML;
  }
});

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      console.error("[startup]", this.state.error);
      return <div dangerouslySetInnerHTML={{ __html: STARTUP_FAILURE_HTML }} />;
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <TooltipProvider delayDuration={300}>
          <App />
          <Toaster />
          <ConfirmHost />
        </TooltipProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
