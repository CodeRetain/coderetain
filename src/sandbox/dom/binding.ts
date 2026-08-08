import axeCore from "axe-core";
import { computeAccessibleName, getRole } from "dom-accessibility-api";
import { RUNTIME_BUDGET_MS } from "../runtime";
import type { FrameworkBinding } from "../fw/harness";

// The harness-page binding: what a dom-runtime item's code and tests see in
// scope, kept deliberately tiny. The page's real `document` and `window` are
// simply present — learner code runs in the iframe's own realm — so the
// binding adds vocabulary rather than wrapping the platform. The a11y
// vocabulary is axe-core and dom-accessibility-api, versions pinned exactly
// in package.json: never a homemade accessible-name algorithm, and an axe
// upgrade is a calibration event (docs/decisions.md).

/** One axe violation, flattened to what an assertion actually reads: the rule
 * id, axe's impact ranking, and one CSS target per offending node. */
export interface AxeViolation {
  id: string;
  impact: string | null;
  nodes: string[];
}

declare const self: Window & { __crDeadline?: number };

const STYLE_MARK = "data-cr-css";

/** `await` two rAFs and a macrotask — the layout-and-paint sibling of the fw
 * harness's flush(): style recalc and layout from this tick's mutations have
 * landed by the time it resolves. */
const tick = (): Promise<void> =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(resolve, 0);
      });
    });
  });

/**
 * The dom runtime's FrameworkBinding. `reset()` runs before every invoke —
 * each named check starts from an emptied body, a fresh `root`, no injected
 * stylesheets, and a fresh loop-guard deadline, so a slow-but-legal suite is
 * budgeted per check the way every other runtime budgets per run.
 */
export function domBinding(): FrameworkBinding {
  const binding: FrameworkBinding = {
    globals: {},
    reset() {
      for (const s of Array.from(document.querySelectorAll(`style[${STYLE_MARK}]`)))
        s.remove();
      document.body.innerHTML = "";
      const root = document.createElement("div");
      document.body.appendChild(root);
      self.__crDeadline = Date.now() + RUNTIME_BUDGET_MS.dom;
      binding.globals = {
        /** A fresh mount point in the page body, replaced every invoke. */
        root,
        /** Append a stylesheet scoped to this run; reset removes it. */
        css(text: string) {
          const style = document.createElement("style");
          style.setAttribute(STYLE_MARK, "");
          style.textContent = text;
          document.head.appendChild(style);
          return style.sheet;
        },
        tick,
        /** Run axe-core over `target` (default: this run's root), optionally
         * restricted to named rules, resolving flattened violations. */
        async axe(
          target?: Element | Document,
          ruleIds?: string[],
        ): Promise<AxeViolation[]> {
          const options: axeCore.RunOptions = ruleIds?.length
            ? { runOnly: { type: "rule", values: ruleIds } }
            : {};
          const result = await axeCore.run(
            (target ?? root) as axeCore.ElementContext,
            options,
          );
          return result.violations.map((v) => ({
            id: v.id,
            impact: v.impact ?? null,
            nodes: v.nodes.map((n) => n.target.join(" ")),
          }));
        },
        /** The computed accessible name, per the AccName spec implementation. */
        nameOf: (el: Element) => computeAccessibleName(el),
        /** The computed ARIA role, explicit or implicit. */
        roleOf: (el: Element) => getRole(el),
      };
    },
  };
  return binding;
}
