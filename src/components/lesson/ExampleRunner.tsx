import { store, useStore } from "../../state/store";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";
import type { RuntimeId } from "../../types";

const EXAMPLE_FILE: Record<RuntimeId, string> = {
  "worker-js": "example.js",
  typescript: "example.ts",
  react: "example.jsx",
  vue: "example.js",
  dom: "example.js",
};

// The runnable example box on the lesson screen.
export function ExampleRunner({
  example,
  runtime,
}: {
  example: string;
  runtime: RuntimeId;
}) {
  const file = EXAMPLE_FILE[runtime];
  const host = runtime === "dom" ? "an iframe" : "a worker";
  const s = useStore();
  const lines = example.split("\n").map((t, i) => ({ n: String(i + 1), t: t || " " }));

  return (
    <div
      style={st(
        "margin-top:22px;background:var(--ed-bg);border:1px solid var(--line);border-radius:9px;overflow:hidden",
      )}
    >
      <div
        style={st(
          "display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--line-soft);background:var(--surface-2)",
        )}
      >
        <span className={ui.meta}>
          {file} · runs in {host}
        </span>
        <span className={ui.flex1} />
        <button
          className="hbtn"
          onClick={store.runExample}
          disabled={s.exampleRunning}
          style={st(
            "display:inline-flex;align-items:center;gap:8px;background:var(--surface-2);border:1px solid var(--line-strong);color:var(--ink);border-radius:6px;padding:4px 12px;font-size:12px;font-weight:500",
          )}
        >
          Run example <span className={ui.kbdGh}>⌘/Ctrl ↩</span>
        </button>
      </div>
      {/* scrolls sideways on a narrow screen, so it takes focus like a CodeBlock */}
      <div
        role="region"
        aria-label={file}
        tabIndex={0}
        className={ui.codeRegion}
        style={st("padding:12px 0;overflow-x:auto")}
      >
        {lines.map((line, i) => (
          <div key={i} className={ui.codeRow}>
            <span className={ui.gutter}>{line.n}</span>
            <span className={ui.preOut}>{line.t}</span>
          </div>
        ))}
      </div>
      {s.exampleOut && (
        <div
          role="status"
          aria-live="polite"
          style={st(
            "border-top:1px solid var(--line-soft);padding:10px 14px 12px;background:var(--surface-2)",
          )}
        >
          <div className={ui.label} style={st("margin-bottom:6px")}>
            console
          </div>
          {s.exampleOut.map((row, i) => (
            <div
              key={i}
              style={st(
                `font-family:${MONO};font-size:12px;line-height:1.7;white-space:pre-wrap;color:${row.color}`,
              )}
            >
              {row.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
