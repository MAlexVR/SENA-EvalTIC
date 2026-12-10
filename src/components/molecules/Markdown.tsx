import { Fragment } from "react";
import { parseMarkdown, type Inline } from "@/lib/markdown";

function enLinea(partes: Inline[], enlaces: boolean): React.ReactNode {
  return partes.map((p, i) => {
    if (typeof p === "string") return <Fragment key={i}>{p}</Fragment>;
    if (p.t === "code")
      return (
        <code key={i} className="rounded bg-sena-gray-light px-1 py-0.5 font-mono text-[0.9em] break-words">
          {p.text}
        </code>
      );
    if (p.t !== "a") {
      const Marca = p.t === "b" ? "strong" : "em";
      return <Marca key={i}>{enLinea(p.c, enlaces)}</Marca>;
    }
    // During the exam a link is shown, not followed: leaving counts as an incident
    return enlaces ? (
      <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
        {enLinea(p.c, enlaces)}
      </a>
    ) : (
      <Fragment key={i}>
        {enLinea(p.c, enlaces)} ({p.href})
      </Fragment>
    );
  });
}

/** Renders the limited Markdown of questions. Never injects HTML. */
export function Markdown({ texto, enlaces = false }: { texto: string; enlaces?: boolean }) {
  const bloques = parseMarkdown(texto ?? "");
  // One paragraph is rendered bare, exactly like the plain text it was
  if (bloques.length === 1 && bloques[0].t === "p") return <>{enLinea(bloques[0].c, enlaces)}</>;

  return (
    <div className="space-y-2 font-normal">
      {bloques.map((b, i) => {
        if (b.t === "p") return <p key={i}>{enLinea(b.c, enlaces)}</p>;
        if (b.t === "code")
          return (
            <pre key={i} className="overflow-x-auto rounded-md bg-sena-gray-light p-3 font-mono text-sm leading-relaxed">
              <code>{b.text}</code>
            </pre>
          );
        if (b.t === "table")
          return (
            <div key={i} className="overflow-x-auto">
              <table className="border-collapse text-sm">
                <thead>
                  <tr>
                    {b.head.map((c, j) => (
                      <th key={j} className="border border-sena-gray-dark/20 bg-sena-gray-light px-2.5 py-1 text-left">
                        {enLinea(c, enlaces)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((fila, j) => (
                    <tr key={j}>
                      {fila.map((c, k) => (
                        <td key={k} className="border border-sena-gray-dark/20 px-2.5 py-1">
                          {enLinea(c, enlaces)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        const Lista = b.t === "ul" ? "ul" : "ol";
        return (
          <Lista key={i} className={`space-y-1 pl-5 ${b.t === "ul" ? "list-disc" : "list-decimal"}`}>
            {b.items.map((item, j) => (
              <li key={j}>{enLinea(item, enlaces)}</li>
            ))}
          </Lista>
        );
      })}
    </div>
  );
}
