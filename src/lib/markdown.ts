/**
 * Limited Markdown for question stems, options and feedback: bold, italics,
 * inline code, code blocks, lists, tables and web links. Everything else,
 * HTML included, stays literal text, so plain-text banks look as before.
 */
export type Inline =
  | string
  | { t: "b" | "i"; c: Inline[] }
  | { t: "code"; text: string }
  | { t: "a"; href: string; c: Inline[] };

export type Bloque =
  | { t: "p"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] }
  | { t: "code"; text: string };

// Bounded repetitions: unmatched delimiters must not make parsing quadratic
// Order matters: escapes, code, link, bold, italics. Emphasis never starts or
// ends inside a word nor next to a space ("a*b*c" and "5 * 3" stay literal)
const TOKEN = new RegExp(
  [
    "\\\\([*_`|[\\]])",
    "`([^`\\n]+)`",
    String.raw`\[([^\[\]\n]{1,500})\]\(((?:https?:\/\/|mailto:)[^\s()]{1,2000})\)`,
    String.raw`(?<![\p{L}\p{N}*_])(\*\*|__)(?=\S)([\s\S]{0,500}?\S)\5(?![\p{L}\p{N}])`,
    String.raw`(?<![\p{L}\p{N}*_])([*_])(?=[^\s*_])((?:[^\n]{0,500}?[^\s*_])??)\7(?![\p{L}\p{N}*_])`,
  ].join("|"),
  "u",
);

function enLinea(texto: string): Inline[] {
  const partes: Inline[] = [];
  const agregar = (p: Inline) => {
    const ultima = partes.length - 1;
    if (typeof p === "string" && typeof partes[ultima] === "string") partes[ultima] += p;
    else if (p !== "") partes.push(p);
  };
  let resto = texto;
  let m: RegExpExecArray | null;
  while ((m = TOKEN.exec(resto))) {
    agregar(resto.slice(0, m.index));
    const [todo, escape, codigo, etiqueta, href, fuerte, negrita, enfasis, cursiva] = m;
    if (escape) agregar(escape);
    else if (codigo !== undefined) agregar({ t: "code", text: codigo });
    else if (href) agregar({ t: "a", href, c: enLinea(etiqueta) });
    else if (fuerte) agregar({ t: "b", c: enLinea(negrita) });
    else if (enfasis && cursiva) agregar({ t: "i", c: enLinea(cursiva) });
    else agregar(todo);
    resto = resto.slice(m.index + todo.length);
  }
  agregar(resto);
  return partes;
}

const VINETA = /^\s*[-*]\s+(.*)$/;
const NUMERO = /^\s*\d+\.\s+(.*)$/;
const FILA = /^\s*\|.*\|\s*$/;
const SEPARADOR = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/;
const CERCA = /^\s*```/;

const celdas = (fila: string) =>
  fila.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => enLinea(c.trim()));

export function parseMarkdown(texto: string): Bloque[] {
  // Stored banks may hold numbers where text is expected
  const lineas = String(texto ?? "").replace(/\r\n?/g, "\n").split("\n");
  const bloques: Bloque[] = [];
  let parrafo: string[] = [];
  const cerrar = () => {
    const junto = parrafo.join("\n").trim();
    if (junto) bloques.push({ t: "p", c: enLinea(junto) });
    parrafo = [];
  };

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    if (CERCA.test(linea)) {
      cerrar();
      const codigo: string[] = [];
      while (++i < lineas.length && !CERCA.test(lineas[i])) codigo.push(lineas[i]);
      bloques.push({ t: "code", text: codigo.join("\n") });
      continue;
    }
    if (FILA.test(linea) && SEPARADOR.test(lineas[i + 1] ?? "")) {
      cerrar();
      const rows: Inline[][][] = [];
      for (i += 2; i < lineas.length && FILA.test(lineas[i]); i++) rows.push(celdas(lineas[i]));
      i--;
      bloques.push({ t: "table", head: celdas(linea), rows });
      continue;
    }
    // A list needs two items: a lone "1. …" or "- …" line is ordinary text
    const patron = [VINETA, NUMERO].find((p) => p.test(linea) && p.test(lineas[i + 1] ?? ""));
    if (patron) {
      cerrar();
      const items: Inline[][] = [];
      for (; i < lineas.length && patron.test(lineas[i]); i++)
        items.push(enLinea(patron.exec(lineas[i])![1]));
      i--;
      bloques.push({ t: patron === VINETA ? "ul" : "ol", items });
      continue;
    }
    if (!linea.trim()) cerrar();
    else parrafo.push(linea);
  }
  cerrar();
  return bloques;
}

function planoEnLinea(partes: Inline[]): string {
  return partes
    .map((p) => {
      if (typeof p === "string") return p;
      if (p.t === "code") return p.text;
      if (p.t === "a") return `${planoEnLinea(p.c)} (${p.href})`;
      return planoEnLinea(p.c);
    })
    .join("");
}

/** The same content without marks, for the PDF and plain-text places. */
export function textoPlano(texto: string | undefined | null): string {
  return parseMarkdown(texto ?? "")
    .map((b) => {
      if (b.t === "p") return planoEnLinea(b.c);
      if (b.t === "code") return b.text;
      if (b.t === "table")
        return [b.head, ...b.rows].map((f) => f.map(planoEnLinea).join(" | ")).join("\n");
      return b.items
        .map((item, i) => `${b.t === "ul" ? "•" : `${i + 1}.`} ${planoEnLinea(item)}`)
        .join("\n");
    })
    .join("\n");
}
