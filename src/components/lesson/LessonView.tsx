import { store, useStore } from "../../state/store";
import { memOf } from "../../engine/scheduler";
import { useWarmEditor } from "../../hooks/useCodeMirror";
import { backLabel } from "../../router/routes";
import { TRACKS, lessonPos } from "../../content/concepts";
import { st, MONO, trackVars } from "../../lib/style";
import { NavLink } from "../NavLink";
import { ResumeBanner } from "../ResumeBanner";
import { RichText } from "./RichText";
import { Orientation } from "./Orientation";
import { ExampleRunner } from "./ExampleRunner";
import {
  CalloutBlock,
  CodeBlock,
  ModelLine,
  RevealBlock,
  RunBlock,
  TableBlock,
} from "./blocks";
import { SceneBlock } from "./SceneBlock";
import { TraceBlock } from "./TraceBlock";
import { QueueBlock } from "./QueueBlock";
import ui from "../../styles/ui.module.css";

/**
 * First contact with a concept nobody has started.
 *
 * The lesson is not on screen, and that is the entire point: this audience has
 * met the material before, so "can you still do this?" is a real question
 * right up until they read the answer. See docs/cold-diagnostics.md.
 *
 * What it shows is the concept's name and nothing else — not `lessonTitle`,
 * which states the mechanism, and not `short`, which states it twice.
 */
function FirstContact({ title }: { title: string }) {
  return (
    <div
      style={st(
        "background:var(--surface);border:1px solid var(--line);box-shadow:inset 3px 0 0 var(--ac), var(--shadow-card);border-radius:var(--r-card);padding:24px 26px;margin-top:4px",
      )}
    >
      <h1
        style={st(
          "margin:0;font-size:30px;font-weight:700;letter-spacing:-0.025em;line-height:1.2",
        )}
      >
        {title}
      </h1>
      <p
        style={st(
          "max-width:560px;margin:10px 0 0;font-size:14.5px;line-height:1.65;color:var(--body);text-wrap:pretty",
        )}
      >
        You have not started this one. Read the refresher first, or go straight at the
        challenge and find out what is still there.
      </p>
      <div
        style={st(
          "display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:18px",
        )}
      >
        <button
          data-testid="test-what-i-remember"
          autoFocus
          className="hbright"
          onClick={store.startCold}
          style={st(
            "background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:var(--r-btn);padding:9px 18px;font-size:14px;font-weight:600",
          )}
        >
          Test what I remember
        </button>
        <button
          data-testid="refresh-first"
          className={`hbtn ${ui.ghostBtn}`}
          onClick={store.chooseRefresh}
        >
          Refresh first
        </button>
      </div>
      <p className={ui.meta} style={st("margin:14px 0 0;max-width:560px")}>
        reading first and then answering measures the reading · the refresher stays one
        click away from the challenge either way
      </p>
    </div>
  );
}

export function LessonView() {
  // the challenge is one click from here, so start fetching the editor now
  useWarmEditor();
  // the chooser's two buttons both change store state without navigating
  useStore();
  const c = store.concept();
  if (!c) return null;
  const label =
    memOf(store.state.mem, c.id).reps > 0
      ? "Practice the challenge"
      : "Start the challenge";
  // an "up" link, not the browser's back button: it names where it goes, so a
  // deep link lands on this concept's track page instead of nowhere
  const back = store.backRoute();
  // "Lesson 2 of 7", from the track's own syllabus. The global num that used
  // to sit here made the TypeScript track open at "19".
  const pos = lessonPos(c);
  const track = TRACKS.find((t) => t.id === c.track);
  const revealed = store.lessonRevealed(c);
  // A review's resume offer lives on home (enterItem keeps a review at "/");
  // a practice or intro record's browse challenge shares this concept's own
  // URL, so its offer belongs here instead — and only for this concept, since
  // that is the one page it would otherwise never be seen from.
  const openRecord = store.openRecord();
  const resumable =
    openRecord && openRecord.mode !== "review" && openRecord.conceptId === c.id
      ? openRecord
      : null;
  // a lesson's picture comes before its words
  const opening = c.lessonBody[0];
  // Each snippet's accessible name is numbered in reading order, collapsed
  // callouts included, so a number stays put when a deep dive opens.
  let snippets = 0;
  const snippetNo = c.lessonBody.map((b) => ("code" in b && b.code ? ++snippets : 0));

  return (
    <div
      style={{
        ...st("max-width:780px;margin:0 auto;padding:30px 32px 60px"),
        ...trackVars(c.track),
      }}
    >
      <div style={st("display:flex;align-items:center;gap:12px;margin-bottom:18px")}>
        <NavLink
          route={back}
          className="hghost"
          style={st(
            "display:inline-block;border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:4px 10px;font-size:12px;text-decoration:none;white-space:nowrap",
          )}
        >
          ← back to {backLabel(back)}
        </NavLink>
        <span className={ui.meta}>
          {track ? track.label : c.track} · Lesson {pos.i} of {pos.n}
        </span>
      </div>
      {resumable && <ResumeBanner record={resumable} title={c.title} />}
      {!revealed && <FirstContact title={c.title} />}
      {revealed && (
        <>
          <h1
            style={st(
              "margin:0 0 18px;font-size:30px;font-weight:700;letter-spacing:-0.025em;line-height:1.2",
            )}
          >
            {c.lessonTitle}
          </h1>
          {opening.kind === "scene" && <SceneBlock b={opening} />}
          <Orientation concept={c} />
          {c.lessonBody.map((b, i) => {
            const n = snippetNo[i];
            if (b.kind === "scene") return null;
            if (b.kind === "code") return <CodeBlock key={i} code={b.code} n={n} />;
            if (b.kind === "model") return <ModelLine key={i} b={b} />;
            if (b.kind === "reveal") return <RevealBlock key={i} b={b} n={n} />;
            if (b.kind === "run") return <RunBlock key={i} b={b} n={n} />;
            if (b.kind === "callout") return <CalloutBlock key={i} b={b} n={n} />;
            if (b.kind === "table") return <TableBlock key={i} b={b} />;
            if (b.kind === "trace") return <TraceBlock key={i} b={b} n={n} />;
            if (b.kind === "queue") return <QueueBlock key={i} b={b} />;
            return (
              <RichText
                key={i}
                paras={[b.parts]}
                paraStyle="margin:0 0 12px;font-size:15px;line-height:1.7;color:var(--body);text-wrap:pretty"
                codeStyle={`font-family:${MONO};font-size:12.5px;background:var(--code-chip-bg);border:1px solid var(--code-chip-border);border-radius:4px;padding:1px 5px;color:var(--code-chip-ink);white-space:nowrap`}
              />
            );
          })}
          <ExampleRunner example={c.example} runtime={c.meta.runtime} />
          <div style={st("display:flex;align-items:center;gap:14px;margin-top:26px")}>
            <button
              data-testid="start-challenge"
              autoFocus
              className="hbright"
              onClick={store.startChallenge}
              style={st(
                "display:inline-flex;align-items:center;gap:9px;background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:7px;padding:8px 18px;font-size:13.5px;font-weight:650",
              )}
            >
              {label} <span className={ui.kbdAc}>↩</span>
            </button>
            <span className={ui.meta}>
              graded in an isolated Web Worker · 2s execution timeout
            </span>
          </div>
        </>
      )}
    </div>
  );
}
