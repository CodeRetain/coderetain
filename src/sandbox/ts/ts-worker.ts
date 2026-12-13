// Browser shell of the TypeScript compiler: gradeTs behind postMessage, built
// by Vite as its own chunk (dist/ts-worker-<hash>.js) that only loads when a
// typescript-runtime item starts. This worker never executes learner code —
// it parses, checks, and emits only — so unlike /sandbox-worker.js it gets no
// eval allowance: its deploy CSP is default-src 'none' with nothing added,
// and the content hash lets it cache forever (public/_headers and vercel.json
// match the whole /ts-worker-* family). The global shadowing below is the
// same defense-in-depth the sandbox worker uses; the compiler needs no I/O
// because its lib files ship inside this chunk (libs.ts).
import { gradeTs, transpileTsx } from "./grade";
import type { TsSpec } from "../../types";

export interface TsWorkerRequest {
  seq: number;
  /** 'compile' type-checks and emits for the typescript runtime; 'transpile'
   * strips JSX and TS syntax for the react runtime, with no type-checking and
   * no lib files touched. Absent means compile. */
  kind?: "compile" | "transpile";
  code: string;
  spec?: TsSpec;
  fileName?: string;
  /** Inject the dom runtime's deadline checks while transpiling. The harness
   * iframe shares the main thread, so a sync loop cannot be preempted there —
   * this transform is the sync-loop guarantee. Transpile requests only. */
  guard?: boolean;
}

(function shadow() {
  const blocked = [
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "EventSource",
    "importScripts",
    "indexedDB",
    "caches",
  ];
  // see dom/shadow.ts: the prototypes that own one are overwritten too, and
  // non-configurable, so neither delete nor a prototype read restores it
  const shadow = { value: undefined, writable: true, configurable: false };
  for (const name of blocked) {
    for (let p = Object.getPrototypeOf(self); p; p = Object.getPrototypeOf(p)) {
      if (!Object.prototype.hasOwnProperty.call(p, name)) continue;
      try {
        Object.defineProperty(p, name, shadow);
      } catch {
        /* pinned down on the prototype: the CSP still covers it */
      }
    }
    try {
      Object.defineProperty(self, name, shadow);
    } catch {
      try {
        (self as unknown as Record<string, unknown>)[name] = undefined;
      } catch {
        /* pinned down: the response-header CSP still covers it */
      }
    }
  }
})();

const ctx = self as unknown as {
  onmessage: ((e: { data: TsWorkerRequest }) => void) | null;
  postMessage(v: unknown): void;
};

ctx.onmessage = (e) => {
  const { seq, kind, code, spec, fileName, guard } = e.data;
  // neither entry point throws — compiler crashes come back as `fatal`
  ctx.postMessage(
    kind === "transpile"
      ? { seq, ...transpileTsx(code, fileName, guard) }
      : { seq, ...gradeTs(code, spec, fileName) },
  );
};
