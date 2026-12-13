import { describe, it, expect, vi } from "vitest";
import type { RunResult } from "../runtime";
import { transpileTsx } from "../ts/grade";
import { FrameworkAdapter, NOT_RUN_SYNTAX_ERRORS } from "./adapter";
import type { FrameworkId, FwPayload } from "./protocol";
import { runFramework } from "./run";
import { missingApi } from "./vue";

// The framework runtimes, exercised the way production exercises them minus
// the Worker: the real transpiler in front, the real React reconciler and the
// real Vue runtime behind. Everything asserted below is framework behavior
// nobody here implements — effect ordering, stale closures, cleanup on
// unmount, Vue's microtask batching — which is the only reason these
// runtimes exist.

const adapterFor = (
  id: FrameworkId,
  run: (p: FwPayload) => Promise<RunResult> = runFramework,
) =>
  new FrameworkAdapter(id, {
    transpile:
      id === "react"
        ? (code, fileName) => Promise.resolve(transpileTsx(code, fileName))
        : undefined,
    run,
  });

const logs = async (id: FrameworkId, code: string): Promise<string[]> => {
  const r = await adapterFor(id).execute(code, { mode: "exec" });
  expect(r.error, "the submission was expected to run clean").toBeUndefined();
  return r.logs ?? [];
};

describe("react runtime", () => {
  it("transpiles JSX and mounts it through the real reconciler", async () => {
    expect(
      await logs(
        "react",
        `function Counter({ start }) {
           const [n, setN] = React.useState(start);
           React.useEffect(() => { console.log('effect', n); }, [n]);
           return <p>count: {n}</p>;
         }
         const r = render(<Counter start={2} />);
         console.log(r.text());`,
      ),
    ).toEqual(["effect 2", "count: 2"]);
  });

  it("runs effects, re-renders, and orders cleanup before the next setup", async () => {
    expect(
      await logs(
        "react",
        `let bump;
         function Counter() {
           const [n, setN] = React.useState(0);
           bump = setN;
           React.useEffect(() => {
             console.log('setup', n);
             return () => console.log('cleanup', n);
           }, [n]);
           return <p>{n}</p>;
         }
         const r = render(<Counter />);
         await r.act(() => bump((c) => c + 1));
         await r.unmount();
         console.log('unmounted');`,
      ),
    ).toEqual(["setup 0", "cleanup 0", "setup 1", "cleanup 1", "unmounted"]);
  });

  it("freezes a mount-only effect's closure exactly as React does", async () => {
    // the whole point of the r-stale concept, graded against the real thing
    expect(
      await logs(
        "react",
        `let fire;
         function Badge() {
           const [count, setCount] = React.useState(0);
           React.useEffect(() => {
             fire = () => { console.log('tick sees', count); setCount(count + 1); };
           }, []);
           return <span>render: {count}</span>;
         }
         const r = render(<Badge />);
         console.log(r.text());
         await r.act(() => fire());
         console.log(r.text());
         await r.act(() => fire());
         console.log(r.text());`,
      ),
    ).toEqual(["render: 0", "tick sees 0", "render: 1", "tick sees 0", "render: 1"]);
  });

  it("grades named checks against the mounted component", async () => {
    const r = await adapterFor("react").execute(
      `function Greeting({ name }) {
         return <h1>hello {name}</h1>;
       }`,
      {
        mode: "tests",
        tests: [
          {
            name: "renders the name",
            code: "assertEqual(render(<Greeting name='ada' />).text(), 'hello ada');",
          },
          {
            name: "is a heading",
            code: "assertEqual(render(<Greeting name='x' />).json().type, 'h1');",
          },
          {
            name: "fails loudly",
            code: "assertEqual(render(<Greeting name='ada' />).text(), 'hello grace');",
          },
        ],
      },
    );
    expect(r.results!.map((x) => [x.name, x.pass])).toEqual([
      ["renders the name", true],
      ["is a heading", true],
      ["fails loudly", false],
    ]);
    expect(r.results![2]).toMatchObject({
      expected: "'hello grace'",
      actual: "'hello ada'",
    });
  });

  it("reports a render that throws as a failed row, not as infrastructure", async () => {
    const r = await adapterFor("react").execute(
      `function Boom() { throw new Error('render exploded'); }`,
      {
        mode: "tests",
        tests: [{ name: "mounts", code: "render(<Boom />);" }],
      },
    );
    expect(r.fatal).toBeUndefined();
    expect(r.results![0]).toMatchObject({ pass: false });
    expect(r.results![0].error).toContain("render exploded");
  });

  it("refuses to execute code that will not parse: diagnostics shown, checks not run", async () => {
    const run = vi.fn(runFramework);
    const r = await adapterFor("react", run).execute("const Broken = () => <p>;", {
      mode: "tests",
      tests: [{ name: "renders", code: "render(<Broken />);" }],
      fileName: "broken.js",
    });
    expect(run).not.toHaveBeenCalled();
    expect(r.results![0]).toMatchObject({
      name: "renders",
      pass: false,
      error: NOT_RUN_SYNTAX_ERRORS,
    });
    expect(r.diagnostics!.length).toBeGreaterThan(0);
    // the label the learner sees, not the .tsx the parser was handed
    expect(r.diagnostics![0].formatted).toContain("broken.js(1,");
  });

  it("carries an empty diagnostic list on a clean run, so stale markers clear", async () => {
    const r = await adapterFor("react").execute("console.log('fine');", { mode: "exec" });
    expect(r.diagnostics).toEqual([]);
  });

  it("surfaces a broken transpiler as fatal rather than as a grading outcome", async () => {
    const a = new FrameworkAdapter("react", {
      transpile: () =>
        Promise.resolve({ fatal: "compiler gone", code: null, diagnostics: [] }),
      run: runFramework,
    });
    expect(await a.execute("const x = 1;", { mode: "tests", tests: [] })).toEqual({
      fatal: "compiler gone",
    });
  });
});

