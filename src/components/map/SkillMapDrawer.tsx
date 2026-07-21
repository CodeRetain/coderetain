import type { CSSProperties } from "react";
import { store, useStore } from "../../state/store";
import { fdate } from "../../engine/scheduler";
import { st, MONO } from "../../lib/style";
import { StabilityRing } from "./StabilityRing";
import ui from "../../styles/ui.module.css";

const STATUS_COLOR = {
  new: "#7a848e",
  learning: "#d29922",
  fragile: "#6cb6ff",
  durable: "#3fb950",
} as const;
const f1 = (x: number) => String(Math.round(x * 10) / 10);

export function SkillMapDrawer() {
  const s = useStore();
  const concepts = store.concepts;
  const scheduled = concepts.map((c) => s.mem[c.id]).filter((m) => m && m.reps > 0);
  const nextDue = scheduled.length ? Math.min(...scheduled.map((m) => m.dueAt ?? 0)) : null;
  const introduced = concepts.filter((c) => (s.mem[c.id]?.reps ?? 0) > 0).length;
  const durableN = concepts.filter((c) => store.statusOf(s.mem[c.id]) === "durable").length;
  const summary = `introduced ${introduced}/${concepts.length} · durable ${durableN}/${concepts.length}${nextDue ? ` · next due ${fdate(nextDue)}` : ""}`;

  return (
    <div role="dialog" aria-labelledby="skillmap-title" style={st("position:absolute;top:0;right:0;bottom:0;width:min(390px,100vw);background:#0f141b;border-left:1px solid #232a34;box-shadow:-18px 0 36px rgba(0,0,0,0.4);z-index:30;overflow-y:auto;overflow-x:hidden;padding:20px 22px 28px")}>
      <div className={ui.rowGap10}>
        <h2 id="skillmap-title" style={st("margin:0;font-size:14.5px;font-weight:700")}>Skill map</h2>
        <span className={ui.flex1} />
        <button className={`hghost ${ui.iconBtn}`} onClick={store.closeMap} aria-label="Close skill map">✕</button>
      </div>
      <div style={st(`margin-top:6px;font-family:${MONO};font-size:11px;color:#7a848e`)}>{summary}</div>
      <div style={st("display:flex;gap:14px;flex-wrap:wrap;margin:16px 0 6px;padding:10px 12px;background:#11161d;border:1px solid #232a34;border-radius:8px")}>
        {(["new", "learning", "fragile", "durable"] as const).map((k) => (
          <span key={k} style={st(`display:inline-flex;align-items:center;gap:6px;font-family:${MONO};font-size:10.5px;color:#8b949e`)}>
            <span className={ui.statusDot} style={{ ["--dot"]: STATUS_COLOR[k] } as CSSProperties} />
            {k}
          </span>
        ))}
      </div>
      <div style={st("margin-top:14px")}>
        {concepts.map((c, i) => {
          const m = s.mem[c.id];
          const status = store.statusOf(m);
          const started = !!(m && m.reps > 0);
          const p = started ? Math.max(0.05, Math.min(1, m.stability / 21)) : 0;
          const gain = s.lastGain && s.lastGain.id === c.id ? s.lastGain.text : null;
          return (
            <div key={c.id}>
              <button className="hmapnode" onClick={() => store.openLesson(c.id)} title={c.title + (started ? ` — stability ${f1(m.stability)}d, next ${fdate(m.dueAt ?? 0)}` : " — not started")} style={st("position:relative;display:flex;align-items:flex-start;gap:14px;width:100%;text-align:left;background:transparent;border:1px solid transparent;border-radius:10px;padding:10px")}>
                <StabilityRing color={STATUS_COLOR[status]} p={p} />
                <span style={st("display:flex;flex-direction:column;gap:3px;min-width:0")}>
                  <span style={st("display:flex;align-items:center;gap:8px")}>
                    <span className={ui.monoMuted10}>{c.num}</span>
                    <span style={st("font-size:13.5px;font-weight:650;color:#e6edf3")}>{c.title}</span>
                  </span>
                  <span className={ui.statusLabel} style={{ ["--fg"]: STATUS_COLOR[status] } as CSSProperties}>{status}</span>
                  <span className={ui.monoSubtle11}>{started ? `stability ${f1(m.stability)}d · difficulty ${m.difficulty.toFixed(2)}` : "not started"}</span>
                  <span className={ui.monoSubtle11}>{started ? `next review ${fdate(m.dueAt ?? 0)}` : "lesson ≈ 2 min"}</span>
                  <span className={ui.monoMuted105}>{started ? `${m.reps} reps · ${m.lapses} lapses` : ""}</span>
                </span>
                {gain && (
                  <span style={st(`position:absolute;top:8px;right:10px;font-family:${MONO};font-size:11px;font-weight:700;color:var(--ac,#56d4c8);animation:crFloat 2.4s ease-out both`)}>{gain}</span>
                )}
              </button>
              {i < concepts.length - 1 && <div style={st("margin-left:32px;height:16px;border-left:2px dashed #232a34")} />}
            </div>
          );
        })}
      </div>
      <div style={st(`margin-top:18px;font-family:${MONO};font-size:10.5px;color:#7a848e;line-height:1.7`)}>durable = 4+ reps and stability ≥ 21d · fragile = overdue by &gt;50% of its interval · the ring fills toward 21d</div>
    </div>
  );
}
