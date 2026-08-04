import ts from "typescript";
import type { CodeDiagnostic, TestResult, TsCheck, TsSpec } from "../../types";
import { SANDBOX_DTS, TS_LIBS } from "./libs";

// The compiler half of the 'typescript' runtime: one in-memory program per
// submission, graded for type-level outcomes — diagnostics expected or
// forbidden, inferred types of named declarations, emitted-JS shape. Pure
// (no Worker, no DOM) so vitest exercises it directly with the real compiler;
// ts-worker.ts is the thin browser shell, adapter.ts the composition.

export interface TsCompileReply {
  /** The compiler itself failed — infrastructure, not a grading outcome. */
  fatal?: string;
  /** Every error-severity diagnostic, in source order. */
  diagnostics: CodeDiagnostic[];
  /** The spec's type-level checks, graded in order. */
  checks: TestResult[];
  /** No error diagnostics — the gate runtime execution waits behind. */
  typesOk: boolean;
  /** Emitted JS; null when the compiler produced nothing. */
  emitted: string | null;
}

/** What a transpile-only request answers with. No type-checking happens, so
 * `diagnostics` carries syntax errors alone — the framework runtimes want the
 * emitted JS, not a verdict on the types. */
export interface TsTranspileReply {
  fatal?: string;
  /** Emitted JS; null when the source could not be parsed at all. */
  code: string | null;
  diagnostics: CodeDiagnostic[];
}

const TARGETS: Record<NonNullable<TsSpec["target"]>, ts.ScriptTarget> = {
  es5: ts.ScriptTarget.ES5,
  es2015: ts.ScriptTarget.ES2015,
  es2016: ts.ScriptTarget.ES2016,
  es2017: ts.ScriptTarget.ES2017,
  es2018: ts.ScriptTarget.ES2018,
  es2019: ts.ScriptTarget.ES2019,
  es2020: ts.ScriptTarget.ES2020,
  es2021: ts.ScriptTarget.ES2021,
  es2022: ts.ScriptTarget.ES2022,
};

const SANDBOX_DTS_NAME = "/sandbox.d.ts";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

// lib source files are immutable and expensive to parse — cache across runs
const libCache = new Map<string, ts.SourceFile>();

export function gradeTs(
  code: string,
  spec: TsSpec | undefined,
  fileName = "main.ts",
): TsCompileReply {
  try {
    return compile(code, spec ?? {}, fileName);
  } catch (e) {
    return {
      fatal: "TypeScript compiler error: " + (e instanceof Error ? e.message : String(e)),
      diagnostics: [],
      checks: [],
      typesOk: false,
      emitted: null,
    };
  }
}

/**
 * JSX and TypeScript syntax out, plain JS in — no program, no lib files, no
 * type-checking. This is what the 'react' runtime composes in front of
 * execution so lessons can be written in the JSX learners actually ship,
 * and it reuses the compiler chunk the 'typescript' runtime already loads
 * rather than adding a second transform to the bundle.
 *
 * The classic JSX factory is deliberate: `React.createElement` needs `React`
 * in scope, which is exactly what the framework harness injects, so lesson
 * code carries no import statement the sandbox would have to resolve.
 */
export function transpileTsx(source: string, fileName = "main.jsx"): TsTranspileReply {
  // The extension decides whether the parser will even look at JSX, and item
  // labels are authored for the learner ('presence.js'), not for the
  // compiler. Parse as .tsx always; cite the label the learner sees.
  const main = "/" + fileName.replace(/\.[^./]*$/, "") + ".tsx";
  try {
    const out = ts.transpileModule(source, {
      fileName: main,
      reportDiagnostics: true,
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.React,
        jsxFactory: "React.createElement",
        jsxFragmentFactory: "React.Fragment",
      },
    });
    const diagnostics = (out.diagnostics ?? [])
      .filter((d) => d.category === ts.DiagnosticCategory.Error)
      .map((d) => formatDiag(d, main, fileName));
    return { code: diagnostics.length ? null : out.outputText, diagnostics };
  } catch (e) {
    return {
      fatal:
        "TypeScript transpile error: " + (e instanceof Error ? e.message : String(e)),
      code: null,
      diagnostics: [],
    };
  }
}

