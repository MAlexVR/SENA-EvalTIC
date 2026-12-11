import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { leerDecimal, textoDecimal, rangoAceptado, espaciosCompletar, textosHotspot } from "@/lib/detalle-respuesta";
import { calcularCreditoPregunta } from "@/lib/score";

const db = vi.hoisted(() => ({
  asignacion: { findUnique: vi.fn(), findMany: vi.fn() }, resultado: { findFirst: vi.fn() }, sesionEvaluacion: { count: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

describe("decimal answers", () => {
  it.each([
    ["3,5", 3.5],
    ["3.5", 3.5],
    [" -0,25 ", -0.25],
    [",5", 0.5],
    ["7", 7],
  ])("reads %j", (texto, valor) => {
    expect(leerDecimal(texto)).toBe(valor);
  });

  it.each(["", "-", "3,", "1.000,5", "3 m", "1e3", "abc"])("rejects %j", (texto) => {
    expect(leerDecimal(texto)).toBeUndefined();
  });

  it("shows numbers and the accepted range with a decimal comma", () => {
    expect(textoDecimal(3.5)).toBe("3,5");
    expect(rangoAceptado(100, 5, "m/s")).toBe("100 m/s (se acepta de 95 a 105 m/s)");
    expect(rangoAceptado(3, 0.1)).toBe("3 (se acepta de 2,9 a 3,1)");
    expect(rangoAceptado(8, 0, "bits")).toBe("8 bits (valor exacto)");
  });

  it("accepts the limits of the tolerance despite floating point", () => {
    const q = { tipo: "numerica", respuestaCorrecta: 3, tolerancia: 0.1 };
    expect(calcularCreditoPregunta(q, { preguntaId: "1", valorNumerico: 3.1 })).toBe(1);
    expect(calcularCreditoPregunta(q, { preguntaId: "1", valorNumerico: 2.9 })).toBe(1);
    expect(calcularCreditoPregunta(q, { preguntaId: "1", valorNumerico: 3.11 })).toBe(0);
  });
});

describe("review of blanks and image zones", () => {
  const completar = {
    tipo: "completar",
    segmentos: [
      { tipo: "texto", contenido: "El " },
      { tipo: "espacio", id: "s1", respuestaCorrecta: "router", respuestasAlternativas: ["enrutador"] },
      { tipo: "espacio", id: "s2", respuestaCorrecta: "switch" },
    ],
  };

  it("marks accepted alternatives as right, like the grader", () => {
    const ua = { preguntaId: "1", espacios: { s1: " Enrutador " } };
    expect(espaciosCompletar(completar, ua)).toEqual([
      { id: "s1", respuesta: " Enrutador ", correcta: "router", ok: true },
      { id: "s2", respuesta: "", correcta: "switch", ok: false },
    ]);
    expect(calcularCreditoPregunta(completar, ua)).toBe(0.5);
  });

  it("describes the click and the expected zone", () => {
    const q = { zonaCorrecta: { cx: 40, cy: 50.5, radio: 10 } };
    expect(textosHotspot(q, { preguntaId: "1", hotspotClick: { x: 41.2, y: 50 } })).toEqual({
      marcada: "Punto marcado en (41,2 %, 50 %)",
      esperada: "Zona con centro en (40 %, 50,5 %) y radio 10 %",
    });
    expect(textosHotspot({}, undefined)).toEqual({ marcada: "Sin respuesta", esperada: "" });
  });
});

describe("learner re-download of the report", () => {
  it("sends neither answers nor verdicts while the evaluation is open", async () => {
    const abierta = { codigoAcceso: null, activa: true, fechaInicio: null, fechaFin: null };
    db.asignacion.findUnique.mockResolvedValue(abierta);
    db.asignacion.findMany.mockResolvedValue([abierta]);
    db.resultado.findFirst.mockResolvedValue({
      cedula: "1234",
      presentadoEn: new Date(),
      respuestas: { a: { preguntaId: "a", valorNumerico: 5 }, b: { preguntaId: "b", hotspotClick: { x: 90, y: 90 } } },
      evaluacion: {
        activa: true,
        config: {},
        competencia: "C",
        codigoCompetencia: "1",
        codigoRA: "R",
        resultadoAprendizaje: "R",
        preguntas: [
          { id: "a", tipo: "numerica", texto: "n", respuestaCorrecta: 5, tolerancia: 0 },
          { id: "b", tipo: "hotspot", texto: "h", imagen: "x", zonaCorrecta: { cx: 1, cy: 1, radio: 5 } },
        ],
      },
    });
    const { POST } = await import("@/app/api/evaluacion/pdf-resultado/[id]/route");
    const res = await POST(new NextRequest("http://test/x", { method: "POST", body: JSON.stringify({ cedula: "1234" }) }), {
      params: Promise.resolve({ id: "r" }),
    });
    const { preguntas } = await res.json();
    expect(preguntas[0]).not.toHaveProperty("credito");
    expect(preguntas[0]).not.toHaveProperty("tolerancia");
    expect(preguntas[0]).not.toHaveProperty("respuestaCorrecta");
    expect(preguntas[1]).not.toHaveProperty("zonaCorrecta");
  });
});
