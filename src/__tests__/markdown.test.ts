import { describe, it, expect } from "vitest";
import { parseMarkdown, textoPlano } from "@/lib/markdown";

const parrafo = (...c: unknown[]) => [{ t: "p", c }];

describe("plain text stays as it was", () => {
  it.each([
    "¿Qué capa enruta paquetes?",
    "5 * 3 * 2 = 30 y a*b*c",
    "La variable mi_nombre_largo y __init",
    "Etiquetas como <br> o <script>alert(1)</script> se ven tal cual",
    "# de hosts > 62",
    "1. Un solo renglón numerado",
    "- Un solo renglón con guion",
    "C:\\\\Users\\Public",
    "Costo | beneficio",
    "[a] (b) y [[s1]]",
  ])("%j", (texto) => {
    expect(parseMarkdown(texto)).toEqual(parrafo(texto));
    expect(textoPlano(texto)).toBe(texto);
  });
});

describe("supported formats", () => {
  it("bold, italics and inline code", () => {
    expect(parseMarkdown("Una **máscara /26**, *no* /24: `ip route`")).toEqual(
      parrafo(
        "Una ",
        { t: "b", c: ["máscara /26"] },
        ", ",
        { t: "i", c: ["no"] },
        " /24: ",
        { t: "code", text: "ip route" },
      ),
    );
  });

  it("lists, tables and code blocks", () => {
    const md = "Mira:\n- uno\n- **dos**\n\n1. a\n2. b\n| IP | Uso |\n|---|:-:|\n| 10.0.0.1 | red |\n```\nping *host*\n```";
    expect(parseMarkdown(md).map((b) => b.t)).toEqual(["p", "ul", "ol", "table", "code"]);
    expect(textoPlano(md)).toBe(
      "Mira:\n• uno\n• dos\n1. a\n2. b\nIP | Uso\n10.0.0.1 | red\nping *host*",
    );
  });

  it("links only for web and mail addresses", () => {
    expect(parseMarkdown("[guía](https://sena.edu.co)")).toEqual(
      parrafo({ t: "a", href: "https://sena.edu.co", c: ["guía"] }),
    );
    for (const malo of ["[x](javascript:alert(1))", "[x](data:text/html,hi)", "[x](/api/x)"]) {
      expect(parseMarkdown(malo)).toEqual(parrafo(malo));
    }
    expect(textoPlano("[guía](https://sena.edu.co)")).toBe("guía (https://sena.edu.co)");
  });

  it("an escaped asterisk is literal", () => {
    expect(parseMarkdown("\\*no\\*")).toEqual(parrafo("*no*"));
  });

  it("an unclosed code fence keeps the rest as code", () => {
    expect(parseMarkdown("```\nx")).toEqual([{ t: "code", text: "x" }]);
  });
});
