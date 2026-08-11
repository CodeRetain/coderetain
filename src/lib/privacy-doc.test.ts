import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { EVENTS } from "./analytics";

// docs/PRIVACY.md promises its event list matches the EVENTS allowlist the app
// ships. That promise drifted once — practice_run, focus_track_set, and
// review_superseded landed in the code and not in the doc — so now it's a
// test: an event added to the allowlist without a mention in the doc fails
// the gate. The in-app page can't drift the same way because it renders the
// array itself.

const doc = readFileSync(new URL("../../docs/PRIVACY.md", import.meta.url), "utf8");

describe("docs/PRIVACY.md", () => {
  it.each([...EVENTS])("names the %s event", (event) => {
    expect(doc).toContain(`\`${event}\``);
  });
});
