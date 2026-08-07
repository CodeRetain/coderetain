import ts from "typescript";
import type { CodeDiagnostic } from "../../types";

// The transpile half of the compiler, in its own module because it needs
// none of the bundled lib files: transpileModule parses one source file and
// emits, no program, no type-checking. That independence is load-bearing —
// libs.ts rides on import.meta.glob, which only exists under Vite's
// transform, while this module also runs under the Playwright runner (the
// dom e2e specs transpile through the same function the adapter composes,
// so what the browser suite proves is the deployed pipeline).

/** What a transpile-only request answers with. No type-checking happens, so
 * `diagnostics` carries syntax errors alone — the framework runtimes want the
 * emitted JS, not a verdict on the types. */
export interface TsTranspileReply {
  fatal?: string;
  /** Emitted JS; null when the source could not be parsed at all. */
  code: string | null;
  diagnostics: CodeDiagnostic[];
}

/** The message the injected deadline check throws with. The dom harness is a
 * same-origin iframe on the main thread: `worker.terminate()` has no
 * equivalent there, and a parent watchdog cannot fire while a synchronous
 * loop spins, so the guard below is what the sync-loop guarantee actually is.
 * The wording matches the budget in RUNTIME_BUDGET_MS.dom. */
export const LOOP_GUARD_MESSAGE = "execution terminated at 4s";

/**
 * `if (typeof __crDeadline === "number" && Date.now() > __crDeadline) throw
 * new RangeError(LOOP_GUARD_MESSAGE)` as an AST, built fresh per emit —
 * transplanting parsed nodes between files corrupts positions.
 */
function loopGuardCheck(f: ts.NodeFactory): ts.Statement {
  const deadline = () => f.createIdentifier("__crDeadline");
  return f.createIfStatement(
    f.createBinaryExpression(
      f.createBinaryExpression(
        f.createTypeOfExpression(deadline()),
        f.createToken(ts.SyntaxKind.EqualsEqualsEqualsToken),
        f.createStringLiteral("number"),
      ),
      f.createToken(ts.SyntaxKind.AmpersandAmpersandToken),
      f.createBinaryExpression(
        f.createCallExpression(
          f.createPropertyAccessExpression(f.createIdentifier("Date"), "now"),
          undefined,
          [],
        ),
        f.createToken(ts.SyntaxKind.GreaterThanToken),
        deadline(),
      ),
    ),
    f.createThrowStatement(
      f.createNewExpression(f.createIdentifier("RangeError"), undefined, [
        f.createStringLiteral(LOOP_GUARD_MESSAGE),
      ]),
    ),
  );
}

/**
 * Injects the deadline check into every loop body and every function-like
 * body's preamble. The dom runtime routes submissions and check bodies
 * through this: the harness page shares the main thread, so a `while(true)`
 * there cannot be preempted — the transform makes the code police its own
 * deadline instead. It changes semantics only for code that was already dead.
 */
function loopGuardTransformer(
  ctx: ts.TransformationContext,
): ts.Transformer<ts.SourceFile> {
  const f = ctx.factory;
  const guarded = (body: ts.Statement): ts.Block =>
    f.createBlock(
      [loopGuardCheck(f), ...(ts.isBlock(body) ? body.statements : [body])],
      true,
    );
  const visit = (node: ts.Node): ts.Node => {
    node = ts.visitEachChild(node, visit, ctx);
    if (ts.isIterationStatement(node, false)) {
      if (ts.isForStatement(node))
        return f.updateForStatement(
          node,
          node.initializer,
          node.condition,
          node.incrementor,
          guarded(node.statement),
        );
      if (ts.isForInStatement(node))
        return f.updateForInStatement(
          node,
          node.initializer,
          node.expression,
          guarded(node.statement),
        );
      if (ts.isForOfStatement(node))
        return f.updateForOfStatement(
          node,
          node.awaitModifier,
          node.initializer,
          node.expression,
          guarded(node.statement),
        );
      if (ts.isWhileStatement(node))
        return f.updateWhileStatement(node, node.expression, guarded(node.statement));
      if (ts.isDoStatement(node))
        return f.updateDoStatement(node, guarded(node.statement), node.expression);
    }
    if (ts.isArrowFunction(node)) {
      const body = ts.isBlock(node.body)
        ? guarded(node.body)
        : f.createBlock([loopGuardCheck(f), f.createReturnStatement(node.body)], true);
      return f.updateArrowFunction(
        node,
        node.modifiers,
        node.typeParameters,
        node.parameters,
        node.type,
        node.equalsGreaterThanToken,
        body,
      );
    }
    if (
      (ts.isFunctionDeclaration(node) ||
        ts.isFunctionExpression(node) ||
        ts.isMethodDeclaration(node) ||
        ts.isConstructorDeclaration(node) ||
        ts.isGetAccessorDeclaration(node) ||
        ts.isSetAccessorDeclaration(node)) &&
      node.body
    ) {
      const body = guarded(node.body);
      if (ts.isFunctionDeclaration(node))
        return f.updateFunctionDeclaration(
          node,
          node.modifiers,
          node.asteriskToken,
          node.name,
          node.typeParameters,
          node.parameters,
          node.type,
          body,
        );
      if (ts.isFunctionExpression(node))
        return f.updateFunctionExpression(
          node,
          node.modifiers,
          node.asteriskToken,
          node.name,
          node.typeParameters,
          node.parameters,
          node.type,
          body,
        );
      if (ts.isMethodDeclaration(node))
        return f.updateMethodDeclaration(
          node,
          node.modifiers,
          node.asteriskToken,
          node.name,
          node.questionToken,
          node.typeParameters,
          node.parameters,
          node.type,
          body,
        );
      if (ts.isConstructorDeclaration(node))
        return f.updateConstructorDeclaration(
          node,
          node.modifiers,
          node.parameters,
          body,
        );
      if (ts.isGetAccessorDeclaration(node))
        return f.updateGetAccessorDeclaration(
          node,
          node.modifiers,
          node.name,
          node.parameters,
          node.type,
          body,
        );
      return f.updateSetAccessorDeclaration(
        node,
        node.modifiers,
        node.name,
        node.parameters,
        body,
      );
    }
    return node;
  };
  return (sf) => ts.visitEachChild(sf, visit, ctx);
}

/**
 * JSX and TypeScript syntax out, plain JS in — no program, no lib files, no
 * type-checking. This is what the 'react' runtime composes in front of
 * execution so lessons can be written in the JSX learners actually ship,
 * and it reuses the compiler chunk the 'typescript' runtime already loads
 * rather than adding a second transform to the bundle. The 'dom' runtime
 * routes through it too, with `loopGuard` set — see loopGuardTransformer.
 *
 * The classic JSX factory is deliberate: `React.createElement` needs `React`
 * in scope, which is exactly what the framework harness injects, so lesson
 * code carries no import statement the sandbox would have to resolve.
 */
export function transpileTsx(
  source: string,
  fileName = "main.jsx",
  loopGuard = false,
): TsTranspileReply {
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
      transformers: loopGuard ? { before: [loopGuardTransformer] } : undefined,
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

/** `display` is what the learner's file is called on screen, which is not
 * always what the compiler was handed — a transpile parses `.tsx` whatever
 * the item labels its file. */
export function formatDiag(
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
