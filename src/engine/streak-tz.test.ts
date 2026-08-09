import { describe, it, expect } from "vitest";
import {
  DAY,
  defaultMemory,
  localDayNumber,
  migrateStreakToLocalDays,
  nextStreak,
} from "./scheduler";

// A day-boundary crossing only extends the streak per D13 if something was
// due that day; these fixtures put a concept due exactly on the day under
// test so the timezone math, not the due-day rule, is what's on trial.
const dueAt = (ts: number) => ({ x: { ...defaultMemory(), reps: 1, dueAt: ts } });

// Streak day boundaries under forced timezones, including both DST edges.
// Node re-reads TZ per Date call on the POSIX platforms tests run on; the
// suite feature-detects that the switch actually takes and skips (never
// silently passes a lie) where it doesn't.

const HOUR = 3_600_000;

// the project compiles against DOM types, so reach node's process via a cast
const proc = (globalThis as { process?: { env: Record<string, string | undefined> } })
  .process;

function withZone<T>(tz: string, fn: () => T): T {
  if (!proc) throw new Error("no process — guarded by tzSwitchWorks");
  const prev = proc.env.TZ;
  proc.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete proc.env.TZ;
    else proc.env.TZ = prev;
  }
}

const tzSwitchWorks =
  proc !== undefined &&
  withZone("Asia/Tokyo", () => new Date(2026, 0, 1).getTimezoneOffset() === -540);

describe.runIf(tzSwitchWorks)("streaks across timezones and DST", () => {
  it("Tokyo: crossing local midnight extends the streak even inside one UTC day", () => {
    withZone("Asia/Tokyo", () => {
      const evening = new Date(2026, 5, 1, 23, 30).getTime(); // Jun 1 14:30 UTC
      const smallHours = new Date(2026, 5, 2, 0, 30).getTime(); // Jun 1 15:30 UTC
      // same UTC day — exactly the case the old UTC boundary got wrong
      expect(Math.floor(evening / DAY)).toBe(Math.floor(smallHours / DAY));
      expect(localDayNumber(smallHours) - localDayNumber(evening)).toBe(1);
      const s1 = nextStreak({ count: 0, last: null }, dueAt(evening), [], evening);
      expect(nextStreak(s1, dueAt(smallHours), [], smallHours)).toEqual({
        count: 2,
        last: localDayNumber(smallHours),
      });
    });
  });

  it("New York spring forward: the 23-hour day still counts as exactly one day", () => {
    withZone("America/New_York", () => {
      const saturday = new Date(2026, 2, 7, 23, 30).getTime();
      const sunday = new Date(2026, 2, 8, 23, 30).getTime();
      expect(sunday - saturday).toBe(23 * HOUR); // DST really skipped an hour
      expect(localDayNumber(sunday) - localDayNumber(saturday)).toBe(1);
      expect(
        nextStreak(
          { count: 5, last: localDayNumber(saturday) },
          dueAt(sunday),
          [],
          sunday,
        ).count,
      ).toBe(6);
      // either side of the skipped 2am hour is still the same local day
      const before = new Date(2026, 2, 8, 1, 30).getTime();
      const after = new Date(2026, 2, 8, 3, 30).getTime();
      expect(localDayNumber(before)).toBe(localDayNumber(after));
    });
  });

  it("New York fall back: the 25-hour day still counts as exactly one day", () => {
    withZone("America/New_York", () => {
      const saturday = new Date(2026, 9, 31, 23, 30).getTime();
      const sunday = new Date(2026, 10, 1, 23, 30).getTime();
      expect(sunday - saturday).toBe(25 * HOUR); // DST really repeated an hour
      expect(localDayNumber(sunday) - localDayNumber(saturday)).toBe(1);
      expect(
        nextStreak(
          { count: 5, last: localDayNumber(saturday) },
          dueAt(sunday),
          [],
          sunday,
        ).count,
      ).toBe(6);
    });
  });

  it("v1 streak migration keeps yesterday's UTC day meaning yesterday", () => {
    for (const tz of ["America/New_York", "Asia/Tokyo"]) {
      withZone(tz, () => {
        // v1 recorded the UTC day index; the learner reviewed yesterday evening
        const yesterdayNoonLocal = new Date(2026, 5, 1, 12).getTime();
        const utcDayIndex = Math.floor(yesterdayNoonLocal / DAY);
        const migrated = migrateStreakToLocalDays({ count: 7, last: utcDayIndex });
        expect(migrated.count).toBe(7);
        expect(migrated.last).toBe(localDayNumber(yesterdayNoonLocal));
        // reviewing today extends, not resets — no streak loss on upgrade
        const todayNoonLocal = new Date(2026, 5, 2, 12).getTime();
        expect(
          nextStreak(migrated, dueAt(todayNoonLocal), [], todayNoonLocal).count,
        ).toBe(8);
      });
    }
  });
});
