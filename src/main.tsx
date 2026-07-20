import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { store } from "./state/store";
import "./styles/tokens.css";
import "./styles/globals.css";

// handy in the console during dev; stripped from prod builds
if (import.meta.env.DEV) Object.assign(window, { __store: store });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
