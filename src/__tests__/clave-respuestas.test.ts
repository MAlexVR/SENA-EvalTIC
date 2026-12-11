/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findMany: vi.fn(), findUnique: vi.fn() },
  evaluacion: { findUnique: vi.fn() },
  sesionEvaluacion: { findUnique: vi.fn(), count: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
  incidenciaAntiplagio: { findMany: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  aprendiz: { findUnique: vi.fn() },
  intentoExtra: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/email", () => ({ enviarCorreoResultado: async () => ({ success: true }) }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65, institution: "SENA" } }));
vi.mock("@/lib/auth-utils", () => ({ getInstructorSession: async () => null }));

import { cierreDeClave, sinClave } from "@/lib/clave";

const AHORA = new Date("2026-03-01T10:00:00Z");
const INICIO = new Date("2026-03-01T09:50:00Z");
const hora = (h: number) => new Date(AHORA.getTime() + h * 3_600_000);

// Every secret is a word that must not reach the learner before the closing
const SECRETOS = ["SECRETO", "verdadero_es", "424242", "777777", "zonaCorrecta", "tolerancia", "retroalimentacion", "respuestasAlternativas", "respuestaCorrecta", "credito", "esCorrecta", "pares"];
const preguntas = [
  { id: "1", tipo: "seleccion_unica", texto: "p1", retroalimentacion: "SECRETO-retro", opciones: [{ id: "a", texto: "uno", esCorrecta: true }, { id: "b", texto: "dos" }], respuestaCorrecta: ["a"], explicacion: "SECRETO-explicacion" },
  { id: "2", tipo: "numerica", texto: "p2", respuestaCorrecta: 424242, tolerancia: 777777 },
  { id: "3", tipo: "completar", instruccion: "p3", segmentos: [{ tipo: "espacio", id: "e1", respuestaCorrecta: "SECRETO-espacio", respuestasAlternativas: ["SECRETO-alterna"] }] },
  { id: "4", tipo: "hotspot", instruccion: "p4", imagen: "i.png", zonaCorrecta: { cx: 1, cy: 2, radio: 3 } },
  { id: "5", tipo: "emparejamiento", texto: "p5", pares: [{ izquierda: "A", derecha: "1" }, { izquierda: "B", derecha: "2" }] },
];
const respuestas = { "1": { preguntaId: "1", respuestaIds: ["a"] }, "2": { preguntaId: "2", valorNumerico: 5 } };
const evaluacion = {
  id: "ev", activa: true, maxIntentos: 2, preguntas, config: {}, competencia: "C", codigoCompetencia: "1",
  codigoRA: "R", resultadoAprendizaje: "R", resultadosAprendizaje: [], fechaInicio: null, fechaFin: null,
};
const abierta = { activa: true, codigoAcceso: "ABC234", fechaInicio: null, fechaFin: hora(48) };

/** The assignment of the learner's ficha, plus the ones of other fichas. */
const asignada = (propia: object | null, ...otras: object[]) => {
  db.asignacion.findUnique.mockResolvedValue(propia);
  db.asignacion.findMany.mockResolvedValue(propia ? [propia, ...otras] : otras);
};
const sinSecretos = (cuerpo: unknown) => {
  const texto = JSON.stringify(cuerpo);
  for (const secreto of SECRETOS) expect(texto).not.toContain(secreto);
};
const post = (body: unknown) =>
  new NextRequest("http://test/x", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": "10.0.0.1" } });

const finalizar = async () => {
  const { POST } = await import("@/app/api/evaluacion/finalizar/route");
  const res = await POST(post({
    cedula: "1234", evaluacionId: "ev", fichaId: "fi", respuestasUsuario: respuestas,
    intentoIniciadoEn: INICIO.toISOString(),
  }));
  return res.json();
};
const guardado = {
  id: "r", cedula: "1234", fichaId: "fi", evaluacionId: "ev", codigoAcceso: "ABC234", intento: 1,
  puntaje: 40, aprobado: false, preguntasCorrectas: 2, totalPreguntas: 5, respuestas,
  preguntasPresentadas: preguntas.map((p) => ({ id: p.id, pregunta: p })), presentadoEn: AHORA,
  ficha: { numero: "2501234", programa: "P" }, evaluacion,
};
const descargar = async (codigo = "ABC234") => {
  const { POST } = await import("@/app/api/evaluacion/pdf-resultado/[id]/route");
  const res = await POST(post({ cedula: "1234", codigo }), { params: Promise.resolve({ id: "r" }) });
  return res.json();
};

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AHORA);
  db.evaluacion.findUnique.mockResolvedValue(evaluacion);
  asignada(abierta);
  db.sesionEvaluacion.findUnique.mockResolvedValue({
    iniciadoEn: INICIO, expiradoEn: hora(1), preguntasPresentadas: preguntas.map((p) => ({ id: p.id, pregunta: p })),
  });
  db.sesionEvaluacion.count.mockResolvedValue(0);
  db.sesionEvaluacion.deleteMany.mockResolvedValue({ count: 1 });
  db.incidenciaAntiplagio.findMany.mockResolvedValue([]);
  db.resultado.findMany.mockResolvedValue([]);
  db.resultado.create.mockResolvedValue({ id: "r" });
  db.resultado.findFirst.mockResolvedValue(guardado);
});
afterEach(() => vi.useRealTimers());

