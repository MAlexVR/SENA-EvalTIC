import { describe, it, expect } from "vitest";
import { conValoresGuardados } from "@/lib/informe";
import { celdaCsv } from "@/lib/csv";

describe("instructor report uses the stored score", () => {
  const recalculado = {
    puntajeTotal: 100, aprobado: true, preguntasCorrectas: 2, preguntasParciales: 0,
    preguntasIncorrectas: 0, totalPreguntas: 2,
  };
  it("does not raise the score when questions were left unanswered", () => {
    const r = conValoresGuardados(recalculado, {
      puntaje: 20, aprobado: false, preguntasCorrectas: 2, totalPreguntas: 10,
    });
    expect(r).toMatchObject({
      puntajeTotal: 20, aprobado: false, totalPreguntas: 10, preguntasIncorrectas: 8,
    });
  });
});

describe("celdaCsv", () => {
  it("neutralizes formula-like text", () => {
    expect(celdaCsv("=1+1")).toBe(`"'=1+1"`);
    expect(celdaCsv("@cmd")).toBe(`"'@cmd"`);
  });
  it("keeps plain text and numbers, escaping quotes", () => {
    expect(celdaCsv('Ana "A"')).toBe('"Ana ""A"""');
    expect(celdaCsv(-5)).toBe('"-5"');
  });
});