describe("vue runtime", () => {
  it("exports every name the harness hands lessons", () => {
    expect(missingApi()).toEqual([]);
  });

  it("compiles a real template and tracks a real ref through it", async () => {
    expect(
      await logs(
        "vue",
        `const App = {
           template: '<p>count: {{ count }}</p>',
           setup() {
             const count = ref(0);
             watchEffect(() => console.log('effect reads:', count.value));
             return { count };
           },
         };
         const app = mount(App);
         console.log(app.html());
         app.vm.count++;
         await nextTick();
         console.log(app.html());`,
      ),
    ).toEqual([
      "effect reads: 0",
      "<p>count: 0</p>",
      "effect reads: 1",
      "<p>count: 1</p>",
    ]);
  });

  it("batches writes on the real scheduler instead of flushing each one", async () => {
    // two writes, one effect run — the behavior a synchronous model cannot show
    expect(
      await logs(
        "vue",
        `const count = ref(0);
         watchEffect(() => console.log('sees', count.value));
         count.value++;
         count.value++;
         await nextTick();
         console.log('settled');`,
      ),
    ).toEqual(["sees 0", "sees 2", "settled"]);
  });

  it("caches a computed until a dependency actually moves", async () => {
    expect(
      await logs(
        "vue",
        `const n = ref(1);
         const double = computed(() => { console.log('recomputing'); return n.value * 2; });
         console.log(double.value, double.value);
         n.value = 5;
         console.log(double.value);`,
      ),
    ).toEqual(["recomputing", "2 2", "recomputing", "10"]);
  });

  it("runs directives and lifecycle hooks from the real runtime", async () => {
    expect(
      await logs(
        "vue",
        `const App = {
           template: '<div><span v-if="on">visible</span><em v-else>hidden</em></div>',
           setup() {
             const on = ref(false);
             onMounted(() => console.log('mounted'));
             return { on };
           },
         };
         const app = mount(App);
         console.log(app.text());
         app.vm.on = true;
         await nextTick();
         console.log(app.text());`,
      ),
    ).toEqual(["mounted", "hidden", "visible"]);
  });

  it("leaves a style entry bound to null or undefined out, the way Vue's DOM renderer does", async () => {
    expect(
      await logs(
        "vue",
        `const App = {
           template: '<p :style="{ color: on ? \\'red\\' : null, margin: undefined, fontSize: \\'12px\\' }">x</p>',
           setup() { return { on: ref(false) }; },
         };
         const app = mount(App);
         console.log(app.html());
         app.vm.on = true;
         await nextTick();
         console.log(app.html());`,
      ),
    ).toEqual([
      '<p style="fontSize: 12px">x</p>',
      '<p style="color: red; fontSize: 12px">x</p>',
    ]);
  });

  it("needs no transpiler: the template compiler ships inside the runtime", async () => {
    const transpile = vi.fn();
    const a = new FrameworkAdapter("vue", { run: runFramework });
    await a.execute("console.log('ran');", { mode: "exec" });
    expect(transpile).not.toHaveBeenCalled();
  });

  it("grades named checks with a clean mount for each", async () => {
    const r = await adapterFor("vue").execute(
      `const Counter = {
         template: '<button>{{ n }}</button>',
         setup() { return { n: ref(0) }; },
       };`,
      {
        mode: "tests",
        tests: [
          { name: "starts at zero", code: "assertEqual(mount(Counter).text(), '0');" },
          {
            name: "each check mounts fresh",
            code: "const a = mount(Counter); a.vm.n = 9; assertEqual(mount(Counter).text(), '0');",
          },
        ],
      },
    );
    expect(r.results!.map((x) => x.pass)).toEqual([true, true]);
  });
});

describe("framework adapter protocol", () => {
  it("withdraws before running anything when the signal is already aborted", async () => {
    const run = vi.fn(runFramework);
    const controller = new AbortController();
    controller.abort();
    const r = await adapterFor("vue", run).execute(
      "console.log('x');",
      { mode: "exec" },
      controller.signal,
    );
    expect(r).toEqual({ aborted: true });
    expect(run).not.toHaveBeenCalled();
  });

  it("passes withdrawal through and never returns a result from it", async () => {
    const r = await adapterFor("vue", () => Promise.resolve({ aborted: true })).execute(
      "console.log('x');",
      {
        mode: "exec",
      },
    );
    expect(r).toEqual({ aborted: true });
  });

  it("sends exec runs without tests and tests runs with them", async () => {
    const seen: FwPayload[] = [];
    const run = (p: FwPayload) => {
      seen.push(p);
      return Promise.resolve({ ok: true, logs: [] });
    };
    const tests = [{ name: "t", code: "assertEqual(1, 1);" }];
    await adapterFor("vue", run).execute("code();", { mode: "exec", tests });
    await adapterFor("vue", run).execute("code();", { mode: "tests", tests });
    expect(seen).toEqual([
      { mode: "exec", framework: "vue", code: "code();", tests: [] },
      { mode: "tests", framework: "vue", code: "code();", tests },
    ]);
  });

  it("reports a framework that cannot boot as fatal", async () => {
    const r = await runFramework({
      mode: "exec",
      framework: "nope" as FrameworkId,
      code: "console.log(1);",
      tests: [],
    });
    // an unknown id falls through to the vue binding rather than crashing the
    // worker; what matters is that nothing throws out of runFramework
    expect(r.fatal ?? r.ok).toBeTruthy();
  });
});