function compile(code: string, spec: TsSpec, fileName: string): TsCompileReply {
  const main = "/" + fileName;
  const targetName = spec.target ?? "es2020";
  const options: ts.CompilerOptions = {
    target: TARGETS[targetName] ?? ts.ScriptTarget.ES2020,
    lib: (spec.lib ?? [targetName]).map((l) => "lib." + l.toLowerCase() + ".d.ts"),
    strict: spec.strict ?? true,
    module: ts.ModuleKind.ESNext,
    skipLibCheck: true,
    types: [],
  };

  let emitted: string | null = null;
  const host: ts.CompilerHost = {
    fileExists: (f) => f === main || f === SANDBOX_DTS_NAME || TS_LIBS.has(f),
    readFile: (f) =>
      f === main ? code : f === SANDBOX_DTS_NAME ? SANDBOX_DTS : TS_LIBS.get(f),
    getSourceFile(f, languageVersion) {
      const version =
        typeof languageVersion === "object"
          ? languageVersion.languageVersion
          : languageVersion;
      if (f === main) return ts.createSourceFile(f, code, version, true);
      if (f === SANDBOX_DTS_NAME)
        return ts.createSourceFile(f, SANDBOX_DTS, version, true);
      const lib = TS_LIBS.get(f);
      if (lib === undefined) return undefined;
      const key = version + ":" + f;
      let sf = libCache.get(key);
      if (!sf) {
        sf = ts.createSourceFile(f, lib, version, true);
        libCache.set(key, sf);
      }
      return sf;
    },
    getDefaultLibFileName: (o) => "/" + ts.getDefaultLibFileName(o),
    getDefaultLibLocation: () => "/",
    writeFile: (f, text) => {
      if (f.endsWith(".js")) emitted = text;
    },
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (f) => f,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
  };

  const program = ts.createProgram([main, SANDBOX_DTS_NAME], options, host);
  const diagnostics = ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.category === ts.DiagnosticCategory.Error)
    .map((d) => formatDiag(d, main));
  program.emit();

  const sf = program.getSourceFile(main);
  const checker = program.getTypeChecker();
  const checks = gradeChecks(
    spec.checks ?? [{ kind: "no-errors" }],
    diagnostics,
    checker,
    sf,
    emitted,
  );
  return { diagnostics, checks, typesOk: diagnostics.length === 0, emitted };
}

/** `display` is what the learner's file is called on screen, which is not
 * always what the compiler was handed — a transpile parses `.tsx` whatever
 * the item labels its file. */
function formatDiag(
  d: ts.Diagnostic,
  main: string,
  display = main.slice(1),
): CodeDiagnostic {
  const message = ts.flattenDiagnosticMessageText(d.messageText, "\n  ");
  const length = d.length ?? 0;
  if (d.file && typeof d.start === "number") {
    const pos = d.file.getLineAndCharacterOfPosition(d.start);
    const name = d.file.fileName === main ? display : d.file.fileName.replace(/^\//, "");
    return {
      code: d.code,
      message,
      line: pos.line + 1,
      col: pos.character + 1,
      length,
      formatted: `${name}(${pos.line + 1},${pos.character + 1}): error TS${d.code}: ${message}`,
    };
  }
  return {
    code: d.code,
    message,
    line: 0,
    col: 0,
    length,
    formatted: `error TS${d.code}: ${message}`,
  };
}

function gradeChecks(
  checks: TsCheck[],
  diags: CodeDiagnostic[],
  checker: ts.TypeChecker,
  sf: ts.SourceFile | undefined,
  emitted: string | null,
): TestResult[] {
  const allFormatted = () => diags.map((d) => d.formatted).join("\n");
  return checks.map((c): TestResult => {
    switch (c.kind) {
      case "no-errors": {
        if (diags.length === 0) return { name: "type-check: no errors", pass: true };
        return { name: "type-check: no errors", pass: false, error: allFormatted() };
      }
      case "diagnostic": {
        const name = c.label ?? `type-check: expects error TS${c.code}`;
        if (diags.some((d) => d.code === c.code)) return { name, pass: true };
        const got = diags.length
          ? "got:\n" + allFormatted()
          : "the code type-checks clean";
        return { name, pass: false, error: `expected error TS${c.code} — ${got}` };
      }
      case "inferred-type": {
        const name = `inferred type of ${c.decl}`;
        const node = sf && findDecl(sf, c.decl);
        if (!node)
          return {
            name,
            pass: false,
            error: `no top-level declaration named '${c.decl}'`,
          };
        const actual = checker.typeToString(
          checker.getTypeAtLocation(node),
          node,
          ts.TypeFormatFlags.NoTruncation,
        );
        if (norm(actual) === norm(c.expected)) return { name, pass: true };
        return { name, pass: false, expected: c.expected, actual };
      }
      case "emit": {
        const name = c.label ?? "emitted JS";
        if (emitted === null) return { name, pass: false, error: "nothing was emitted" };
        for (const s of c.includes ?? []) {
          if (!emitted.includes(s))
            return {
              name,
              pass: false,
              error: `emitted JS should contain ${JSON.stringify(s)}`,
            };
        }
        for (const s of c.excludes ?? []) {
          if (emitted.includes(s))
            return {
              name,
              pass: false,
              error: `emitted JS should not contain ${JSON.stringify(s)}`,
            };
        }
        return { name, pass: true };
      }
    }
  });
}

/** Top-level variable, function, or class declaration by name — the surface
 * inferred-type checks assert on. */
function findDecl(sf: ts.SourceFile, name: string): ts.Node | undefined {
  for (const st of sf.statements) {
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.name.text === name) return d.name;
      }
    } else if (
      (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) &&
      st.name?.text === name
    ) {
      return st.name;
    }
  }
  return undefined;
}