describe("when the answers of a ficha become public", () => {
  const nada = { fechaInicio: null, fechaFin: null };
  it.each([
    ["it is open with no end", { ...abierta, fechaFin: null }, {}, false],
    ["its end is ahead", abierta, {}, false],
    ["its end passed", { ...abierta, fechaFin: hora(-1) }, {}, true],
    ["the evaluation's end passed and it has none of its own", { ...abierta, fechaFin: null }, { fechaFin: hora(-1) }, true],
    ["its own later end overrides the evaluation's", abierta, { fechaFin: hora(-1) }, false],
    ["the assignment is off", { ...abierta, activa: false }, {}, true],
    ["the evaluation is off", abierta, { activa: false }, true],
    ["the ficha was unassigned", null, {}, true],
  ])("when %s: %#", (_caso, asignacion, cambios, cerrada) => {
    expect(cierreDeClave(asignacion, { activa: true, ...nada, ...cambios }, AHORA).cerrada).toBe(cerrada);
  });

  it("strips anything beyond what the exam screen shows", () => {
    sinSecretos(preguntas.map(sinClave));
  });
});

describe("before the closing", () => {
  it("the finishing reply carries the score and own answers, no key", async () => {
    const cuerpo = await finalizar();
    sinSecretos(cuerpo);
    expect(cuerpo.resultado.puntajeTotal).toBeGreaterThan(0);
    expect(cuerpo.resultado.puntajePorTema).toBeUndefined();
    expect(cuerpo.resultado.claveOculta).toEqual({ desde: hora(48).toISOString() });
    expect(cuerpo.preguntasCompletas).toHaveLength(2);
  });

  it("the downloaded report carries no key either", async () => {
    const cuerpo = await descargar();
    sinSecretos(cuerpo);
    expect(cuerpo.resultado.claveOculta).toBeDefined();
    expect(cuerpo.resultado.respuestas).toEqual(respuestas);
  });

  const cerrada = { ...abierta, fechaFin: hora(-1) };

  it.each([
    ["finishing", finalizar],
    ["downloading again", () => descargar()],
  ])("stays hidden while another ficha has it open: %s", async (_caso, pedir) => {
    asignada(cerrada, { ...abierta, fechaFin: hora(5) }, { ...abierta, fechaFin: hora(72) });
    const cuerpo = await pedir();
    sinSecretos(cuerpo);
    expect(cuerpo.resultado.claveOculta).toEqual({ desde: hora(72).toISOString() });
    expect(db.asignacion.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { evaluacionId: "ev" } }));
  });

  it.each([
    ["has no end", { ...abierta, fechaFin: null }],
    ["has not started", { ...abierta, fechaInicio: hora(24), fechaFin: null }],
  ])("gives no date when another ficha %s", async (_caso, otra) => {
    asignada(cerrada, otra, { ...abierta, fechaFin: hora(72) });
    const cuerpo = await descargar();
    sinSecretos(cuerpo);
    expect(cuerpo.resultado.claveOculta).toEqual({ desde: null });
  });

  it("stays hidden for a ficha no longer assigned while another has it open", async () => {
    asignada(null, abierta);
    db.resultado.findFirst.mockResolvedValue({ ...guardado, evaluacion });
    sinSecretos(await finalizar());
  });

  it("stays hidden past the end while someone is still presenting it, in any ficha", async () => {
    asignada({ ...abierta, fechaFin: hora(-0.1) });
    db.sesionEvaluacion.count.mockResolvedValue(1);
    sinSecretos(await descargar());
    expect(db.sesionEvaluacion.count).toHaveBeenCalledWith({
      // The instructor's own test attempt does not count
      where: { evaluacionId: "ev", fichaId: { not: "prueba" }, expiradoEn: { gt: AHORA } },
    });
  });

  it("remembers the session code with the result", async () => {
    await finalizar();
    expect(db.resultado.create.mock.calls[0][0].data.codigoAcceso).toBe("ABC234");
  });
});

describe("after the closing", () => {
  const cerrada = { ...abierta, fechaFin: hora(-1) };
  // Every ficha: past its end, or its assignment switched off
  beforeEach(() => asignada(cerrada, cerrada, { ...abierta, activa: false }));

  it.each([["finishing", finalizar], ["downloading again", () => descargar()]])(
    "%s shows the answers and feedback",
    async (_caso, pedir) => {
      const cuerpo = await pedir();
      expect(cuerpo.resultado.claveOculta).toBeUndefined();
      const texto = JSON.stringify(cuerpo);
      expect(texto).toContain("SECRETO-retro");
      expect(texto).toContain("424242");
    },
  );
});

