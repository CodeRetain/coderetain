import { Fragment } from "react";
import type { Paragraph } from "../../types";
import { P } from "../../content/parse";
import { st } from "../../lib/style";
import ui from "../../styles/ui.module.css";

/** One paragraph's inline runs, without the paragraph. For callers that own
 * their own element and style it with a class rather than an inline string. */
export function Parts({ para }: { para: Paragraph }) {
  return (
    <>
      {para.map((part, i) =>
        part.code ? (
          <code key={i} className={ui.codeChip}>
            {part.s}
          </code>
        ) : (
          <Fragment key={i}>{part.s}</Fragment>
        ),
      )}
    </>
  );
}

/** An authored string that never went through the content parser — a callout
 * heading, a misconception's correction — with its backtick spans rendered as
 * code rather than printed. Authors write backticks wherever they name code;
 * a field that prints them verbatim shows the reader the markup. */
export function Inline({ text }: { text: string }) {
  return <Parts para={P([text])[0] ?? []} />;
}

// Renders the {plain|code} part arrays the content parser produces. Shared by
// the lesson, challenge instructions, and hints — just different styling.
export function RichText({
  paras,
  paraStyle,
  codeStyle,
}: {
  paras: Paragraph[];
  paraStyle: string;
  codeStyle: string;
}) {
  return (
    <>
      {paras.map((para, i) => (
        <p key={i} style={st(paraStyle)}>
          {para.map((part, j) =>
            part.code ? (
              <code key={j} style={st(codeStyle)}>
                {part.s}
              </code>
            ) : (
              <Fragment key={j}>{part.s}</Fragment>
            ),
          )}
        </p>
      ))}
    </>
  );
}
