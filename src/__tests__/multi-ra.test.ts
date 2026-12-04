import { describe, it, expect } from "vitest";
import {
  listaRA,
  validarRA,
  validarPreguntasRA,
  normalizarCodigosRA,
  armarResultadosRA,
  raSinCobertura,
} from "@/lib/resultados-aprendizaje";
import { prepareQuestionsForClient } from "@/lib/question-preparation";

const ev = {
  codigoRA: "RA1",
  resultadoAprendizaje: "Primero",
  resultadosAprendizaje: [{ codigo: "RA2", nombre: "Segundo" }],
};

describe("evaluation RA list", () => {
  it("puts the primary RA first", () => {
    expect(listaRA(ev).map((r) => r.codigo)).toEqual(["RA1", "RA2"]);
    expect(listaRA({ ...ev, resultadosAprendizaje: null })).toHaveLength(1);
  });

  it("rejects repeated codes", () => {
    expect(validarRA("RA1", [{ codigo: "RA1", nombre: "Otro" }])).toContain("RA1");
    expect(validarRA("RA1", [{ codigo: "RA2", nombre: "Otro" }])).toBeNull();
  });

  it("rejects unknown question codes only when there are several RA", () => {
    const preguntas = [{ codigoRA: "RA9" }, {}];
    expect(validarPreguntasRA(preguntas, ["RA1", "RA2"])).toContain("RA9");
    expect(validarPreguntasRA(preguntas, ["RA1"])).toBeNull();
  });

  it("stores question codes as trimmed text", () => {
    expect(normalizarCodigosRA([{ codigoRA: 580873 }, { codigoRA: " " }, { id: "a" }])).toEqual([
      { codigoRA: "580873" },
      {},
      { id: "a" },
    ]);
  });

  it("requires 60 in each RA", () => {
    expect(armarResultadosRA(listaRA(ev), { RA1: 60, RA2: 59.99 })).toEqual([
      { codigo: "RA1", nombre: "Primero", puntaje: 60, aprobado: true },
      { codigo: "RA2", nombre: "Segundo", puntaje: 59.99, aprobado: false },
    ]);
  });

  it("reports the RA without presented questions", () => {
    expect(raSinCobertura([{ codigoRA: "RA1" }], ["RA1", "RA2"])).toEqual(["RA2"]);
  });
});

describe("question selection covers every RA whenever the bank allows it", () => {
  it("reserves the only slot that can serve the other RA", () => {
    const banco = [
      { id: 1, tipo: "numerica", codigoRA: "RA1" },
      { id: 2, tipo: "numerica", codigoRA: "RA2" },
      { id: 3, tipo: "verdadero_falso", codigoRA: "RA1" },
    ];
    for (let i = 0; i < 100; i++) {
      const sel = prepareQuestionsForClient(
        banco, { numerica: 1, verdadero_falso: 1 }, false, ["RA1", "RA2"],
      );
      expect(sel.map((p) => p.codigoRA).sort()).toEqual(["RA1", "RA2"]);
    }
  });
});
