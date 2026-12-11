import { describe, it, expect } from "vitest";
import { leerDecimal, textoDecimal, rangoAceptado, espaciosCompletar, textosHotspot } from "@/lib/detalle-respuesta";
import { calcularCreditoPregunta } from "@/lib/score";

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
