import { describe, it, expect } from "vitest";
import { indicadoresPorFicha } from "@/lib/dashboard";

const ficha = (id: string, aprendices: number) => ({
  numero: id,
  programa: "P",
  _count: { aprendices },
});
const resultado = (fichaId: string, cedula: string, puntaje: number, aprobado: boolean) => ({
  fichaId,
  cedula,
  puntaje,
  aprobado,
  ficha: ficha(fichaId, fichaId === "f1" ? 10 : 20),
});

describe("indicators per ficha and evaluation", () => {
  it("never mixes fichas that share an evaluation", () => {
    const fichas = indicadoresPorFicha([
      {
        id: "e1",
        nombre: "Ev",
        activa: true,
        asignaciones: [
          { fichaId: "f1", ficha: ficha("f1", 10) },
          { fichaId: "f2", ficha: ficha("f2", 20) },
        ],
        resultados: [
          resultado("f1", "1", 40, false),
          resultado("f1", "1", 80, true),
          resultado("f2", "2", 30, false),
        ],
      },
    ]);
    expect(fichas.map((f) => f.numero)).toEqual(["f1", "f2"]);
    expect(fichas[0].evaluaciones[0]).toMatchObject({ inscritos: 10, presentaron: 1, aprobados: 1, tasa: 100, promedio: 60 });
    expect(fichas[1].evaluaciones[0]).toMatchObject({ inscritos: 20, presentaron: 1, aprobados: 0, tasa: 0, promedio: 30 });
  });

  it("keeps results of a ficha that is no longer assigned", () => {
    const fichas = indicadoresPorFicha([
      { id: "e1", nombre: "Ev", activa: false, asignaciones: [], resultados: [resultado("f1", "1", 70, true)] },
    ]);
    expect(fichas[0].evaluaciones[0]).toMatchObject({ presentaron: 1, inscritos: 10 });
  });
});
