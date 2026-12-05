import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as XLSX from "xlsx";

const db = vi.hoisted(() => ({
  resultado: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
  evaluacion: { findUnique: vi.fn() },
  instructor: { findUnique: vi.fn() },
  ficha: { findUnique: vi.fn() },
  appConfig: { findUnique: vi.fn() },
}));
const send = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
vi.mock("@/lib/crypto", () => ({ safeDecrypt: (v: string) => v }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));

import { resumenAprobacion } from "@/lib/aprobacion";
import { datosCurriculares, textoResultadosRA } from "@/lib/resultados-aprendizaje";

const resultadosRA = [
  { codigo: "RA1", nombre: "Primero <b>", puntaje: 75, aprobado: true },
  { codigo: "RA2", nombre: "Segundo", puntaje: 33.33, aprobado: false },
];

const fila = (cedula: string, aprobado: boolean, extra: Record<string, unknown> = {}) => ({
  cedula,
  tipoDocumento: "CC",
  nombres: "Ana",
  apellidos: "Prueba",
  email: "a@example.com",
  puntaje: aprobado ? 80 : 40,
  aprobado,
  preguntasCorrectas: 1,
  totalPreguntas: 2,
  tiempoUsado: 60,
  intento: 1,
  esPrueba: false,
  presentadoEn: new Date("2026-01-01T00:00:00Z"),
  evaluacionId: "ev-1",
  fichaId: "fi-1",
  resultadosRA: null,
  ficha: { numero: "1", programa: "P" },
  evaluacion: { nombre: "Ev" },
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("approval rate: approved learners over learners who presented", () => {
  it("counts each learner once and ignores test results", () => {
    expect(
      resumenAprobacion([
        fila("1", false),
        fila("1", true),
        fila("2", false),
        fila("3", true, { esPrueba: true }),
      ]),
    ).toEqual({ presentaron: 2, aprobados: 1, tasa: 50 });
  });

  it("treats each evaluation and ficha separately and is zero without presenters", () => {
    expect(
      resumenAprobacion([fila("1", true), fila("1", false, { evaluacionId: "ev-2" })]),
    ).toEqual({ presentaron: 2, aprobados: 1, tasa: 50 });
    expect(resumenAprobacion([])).toEqual({ presentaron: 0, aprobados: 0, tasa: 0 });
  });
});

describe("curriculum helpers", () => {
  it("formats per-RA scores and returns empty text for single-RA results", () => {
    expect(textoResultadosRA(resultadosRA)).toBe(
      "RA1: 75% (Aprobado); RA2: 33.3% (No aprobado)",
    );
    expect(textoResultadosRA(null)).toBe("");
  });

  it("describes the evaluation's real competencia and RA", () => {
    expect(
      datosCurriculares({
        competencia: "Comp",
        codigoCompetencia: "99",
        codigoRA: "RA1",
        resultadoAprendizaje: "Primero",
        resultadosAprendizaje: [],
      }),
    ).toEqual({
      competencia: { codigo: "99", nombre: "Comp" },
      aprendizajes: [{ codigo: "RA1", nombre: "Primero" }],
    });
  });
});

describe("exports", () => {
  const url = (ruta: string, q = "") => new NextRequest(`http://test/api/instructor/resultados/${ruta}${q}`);

  it("CSV has a per-RA column and excludes test results", async () => {
    db.resultado.findMany.mockResolvedValue([fila("1", false, { resultadosRA })]);
    const { GET } = await import("@/app/api/instructor/resultados/export/route");
    const csv = await (await GET(url("export"))).text();
    expect(csv).toContain('"resultadosPorRA"');
    expect(csv).toContain('"RA1: 75% (Aprobado); RA2: 33.3% (No aprobado)"');
    expect(db.resultado.findMany.mock.calls[0][0].where).toMatchObject({ esPrueba: false });
  });

  it("results list excludes test results", async () => {
    db.resultado.findMany.mockResolvedValue([]);
    db.resultado.count.mockResolvedValue(0);
    const { GET } = await import("@/app/api/instructor/resultados/route");
    await GET(url(""));
    expect(db.resultado.findMany.mock.calls[0][0].where).toMatchObject({ esPrueba: false });
    expect(db.resultado.count.mock.calls[0][0].where).toMatchObject({ esPrueba: false });
  });

  it("Excel shows per-RA scores and a learner-based rate even when filtered by state", async () => {
    db.resultado.findMany.mockResolvedValue([
      fila("1", true, { resultadosRA, intento: 2 }),
      fila("1", false),
      fila("2", false),
    ]);
    const { GET } = await import("@/app/api/instructor/resultados/export-excel/route");
    const res = await GET(url("export-excel", "?aprobado=false"));
    const wb = XLSX.read(await res.arrayBuffer(), { type: "array" });
    const filas = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Resultados, { header: 1 });
    expect(filas).toHaveLength(3);
    expect(filas[0]).toContain("Resultados por RA");
    const resumen = Object.fromEntries(
      XLSX.utils.sheet_to_json<[string, unknown]>(wb.Sheets.Resumen, { header: 1 }),
    );
    expect(resumen["Total presentaciones"]).toBe(2);
    expect(resumen["Aprendices que presentaron"]).toBe(2);
    expect(resumen["Aprendices aprobados"]).toBe(1);
    expect(resumen["Tasa aprobación"]).toBe("50%");
  });
});

describe("result emails", () => {
  beforeEach(() => {
    db.evaluacion.findUnique.mockResolvedValue({
      nombre: "Ev",
      maxIntentos: 1,
      config: {},
      instructor: { email: "i@example.com", resendApiKey: "k", emailNotificaciones: true },
    });
    db.instructor.findUnique.mockResolvedValue({ email: "i@example.com", resendApiKey: "k" });
    db.ficha.findUnique.mockResolvedValue({ numero: "1", programa: "P" });
    db.appConfig.findUnique.mockResolvedValue(null);
    send.mockResolvedValue({ error: null });
  });

  const base = { nombres: "Ana", apellidos: "P", cedula: "1", tipoDocumento: "CC" };
  const puntajes = { puntajeTotal: 54, preguntasCorrectas: 1, totalPreguntas: 2, aprobado: false };
  const comprobar = (html: string) => {
    expect(html).toContain("RA1 - Primero &lt;b&gt;");
    expect(html).toContain("33.3%");
    expect(html).toContain("RA2 - Segundo");
  };

  it("instructor and learner emails show each RA", async () => {
    const { enviarCorreoResultado } = await import("@/lib/email");
    await enviarCorreoResultado({
      ...base,
      email: "a@example.com",
      emailAprendiz: "a@example.com",
      evaluacionId: "ev-1",
      fichaId: "fi-1",
      tiempoUsado: 1,
      resultado: { ...puntajes, resultadosRA },
    });
    expect(send).toHaveBeenCalledTimes(2);
    send.mock.calls.forEach(([m]) => comprobar(m.html));
  });

  it("preview email shows each RA", async () => {
    const { enviarCorreoPrevisualizacion } = await import("@/lib/email");
    await enviarCorreoPrevisualizacion({
      ...base,
      ...puntajes,
      resultadosRA,
      instructorId: "inst-1",
      evaluacionId: "ev-1",
      tiempoUsado: 1,
    });
    comprobar(send.mock.calls[0][0].html);
  });
});

describe("PDF data endpoints", () => {
  const guardado = fila("1", true, {
    id: "r1",
    respuestas: {},
    evaluacion: {
      preguntas: [],
      config: {},
      competencia: "Comp",
      codigoCompetencia: "99",
      codigoRA: "RA1",
      resultadoAprendizaje: "Primero",
      resultadosAprendizaje: [],
    },
  });
  const esperado = {
    competencia: { codigo: "99", nombre: "Comp" },
    aprendizajes: [{ codigo: "RA1", nombre: "Primero" }],
  };
  const params = { params: Promise.resolve({ id: "r1" }) };

  it("return the real competencia and RA of a single-RA evaluation", async () => {
    db.resultado.findFirst.mockResolvedValue(guardado);
    const instructor = await import("@/app/api/instructor/resultados/[id]/pdf-data/route");
    const publico = await import("@/app/api/evaluacion/pdf-resultado/[id]/route");
    const a = await (await instructor.GET(new NextRequest("http://test/x"), params)).json();
    const b = await (await publico.GET(new NextRequest("http://test/x?cedula=1"), params)).json();
    expect(a.resultado).toMatchObject(esperado);
    expect(b.resultado).toMatchObject(esperado);
  });
});
