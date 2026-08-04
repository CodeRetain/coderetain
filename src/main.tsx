import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { store } from "./state/store";
import { init as initAnalytics, track } from "./lib/analytics";
import { initAppearance } from "./lib/theme";
// Self-hosted so a visit makes no third-party font request. Latin subsets only,
// and only the weights the UI actually uses.
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400-italic.css";
// Display and body faces. The variable packages ship one weight-axis file per
// subset, so the whole 200-800 range costs a single request.
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "@fontsource-variable/instrument-sans/wght.css";
// The three alternate code faces the appearance panel offers. @font-face only
// fetches a woff2 the page actually uses, so a learner who never leaves
// JetBrains Mono pays for the declarations and nothing else.
import "@fontsource/fira-code/latin-400.css";
import "@fontsource/fira-code/latin-500.css";
import "@fontsource/fira-code/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "@fontsource/source-code-pro/latin-400.css";
import "@fontsource/source-code-pro/latin-500.css";
import "@fontsource/source-code-pro/latin-600.css";
import "./styles/tokens.css";
import "./styles/theme.css";
import "./styles/globals.css";

// handy in the console during dev; stripped from prod builds
if (import.meta.env.DEV) Object.assign(window, { __store: store });

// Resolves "system" and writes the data-* attributes before the first paint of
// the tree, so no component ever renders against the wrong palette.
initAppearance();
initAnalytics();
track("visit");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
