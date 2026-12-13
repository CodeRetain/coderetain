import { describe, it, expect, vi, beforeAll } from "vitest";
import { createElement } from "react";
import TestRenderer, { act, type ReactTestRenderer } from "react-test-renderer";

// The textarea fallback is for one failed editor construction, not for the
// rest of the session: the next item gets another try at CodeMirror.

vi.mock("./codemirror", () => ({
  createEditor: vi.fn(),
  applyDiagnostics: vi.fn(),
}));

import { createEditor } from "./codemirror";
import { useCodeMirror } from "./useCodeMirror";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

function Probe({ itemKey }: { itemKey: string }) {
  const { parent, failed } = useCodeMirror({
    itemKey,
    epoch: 0,
    doc: "",
    diagnostics: [],
    onRun: () => undefined,
    onChange: () => undefined,
  });
  return failed ? createElement("textarea") : createElement("div", { ref: parent });
}

describe("useCodeMirror's fallback", () => {
  it("gives the next item a fresh editor after one construction failed", async () => {
    vi.mocked(createEditor)
      .mockImplementationOnce(() => {
        throw new Error("constructor threw");
      })
      .mockImplementation(() => ({ destroy: vi.fn() }) as never);

    let r!: ReactTestRenderer;
    await act(async () => {
      r = TestRenderer.create(createElement(Probe, { itemKey: "a" }), {
        createNodeMock: () => ({}),
      });
    });
    expect(r.root.findAllByType("textarea")).toHaveLength(1);

    await act(async () => {
      r.update(createElement(Probe, { itemKey: "b" }));
    });
    expect(createEditor).toHaveBeenCalledTimes(2);
    expect(r.root.findAllByType("textarea")).toHaveLength(0);
  });
});
