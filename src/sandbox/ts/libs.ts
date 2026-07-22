// The lib.d.ts set for the in-worker compiler host, bundled as raw strings so
// the host needs no filesystem and no network. The ?raw glob keeps them out of
// the main bundle: they ride in whatever chunk imports this module — the
// ts-worker chunk in the browser, vitest's transform pipeline in tests.
//
// dom/webworker/scripthost libs are deliberately absent: the grading sandbox
// has no DOM, so the type environment must not claim one. `console` exists at
// runtime because the harness injects it (worker-src.ts mkConsole), so it is
// declared here with exactly that surface.
const raw = import.meta.glob<string>(
  [
    "/node_modules/typescript/lib/lib.es*.d.ts",
    "/node_modules/typescript/lib/lib.decorators*.d.ts",
  ],
  { eager: true, query: "?raw", import: "default" },
);

/** Virtual lib filesystem: '/lib.es2020.d.ts' → file text. */
export const TS_LIBS: ReadonlyMap<string, string> = new Map(
  Object.entries(raw).map(([path, text]) => ["/" + path.split("/").pop()!, text]),
);

/** Ambient declarations for what the sandbox really provides. */
export const SANDBOX_DTS = `/** Injected by the grading harness — see src/sandbox/worker-src.ts. */
declare const console: {
  log(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  debug(...args: unknown[]): void;
};
`;
