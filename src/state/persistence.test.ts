import { describe, it, expect } from "vitest";
import { parseEnvelope, toEnvelope, SCHEMA_VERSION, type Snapshot } from "./persistence";

const snapshot: Snapshot = {
  mem: {
    closures: { stability: 4.5, difficulty: 0.3, dueAt: 1_700_000_000_000, reps: 3, lapses: 1, vNext: 1 },
    "r-memo": { stability: 1, difficulty: 0.5, dueAt: null, reps: 1, lapses: 0, vNext: 0 },
  },
  clockOffset: 0,
  streak: { count: 5, last: 1_700_000_000_000 },
  drafts: { "closures.intro": "const x = 1;" },
};

function roundTrip(s: Snapshot) {
  const json = JSON.stringify(toEnvelope(s, 1_700_000_000_000));
  const r = parseEnvelope(json);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe("progress export / import", () => {
  it("round-trips a snapshot unchanged", () => {
    expect(roundTrip(snapshot)).toEqual({ ...snapshot, savedAt: undefined });
  });

  it("survives a wipe: export, clear, import gives back identical state", () => {
    const backup = JSON.stringify(toEnvelope(snapshot, 1_700_000_000_000));
    let live: Snapshot = { mem: {}, clockOffset: 0, streak: { count: 0, last: null }, drafts: {} };
    const r = parseEnvelope(backup);
    expect(r.ok).toBe(true);
    if (r.ok) live = r.state;
    expect(live.mem).toEqual(snapshot.mem);
    expect(live.streak).toEqual(snapshot.streak);
    expect(live.drafts).toEqual(snapshot.drafts);
  });

  it("stamps the current schema version and an ISO timestamp", () => {
    const env = toEnvelope(snapshot, 1_700_000_000_000);
    expect(env.schemaVersion).toBe(SCHEMA_VERSION);
    expect(env.exportedAt).toBe(new Date(1_700_000_000_000).toISOString());
  });

  it("rejects non-JSON", () => {
    expect(parseEnvelope("not json")).toMatchObject({ ok: false });
  });

  it("rejects a mismatched schema version rather than guessing", () => {
    const r = parseEnvelope(JSON.stringify({ schemaVersion: 99, exportedAt: "", state: snapshot }));
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("99");
  });

  it("rejects the whole file when one memory record is malformed", () => {
    const bad = { ...snapshot, mem: { ...snapshot.mem, broken: { stability: "lots" } } };
    const r = parseEnvelope(JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: bad }));
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("broken");
  });

  it("drops non-string drafts instead of importing junk", () => {
    const dirty = { ...snapshot, drafts: { good: "ok", bad: 42 } };
    const r = parseEnvelope(JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: dirty }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.drafts).toEqual({ good: "ok" });
  });
});
