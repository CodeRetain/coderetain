import type { NamedTest } from "../../types";

// Wire shape of the framework sandbox, kept in its own module so the adapter
// (main thread) and the worker can both name it without either pulling the
// other's module graph in. The framework runtimes execute learner code, so
// unlike the TypeScript compiler worker their worker is disposable: one per
// run, terminated on every exit path. See docs/SANDBOX.md.

/** Which framework the harness boots for a run. */
export type FrameworkId = "react" | "vue";

export type FwPayload = {
  mode: "exec" | "tests";
  framework: FrameworkId;
  code: string;
  tests: NamedTest[];
};
