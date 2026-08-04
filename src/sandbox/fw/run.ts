import type { RunResult } from "../runtime";
import { runHarness, type FrameworkBinding } from "./harness";
import type { FrameworkId, FwPayload } from "./protocol";
import { reactBinding } from "./react";
import { vueBinding } from "./vue";

// The executable core of the framework runtimes: pure, DOM-free, and free of
// any Worker reference, so vitest drives the real React and the real Vue
// in-process — which is what lets selftest calibrate framework content the
// same way it calibrates everything else. fw-worker.ts is the browser shell
// around this function; adapter.ts is the composition.
//
// Both frameworks are imported statically on purpose. The worker's deploy CSP
// is `default-src 'none'`, so a dynamic import would resolve to a second
// chunk the worker is not allowed to fetch; one file is the only shape that
// survives its own policy. The two runtimes together are a rounding error
// next to the compiler chunk, and the worker is fetched only when a
// framework item is actually graded.

const cache = new Map<FrameworkId, FrameworkBinding>();

const bindingFor = (id: FrameworkId): FrameworkBinding => {
  let b = cache.get(id);
  if (!b) {
    b = id === "react" ? reactBinding() : vueBinding();
    cache.set(id, b);
  }
  return b;
};

/**
 * Grade one framework submission. Never rejects: a framework that fails to
 * boot is infrastructure (`fatal`), a submission that throws is a failed run
 * or a failed row. Bindings are cached per framework and reset before every
 * execution, so a tests pass starts each named check from a clean mount.
 */
export async function runFramework(payload: FwPayload): Promise<RunResult> {
  let binding: FrameworkBinding;
  try {
    binding = bindingFor(payload.framework);
  } catch (e) {
    return {
      fatal: `the ${payload.framework} runtime failed to start: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
  try {
    return await runHarness(payload, binding);
  } catch (e) {
    // runHarness contains learner failures itself; reaching here means the
    // harness or the framework broke, which is not a grading outcome
    return {
      fatal: `the ${payload.framework} runtime failed: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}
