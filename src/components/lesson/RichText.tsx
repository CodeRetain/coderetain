import { Fragment } from "react";
import type { Paragraph } from "../../types";
import { st } from "../../lib/style";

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
