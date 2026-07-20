import type { MemoryState, Streak } from "../types";

// localStorage persistence. The key and shape are kept compatible with the
// prototype so an existing user's progress survives the migration untouched.

export const STORAGE_KEY = "coderetain-v1";

export interface Persisted {
  v: 1;
  mem: Record<string, MemoryState>;
  clockOffset: number;
  streak: Streak;
  drafts: Record<string, string>;
}

export function probe(): boolean {
  try {
    localStorage.setItem("__cr_probe", "1");
    localStorage.removeItem("__cr_probe");
    return true;
  } catch {
    return false;
  }
}

export function load(): Omit<Persisted, "v"> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Persisted>;
    // Only v1 exists today; migrations slot in here when the shape changes.
    return {
      mem: s.mem || {},
      clockOffset: s.clockOffset || 0,
      streak: s.streak || { count: 0, last: null },
      drafts: s.drafts || {},
    };
  } catch {
    // corrupt json -> boot fresh, don't throw
    return null;
  }
}

export function save(data: Omit<Persisted, "v">): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, ...data }));
  } catch {
    /* quota / private mode: in-memory only */
  }
}

export function clear(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}
