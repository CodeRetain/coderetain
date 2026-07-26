import { describe, it, expect } from "vitest";
import {
  ERROR_MAX_FINGERPRINTS,
  ERROR_SENDS_PER_WINDOW,
  ERROR_WINDOW_MS,
  ErrorLimiter,
  countBucket,
  fingerprint,
} from "./error-dedupe";

// The contract: a crash loop costs a handful of events instead of hundreds,
// without losing how many times it actually happened, and without the error
// text ever becoming something that could be sent.

function err(message: string, site = "/assets/index-abc.js:12:34"): Error {
  const e = new Error(message);
  e.stack = `Error: ${message}\n    at render (${site})`;
  return e;
}

describe("fingerprint", () => {
  it("groups the same failure at the same place", () => {
    expect(fingerprint(err("boom"))).toBe(fingerprint(err("boom")));
  });

  it("separates different messages and different call sites", () => {
    expect(fingerprint(err("boom"))).not.toBe(fingerprint(err("bang")));
    expect(fingerprint(err("boom"))).not.toBe(
      fingerprint(err("boom", "/assets/x.js:9:1")),
    );
  });

  it("normalises the variable parts, so one bug stays one fingerprint", () => {
    // counters, ids, and quoted values differ per occurrence; the failure doesn't
    expect(fingerprint(err("cannot read 'name' of undefined"))).toBe(
      fingerprint(err("cannot read 'email' of undefined")),
    );
    expect(fingerprint(err("index 41 out of range"))).toBe(
      fingerprint(err("index 7 out of range")),
    );
  });

  it("ignores the origin a build happens to be served from", () => {
    expect(
      fingerprint(err("boom", "https://coderetain.dev/assets/index-abc.js:12:34")),
    ).toBe(fingerprint(err("boom", "http://127.0.0.1:4173/assets/index-abc.js:12:34")));
  });

  it("never carries the message it was given", () => {
    const fp = fingerprint(err("secretDraftVariable is not defined"));
    expect(fp).not.toContain("secret");
    expect(fp).toMatch(/^[a-z0-9]+$/);
  });

  it("survives things that aren't Errors", () => {
    expect(fingerprint("plain string")).toMatch(/^[a-z0-9]+$/);
    expect(fingerprint(null)).toBe(fingerprint(undefined));
    expect(fingerprint({ nope: true })).toMatch(/^[a-z0-9]+$/);
  });
});

describe("countBucket", () => {
  it("is exact while counts are small and coarse once they aren't", () => {
    expect([1, 2, 3].map(countBucket)).toEqual(["1", "2", "3"]);
    expect(countBucket(4)).toBe("4_9");
    expect(countBucket(9)).toBe("4_9");
    expect(countBucket(10)).toBe("10_24");
    expect(countBucket(24)).toBe("10_24");
    expect(countBucket(25)).toBe("25_99");
    expect(countBucket(99)).toBe("25_99");
    expect(countBucket(100)).toBe("100+");
    expect(countBucket(5000)).toBe("100+");
  });
});

describe("ErrorLimiter", () => {
  it("sends the first few occurrences as they happen", () => {
    const l = new ErrorLimiter();
    const buckets: string[] = [];
    for (let i = 0; i < ERROR_SENDS_PER_WINDOW; i++) {
      buckets.push(...l.record(err("boom"), 1000 + i).map((e) => e.bucket));
    }
    expect(buckets).toEqual(["1", "2", "3"]);
  });

  it("caps sends inside one window however hard the loop spins", () => {
    const l = new ErrorLimiter();
    let sends = 0;
    for (let i = 0; i < 500; i++) sends += l.record(err("boom"), 1000 + i).length;
    expect(sends).toBe(ERROR_SENDS_PER_WINDOW);
  });

  it("keeps the occurrence count when the window closes", () => {
    const l = new ErrorLimiter();
    for (let i = 0; i < 500; i++) l.record(err("boom"), 1000 + i);
    // the summary for the 500 that just ended, then the first of the new window
    expect(l.record(err("boom"), 1000 + ERROR_WINDOW_MS).map((e) => e.bucket)).toEqual([
      "100+",
      "1",
    ]);
  });

  it("emits no summary when nothing was suppressed", () => {
    const l = new ErrorLimiter();
    l.record(err("boom"), 0);
    expect(l.record(err("boom"), ERROR_WINDOW_MS).map((e) => e.bucket)).toEqual(["1"]);
  });

  it("opens a fresh budget only once the window has expired", () => {
    const l = new ErrorLimiter();
    for (let i = 0; i < 10; i++) l.record(err("boom"), 1000 + i);
    expect(l.record(err("boom"), 1000 + ERROR_WINDOW_MS - 1)).toEqual([]);
    expect(l.record(err("boom"), 1000 + ERROR_WINDOW_MS).map((e) => e.bucket)).toEqual([
      "10_24",
      "1",
    ]);
  });

  it("gives each distinct error its own budget", () => {
    const l = new ErrorLimiter();
    for (let i = 0; i < 20; i++) l.record(err("boom"), 1000 + i);
    // a different bug at the same moment is not collateral damage
    expect(l.record(err("bang"), 1020).map((e) => e.bucket)).toEqual(["1"]);
  });

  it("flushes the tail of every suppressed window, once", () => {
    const l = new ErrorLimiter();
    for (let i = 0; i < 30; i++) l.record(err("boom"), 1000 + i);
    for (let i = 0; i < 30; i++) l.record(err("bang"), 1000 + i);
    expect(l.flush().map((e) => e.bucket)).toEqual(["25_99", "25_99"]);
    expect(l.flush()).toEqual([]);
  });

  it("flushes nothing when every occurrence was already sent", () => {
    const l = new ErrorLimiter();
    l.record(err("boom"), 0);
    expect(l.flush()).toEqual([]);
  });

  it("stays bounded when every crash has a unique call site", () => {
    const l = new ErrorLimiter();
    for (let i = 0; i < 400; i++) {
      for (let n = 0; n < 5; n++)
        l.record(err("boom", `/assets/index.js:${i}:1`), 1000 + i);
    }
    expect(l.flush().length).toBe(ERROR_MAX_FINGERPRINTS);
  });
});
