import { describe, it, expect } from "vitest";
import { calcularPuntaje } from "@/lib/score";
import { prepareQuestionsForClient } from "@/lib/question-preparation";

const pregunta = (id: string, codigoRA: string) => ({
  id,
  tipo: "seleccion_unica",
  enunciado: id,
  codigoRA,
  opciones: [{ id: "a", texto: "A" }, { id: "b", texto: "B" }],
  respuestaCorrecta: ["a"],
});

const banco = (ra: string, n: number) =>
  Array.from({ length: n }, (_, i) => pregunta(`${ra}-${i}`, ra));

const responder = (ids: string[], opcion: string) =>
  Object.fromEntries(ids.map((id) => [id, { preguntaId: id, respuestaIds: [opcion] }]));

const preguntas = [...banco("RA1", 5), ...banco("RA2", 5)];
const ids = preguntas.map((p) => p.id);

describe("calcularPuntaje with several RA", () => {
  it("passes when every RA reaches exactly 60%", () => {
    const respuestas = {
      ...responder(ids, "b"),
      ...responder(["RA1-0", "RA1-1", "RA1-2", "RA2-0", "RA2-1", "RA2-2"], "a"),
    };
    const r = calcularPuntaje(preguntas, respuestas, 65, 10, { RA1: 5, RA2: 5 });
    expect(r.puntajePorRA).toEqual({ RA1: 60, RA2: 60 });
    expect(r.aprobado).toBe(true);
  });

  it("fails when one RA is below 60% despite a passing global score", () => {
    const respuestas = {
      ...responder(ids, "a"),
      ...responder(["RA2-0", "RA2-1", "RA2-2"], "b"),
    };
    const r = calcularPuntaje(preguntas, respuestas, 65, 10, { RA1: 5, RA2: 5 });
    expect(r.puntajeTotal).toBe(70);
    expect(r.puntajePorRA).toEqual({ RA1: 100, RA2: 40 });
    expect(r.aprobado).toBe(false);
  });

  it("counts missing questions of an RA as zero", () => {
    const soloRA1 = preguntas.slice(0, 5);
    const r = calcularPuntaje(soloRA1, responder(ids, "a"), 65, 10, { RA1: 5, RA2: 5 });
    expect(r.puntajePorRA).toEqual({ RA1: 100, RA2: 0 });
    expect(r.aprobado).toBe(false);
  });

  it("keeps the global rule when no RA list is given", () => {
    const respuestas = {
      ...responder(ids, "a"),
      ...responder(["RA2-0", "RA2-1", "RA2-2"], "b"),
    };
    const r = calcularPuntaje(preguntas, respuestas, 65, 10);
    expect(r.puntajePorRA).toBeUndefined();
    expect(r.aprobado).toBe(true);
  });
});

describe("prepareQuestionsForClient with several RA", () => {
  it("splits the selection evenly between RA", () => {
    const pool = [...banco("RA1", 30), ...banco("RA2", 10)];
    for (let i = 0; i < 20; i++) {
      const out = prepareQuestionsForClient(pool, { seleccion_unica: 10 }, false, ["RA1", "RA2"]);
      expect(out.filter((p) => p.codigoRA === "RA1")).toHaveLength(5);
      expect(out.filter((p) => p.codigoRA === "RA2")).toHaveLength(5);
    }
  });

  it("completes the type quota when one RA runs short", () => {
    const pool = [...banco("RA1", 30), ...banco("RA2", 2)];
    const out = prepareQuestionsForClient(pool, { seleccion_unica: 10 }, false, ["RA1", "RA2"]);
    expect(out).toHaveLength(10);
    expect(out.filter((p) => p.codigoRA === "RA2")).toHaveLength(2);
  });

  it("balances across question types", () => {
    const vf = (id: string, codigoRA: string) => ({ ...pregunta(id, codigoRA), tipo: "verdadero_falso" });
    const pool = [...banco("RA1", 3), ...banco("RA2", 3), vf("v1", "RA1"), vf("v2", "RA2")];
    for (let i = 0; i < 20; i++) {
      const out = prepareQuestionsForClient(pool, { seleccion_unica: 1, verdadero_falso: 1 }, false, ["RA1", "RA2"]);
      expect(new Set(out.map((p) => p.codigoRA)).size).toBe(2);
    }
  });
});
