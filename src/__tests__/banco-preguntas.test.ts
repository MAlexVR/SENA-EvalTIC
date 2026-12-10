import { describe, it, expect } from "vitest";
import {
  coberturaBanco,
  combinarBancos,
  filtrarPreguntas,
  paraEditor,
  paraGuardar,
  validarImportacion,
  validarPregunta,
} from "@/lib/banco-preguntas";
import { calcularCreditoPregunta } from "@/lib/score";

const opciones = [
  { id: "a", texto: "A" },
  { id: "b", texto: "B" },
];
const validas: Record<string, Record<string, unknown>> = {
  seleccion_unica: { texto: "u", opciones, respuestaCorrecta: ["a"] },
  seleccion_multiple: { texto: "m", opciones, respuestaCorrecta: ["a", "b"] },
  verdadero_falso: { texto: "v", respuestaCorrecta: ["falso"] },
  emparejamiento: {
    texto: "e",
    pares: [{ izquierda: "1", derecha: "x" }, { izquierda: "2", derecha: "y" }],
  },
  numerica: { enunciado: "n", respuestaCorrecta: 5, tolerancia: 0 },
  ordenamiento: {
    instruccion: "Ordena",
    elementos: [{ id: "e1", texto: "1" }, { id: "e2", texto: "2" }],
    respuestaCorrecta: ["e2", "e1"],
  },
  completar: {
    instruccion: "Completa",
    segmentos: [
      { tipo: "texto", contenido: "El " },
      { tipo: "espacio", id: "s1", opciones: ["uno", "dos"], respuestaCorrecta: "uno" },
    ],
  },
  clasificacion: {
    instruccion: "Clasifica",
    categorias: [{ id: "c1", etiqueta: "X" }, { id: "c2", etiqueta: "Y" }],
    elementos: [{ id: "el1", texto: "1" }, { id: "el2", texto: "2" }],
    respuestaCorrecta: { c1: ["el1"], c2: ["el2"] },
  },
  hotspot: { instruccion: "Haz clic", imagen: "https://x/y.png", zonaCorrecta: { cx: 1, cy: 2, radio: 3 } },
};
const pregunta = (tipo: string, extra: Record<string, unknown> = {}) => ({
  id: tipo,
  tipo,
  ...validas[tipo],
  ...extra,
});

describe("question validation", () => {
  it.each(Object.keys(validas))("accepts a complete %s question", (tipo) => {
    expect(validarPregunta(pregunta(tipo))).toBeNull();
  });

  it.each([
    ["seleccion_unica", { texto: "" }, "texto"],
    ["seleccion_unica", { respuestaCorrecta: ["z"] }, "no existe"],
    ["seleccion_multiple", { respuestaCorrecta: [] }, "correcta"],
    ["verdadero_falso", { respuestaCorrecta: ["si"] }, "verdadero"],
    ["emparejamiento", { pares: [{ izquierda: "1", derecha: "x" }] }, "2 pares"],
    ["numerica", { respuestaCorrecta: "cinco" }, "número"],
    ["ordenamiento", { respuestaCorrecta: ["e1"] }, "orden"],
    ["completar", { segmentos: [] }, "espacio"],
    ["clasificacion", { respuestaCorrecta: { c1: ["el1"] } }, "categoría"],
    ["hotspot", { imagen: "" }, "imagen"],
    ["otro", {}, "tipo"],
  ])("explains what is wrong with a %s question (%o)", (tipo, extra, motivo) => {
    expect(validarPregunta(pregunta(tipo, extra))).toContain(motivo);
  });
});

describe("import report", () => {
  it("names every failing question and why", () => {
    const { errores } = validarImportacion(
      [
        pregunta("verdadero_falso", { id: 1 }),
        pregunta("seleccion_unica", { id: 2, opciones: [] }),
        pregunta("verdadero_falso", { id: 1 }),
        pregunta("verdadero_falso", { id: 4, codigoRA: "999" }),
        "texto suelto",
      ],
      ["111", "222"],
    );
    expect(errores.map((e) => [e.numero, e.id])).toEqual([[2, "2"], [3, "1"], [4, "4"], [5, null]]);
    expect(errores[1].mensaje).toContain("repetido");
    expect(errores[2].mensaje).toContain("999");
  });

  it("gives an id to questions without one and trims codigoRA", () => {
    const sinId = pregunta("verdadero_falso", { id: undefined, codigoRA: 111 });
    const { preguntas, errores } = validarImportacion([sinId], ["111", "222"]);
    expect(errores).toEqual([]);
    expect(preguntas[0]).toMatchObject({ codigoRA: "111" });
    expect(preguntas[0].id).toBeTruthy();
  });
});