describe("per-RA detail while open", () => {
  const conRA = (porRA: number) => {
    const banco = ["R", "S"].flatMap((codigoRA) =>
      Array.from({ length: porRA }, (_, i) => ({
        id: `${codigoRA}${i}`, codigoRA, tipo: "verdadero_falso", texto: "t", respuestaCorrecta: ["verdadero"],
      })),
    );
    const presentadas = banco.map((p) => ({ id: p.id, codigoRA: p.codigoRA, pregunta: p }));
    const multi = { ...evaluacion, preguntas: banco, resultadosAprendizaje: [{ codigo: "S", nombre: "otro" }] };
    const dadas = Object.fromEntries(banco.map((p) => [p.id, { preguntaId: p.id, respuestaIds: ["verdadero"] }]));
    db.evaluacion.findUnique.mockResolvedValue(multi);
    db.sesionEvaluacion.findUnique.mockResolvedValue({ iniciadoEn: INICIO, expiradoEn: hora(1), preguntasPresentadas: presentadas });
    db.resultado.findFirst.mockResolvedValue({
      ...guardado, evaluacion: multi, respuestas: dadas, preguntasPresentadas: presentadas,
      resultadosRA: ["R", "S"].map((codigo) => ({ codigo, nombre: codigo, puntaje: 100, aprobado: true })),
    });
    return dadas;
  };
  const enviar = async (porRA: number) => {
    const dadas = conRA(porRA);
    const { POST } = await import("@/app/api/evaluacion/finalizar/route");
    const res = await POST(post({
      cedula: "1234", evaluacionId: "ev", fichaId: "fi", respuestasUsuario: dadas, intentoIniciadoEn: INICIO.toISOString(),
    }));
    return res.json();
  };

  it.each([
    ["finishing", async () => enviar(2)],
    ["downloading again", async () => (conRA(2), descargar())],
  ])("is held back when an RA has too few questions: %s", async (_, pedir) => {
    const { resultado } = await pedir();
    expect(resultado.resultadosRA).toBeUndefined();
    expect(resultado.puntajePorRA).toBeUndefined();
    expect(resultado.claveOculta.sinDetalleRA).toBe(true);
    expect(resultado.aprobado).toBeDefined();
  });

  it("is shown with enough questions in each", async () => {
    const { resultado } = await enviar(3);
    expect(resultado.resultadosRA).toHaveLength(2);
    expect(resultado.claveOculta.sinDetalleRA).toBeUndefined();
  });
});

describe("finding a report once the evaluation is closed", () => {
  const buscar = async (body: Record<string, string>) => {
    const { POST } = await import("@/app/api/evaluacion/mis-informes/route");
    const res = await POST(post({ ficha: "2501234", cedula: "1234", ...body }));
    return { status: res.status, ...(await res.json()) };
  };
  const filas = [{ id: "r", fichaId: "fi", evaluacionId: "ev", codigoAcceso: "ABC234", intento: 1, presentadoEn: AHORA, evaluacion: { nombre: "Eval" } }];
  beforeEach(() => {
    db.resultado.findMany.mockImplementation(async ({ where }) => (where.cedula === "1234" ? filas : []));
    db.asignacion.findUnique.mockResolvedValue({ codigoAcceso: "NEW234" });
  });

  it("lists it for the code used then or the current one", async () => {
    for (const codigo of ["abc234", "NEW234"]) {
      expect((await buscar({ codigo })).informes).toEqual([
        { id: "r", evaluacion: "Eval", intento: 1, presentadoEn: AHORA.toISOString() },
      ]);
    }
  });

  it("answers a wrong code like an unknown document", async () => {
    const mala = await buscar({ codigo: "ZZZZZZ" });
    expect(mala).toEqual({ status: 200, informes: [] });
    expect(await buscar({ cedula: "9999", codigo: "NEW234" })).toEqual(mala);
  });
});

describe("the learner's PDF before the closing", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists the answers given, with no verdict nor key", async () => {
    class Imagen {
      onerror?: () => void;
      set src(_: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("window", { Image: Imagen, atob, btoa });
    vi.stubGlobal("fetch", async () => ({ ok: false }));
    const { generatePDF } = await import("@/lib/pdf-generator");
    const bytes = await generatePDF(
      { nombres: "Ana", apellidos: "P", tipoDocumento: "CC", numeroDocumento: "-", correo: "", ficha: "1", programaFormacion: "P" },
      { puntajeTotal: 40, aprobado: false, preguntasCorrectas: 2, preguntasIncorrectas: 3, preguntasParciales: 0, totalPreguntas: 5, claveOculta: { desde: null },
        competencia: { codigo: "1", nombre: "C" }, aprendizajes: [{ codigo: "R", nombre: "R" }] },
      60,
      preguntas.map(sinClave),
      respuestas,
    );
    const texto = Buffer.from(bytes).toString("latin1");
    expect(texto).toContain("Su respuesta:");
    expect(texto).toContain("uno");
    expect(texto).toContain("cuando se cierre");
    expect(texto).not.toContain("Resultado:");
    expect(texto).not.toContain("Respuesta correcta");
  });
});
