import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { store } from "./state/store";
import { init as initAnalytics, track } from "./lib/analytics";
import { loadEditor } from "./hooks/useCodeMirror";
import { onIdle } from "./lib/idle";
// Self-hosted so a visit makes no third-party font request. Latin subsets only,
// and only the weights the UI actually uses.
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400-italic.css";
import "./styles/tokens.css";
import "./styles/globals.css";

// handy in the console during dev; stripped from prod builds
if (import.meta.env.DEV) Object.assign(window, { __store: store });

initAnalytics();
track("visit");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// The editor is the next thing almost every session needs and by far the
// largest chunk, so it's fetched off the critical path rather than in it. By
// the time anyone walks home → lesson → challenge it has already landed, which
// is what keeps the split from costing a blank editor pane.
onIdle(() => {
  void loadEditor().catch(() => {
    /* the challenge screen retries and falls back to the textarea */
  });
});