describe("append or replace", () => {
  const actual = [pregunta("verdadero_falso", { id: 1 })];
  const nuevas = [pregunta("numerica", { id: 1 }), pregunta("numerica", { id: 2 })];

  it("replaces the bank", () => {
    expect(combinarBancos(actual, nuevas, "reemplazar")).toEqual(nuevas);
  });

  it("appends without repeating ids", () => {
    const todas = combinarBancos(actual, nuevas, "agregar");
    expect(todas).toHaveLength(3);
    expect(new Set(todas.map((p) => String(p.id))).size).toBe(3);
    expect(todas[0]).toBe(actual[0]);
  });
});

describe("search and filters", () => {
  const banco = [
    pregunta("verdadero_falso", { id: 1, texto: "Investigación aplicada", tema: "T1", codigoRA: "111" }),
    pregunta("seleccion_unica", { id: 2, texto: "Router", tema: "T2" }),
  ];

  it("ignores accents and looks into the options too", () => {
    expect(filtrarPreguntas(banco, { texto: "investigacion" }).map((p) => p.id)).toEqual([1]);
    expect(filtrarPreguntas(banco, { texto: "b" }).map((p) => p.id)).toContain(2);
  });

  it("combines type, topic and RA, including questions without RA", () => {
    expect(filtrarPreguntas(banco, { tipo: "verdadero_falso", tema: "T1", ra: "111" })).toHaveLength(1);
    expect(filtrarPreguntas(banco, { ra: "sin" }).map((p) => p.id)).toEqual([2]);
    expect(filtrarPreguntas(banco, { tipo: "numerica" })).toEqual([]);
  });
});

describe("coverage of the distribution", () => {
  const banco = [
    pregunta("verdadero_falso", { id: 1, codigoRA: "111" }),
    pregunta("verdadero_falso", { id: 2 }),
    pregunta("numerica", { id: 3, codigoRA: "222" }),
  ];

  it("counts what each type can really deliver", () => {
    const c = coberturaBanco(banco, { verdadero_falso: 3, numerica: 0 }, ["111"]);
    expect(c.tipos.find((t) => t.tipo === "verdadero_falso")).toMatchObject({ pedidas: 3, disponibles: 2 });
    expect(c.entregadas).toBe(2);
    expect(c.avisos.join(" ")).toContain("pides 3 y el banco tiene 2");
    expect(c.bloqueos).toEqual([]);
  });

  it("with several RA ignores unassigned questions and blocks uncovered RA", () => {
    const c = coberturaBanco(banco, { verdadero_falso: 2 }, ["111", "222"]);
    expect(c.tipos.find((t) => t.tipo === "verdadero_falso")?.disponibles).toBe(1);
    expect(c.ras).toEqual([
      { codigo: "111", enBanco: 1, utilizables: 1 },
      { codigo: "222", enBanco: 1, utilizables: 0 },
    ]);
    expect(c.bloqueos.join(" ")).toContain("222");
  });

  it("is fine when every RA fits", () => {
    const c = coberturaBanco(banco, { verdadero_falso: 1, numerica: 1 }, ["111", "222"]);
    expect([...c.bloqueos, ...c.avisos]).toEqual([]);
    expect(c.entregadas).toBe(2);
  });

  it("blocks a distribution that delivers nothing", () => {
    expect(coberturaBanco([], { verdadero_falso: 2 }, ["111"]).bloqueos).toHaveLength(1);
  });
});

describe("editor round trip", () => {
  it("keeps imported text and the answer format the grader expects", () => {
    const original = pregunta("seleccion_unica", { id: 7, respuestaCorrecta: ["b"] });
    const editable = paraEditor(original, 0);
    expect(editable).toMatchObject({ id: "7", enunciado: "u", respuestaCorrecta: "b" });
    expect(editable).not.toHaveProperty("texto");
    const guardada = paraGuardar(editable);
    expect(guardada.respuestaCorrecta).toEqual(["b"]);
    expect(calcularCreditoPregunta(guardada, { preguntaId: "7", respuestaIds: ["b"] })).toBe(1);
  });

  it("does not turn an instruction into a question text", () => {
    expect(paraEditor(pregunta("ordenamiento"), 0)).toMatchObject({
      enunciado: "",
      instruccion: "Ordena",
    });
  });
});
