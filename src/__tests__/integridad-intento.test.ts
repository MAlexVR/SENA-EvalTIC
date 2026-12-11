import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import fs from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";

const db = vi.hoisted(() => ({
  asignacion: { findUnique: vi.fn(), findMany: vi.fn(async () => []) },
  evaluacion: { findUnique: vi.fn() },
  sesionEvaluacion: { count: vi.fn(), findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
  incidenciaAntiplagio: { findMany: vi.fn(), count: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  aprendiz: { findUnique: vi.fn() },
  appConfig: { findUnique: vi.fn() },
  imagenSubida: { create: vi.fn(), aggregate: vi.fn(), delete: vi.fn() },
}));
const resolver = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/email", () => ({ enviarCorreoResultado: async () => ({ success: true }) }));
vi.mock("@/lib/config", () => ({
  APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65 },
}));
vi.mock("next-auth/jwt", () => ({ getToken: async () => null }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));
vi.mock("@/lib/asignaciones-db", () => ({
  resolverParaAprendiz: resolver,
  describirOpciones: vi.fn(),
  getIntentosExtra: async () => 0,
  MENSAJE_NO_INSCRITO: "",
  MENSAJE_SIN_ASIGNACION: "",
  MENSAJE_NO_DISPONIBLE: "",
}));

import { parseMarkdown, textoPlano } from "@/lib/markdown";
import { validarPregunta } from "@/lib/banco-preguntas";
import { aplicarRevision } from "@/lib/revision";
import { guardarImagenLocal } from "@/lib/imagenes";

const AHORA = new Date("2026-03-01T10:00:00Z");
const clave = { cedula: "1234", evaluacionId: "ev-1", fichaId: "fi" };
const vf = (id: string, correcta = "verdadero") => ({
  id,
  tipo: "verdadero_falso",
  texto: id,
  respuestaCorrecta: [correcta],
});
const evaluacion = (preguntas: unknown[]) => ({
  id: "ev-1",
  maxIntentos: 1,
  competencia: "C",
  codigoCompetencia: "1",
  codigoRA: "RA1",
  resultadoAprendizaje: "R",
  resultadosAprendizaje: [],
  preguntas,
  config: {
    timeLimitMinutes: 30,
    passingScorePercentage: 65,
    distribucionPreguntas: { verdadero_falso: 1 },
    aleatorizarOpciones: false,
    umbralAntiplagio: { medio: 2, alto: 3 },
  },
});
const iniciadoEn = new Date(AHORA.getTime() - 600_000);
const sesion = (presentadas: unknown[]) => ({
  ...clave,
  iniciadoEn,
  expiradoEn: new Date(AHORA.getTime() + 600_000),
  preguntasPresentadas: presentadas,
});
const guardada = (id: string) => ({ id, codigoRA: null, pregunta: vf(id) });

const post = (body: unknown) =>
  new NextRequest("http://test/x", { method: "POST", body: JSON.stringify(body) });
const iniciar = async () => {
  const { POST } = await import("@/app/api/evaluacion/iniciar/route");
  return POST(post({ cedula: clave.cedula, ficha: "1" }));
};
const finalizar = async (extra: Record<string, unknown> = {}) => {
  const { POST } = await import("@/app/api/evaluacion/finalizar/route");
  return POST(
    post({
      ...clave,
      intentoIniciadoEn: iniciadoEn.toISOString(),
      respuestasUsuario: { a: { preguntaId: "a", respuestaIds: ["verdadero"] } },
      ...extra,
    }),
  );
};
const resolucion = (preguntas: unknown[]) => ({
  tipo: "ok",
  asignacion: {
    evaluacion: evaluacion(preguntas),
    aprendiz: { id: "ap", nombres: "Ana", apellidos: "P", tipoDocumento: "CC", email: null },
    ficha: { id: "fi", programa: "P" },
  },
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AHORA);
  db.resultado.count.mockResolvedValue(0);
  db.resultado.findMany.mockResolvedValue([]);
  db.resultado.create.mockResolvedValue({ id: "r" });
  db.sesionEvaluacion.deleteMany.mockResolvedValue({ count: 1 });
  db.incidenciaAntiplagio.findMany.mockResolvedValue([]);
  db.incidenciaAntiplagio.count.mockResolvedValue(0);
  db.aprendiz.findUnique.mockResolvedValue(null);
  db.evaluacion.findUnique.mockResolvedValue(evaluacion([vf("a")]));
  resolver.mockResolvedValue(resolucion([vf("a")]));
});
afterEach(() => vi.useRealTimers());

describe("markdown never breaks the exam", () => {
  it("renders non-text values and rejects them on import", () => {
    expect(textoPlano(42 as unknown as string)).toBe("42");
    expect(parseMarkdown(7 as unknown as string)).toEqual([{ t: "p", c: ["7"] }]);
    for (const campo of ["texto", "enunciado", "retroalimentacion"]) {
      expect(validarPregunta({ ...vf("a"), [campo]: 42 })).toContain("texto");
    }
  });

  it.each(["[", "[a ", "**a ", "__a ", " *a", " _a", "[a](http://", "` "])(
    "parses a long run of unmatched %j quickly",
    (trozo) => {
      const largo = trozo.repeat(Math.ceil(60_000 / trozo.length));
      const inicio = performance.now();
      parseMarkdown(largo);
      expect(performance.now() - inicio).toBeLessThan(1500);
    },
  );
});

describe("an active attempt keeps its questions", () => {
  it("stores the presented questions with the attempt", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(null);
    const data = await (await iniciar()).json();
    const { create } = db.sesionEvaluacion.upsert.mock.calls[0][0];
    expect(create.preguntasPresentadas).toEqual([{ id: "a", codigoRA: null, pregunta: vf("a") }]);
    expect(create.iniciadoEn).toEqual(AHORA);
    expect(data.intentoIniciadoEn).toBe(AHORA.toISOString());
  });

  it("resumes the same set although the bank changed", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion([guardada("a")]));
    resolver.mockResolvedValue(resolucion([vf("z")]));
    const data = await (await iniciar()).json();
    expect(data.preguntas.map((p: { id: string }) => p.id)).toEqual(["a"]);
    expect(data.preguntas[0]).not.toHaveProperty("respuestaCorrecta");
    expect(db.sesionEvaluacion.upsert).not.toHaveBeenCalled();
  });

  it("fails loudly when an older attempt cannot be rebuilt", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion([{ id: "borrada", codigoRA: null }]));
    const res = await iniciar();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("cambió");
    expect(db.sesionEvaluacion.upsert).not.toHaveBeenCalled();
  });

  it("grades a removed or edited question with what the learner saw", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion([guardada("a")]));
    db.evaluacion.findUnique.mockResolvedValue(evaluacion([vf("a", "falso")]));
    expect((await (await finalizar()).json()).resultado.puntajeTotal).toBe(100);
    db.evaluacion.findUnique.mockResolvedValue(evaluacion([]));
    expect((await (await finalizar()).json()).resultado.puntajeTotal).toBe(100);
    expect(db.resultado.create.mock.calls[0][0].data.preguntasPresentadas).toEqual([guardada("a")]);
  });

  it("refuses answers of an attempt that was replaced", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion([guardada("a")]));
    const res = await finalizar({ intentoIniciadoEn: "2020-01-01T00:00:00.000Z" });
    expect(res.status).toBe(409);
    expect(db.sesionEvaluacion.deleteMany).not.toHaveBeenCalled();
    expect((await finalizar({ intentoIniciadoEn: iniciadoEn.toISOString() })).status).toBe(200);
  });
});

describe("reports that never reached the server", () => {
  const id = (n: number) => `0f8fad5b-d9cb-469f-a165-70867728950${n}`;
  const evento = (segundosAtras: number, extra = {}) => ({
    evento: "blur",
    registradoEn: new Date(AHORA.getTime() - segundosAtras * 1000),
    ...extra,
  });
  beforeEach(() => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion([guardada("a")]));
    db.incidenciaAntiplagio.findMany.mockResolvedValue([evento(300, { id: "s1" }), evento(200, { id: `c_${id(1)}` })]);
  });
  const pendiente = (n: number, hace: number) => ({ id: id(n), evento: "blur", hace });

  it("are counted with the submission and annul the attempt", async () => {
    const data = await (await finalizar({ incidenciasPendientes: [pendiente(2, 5_000)] })).json();
    expect(data).toMatchObject({ anulada: true, paraRevision: true, incidenciasAntiplagio: 3, resultado: { puntajeTotal: 0 } });
    expect(db.resultado.create.mock.calls[0][0].data.eventosAntiplagio).toHaveLength(3);
  });

  it("are not counted twice by id, nor from before the attempt", async () => {
    const data = await (
      await finalizar({
        incidenciasPendientes: [
          pendiente(1, 200_000), // the server already has this report
          pendiente(4, 3_600_000), // before the attempt started
          pendiente(5, 9_000),
          pendiente(5, 9_000),
        ],
      })
    ).json();
    expect(data.incidenciasAntiplagio).toBe(3);
  });

  it.each([
    ["too many", Array.from({ length: 51 }, (_, i) => pendiente(2, i))],
    ["an unknown event", [{ ...pendiente(2, 1), evento: "otro" }]],
    ["a negative age", [pendiente(2, -1)]],
    ["a made-up id", [{ ...pendiente(2, 1), id: "x" }]],
  ])("rejects %s", async (_, incidenciasPendientes) => {
    expect((await finalizar({ incidenciasPendientes })).status).toBe(400);
  });
});

describe("a stale review decision", () => {
  const marcado = {
    id: "r1",
    puntaje: 80,
    aprobado: true,
    anulada: false,
    paraRevision: true,
    revision: null as string | null,
    revisadaEn: null as Date | null,
    resultadosRA: null,
    antesDeAnular: null,
  };
  const revisar = async (body: unknown) => {
    const { PATCH } = await import("@/app/api/instructor/resultados/[id]/route");
    return PATCH(
      new NextRequest("http://test/x", { method: "PATCH", body: JSON.stringify(body) }),
      { params: Promise.resolve({ id: "r1" }) },
    );
  };

  it("keeps a timestamp after reopening", () => {
    const descartado = { ...marcado, ...aplicarRevision(marcado, "descartar", AHORA) };
    expect(aplicarRevision(descartado, "reabrir", AHORA)).toMatchObject({ revision: null, revisadaEn: AHORA });
  });

  it("writes only over the version it read", async () => {
    db.resultado.findFirst.mockResolvedValue(marcado);
    db.resultado.updateMany.mockResolvedValue({ count: 1 });
    await revisar({ accion: "anular" });
    expect(db.resultado.updateMany.mock.calls[0][0].where).toEqual({
      id: "r1",
      revision: null,
      revisadaEn: null,
    });
  });

  it("refuses a decision taken over an older screen", async () => {
    db.resultado.findFirst.mockResolvedValue({ ...marcado, revisadaEn: AHORA });
    expect((await revisar({ accion: "anular", revisadaEn: null })).status).toBe(409);
    expect(db.resultado.updateMany).not.toHaveBeenCalled();
  });
});

describe("concurrent uploads", () => {
  let dir: string;
  beforeEach(() => {
    vi.useRealTimers();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "uploads-"));
    vi.stubEnv("UPLOAD_DIR", dir);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("accepts the one that fits, and charges only files that exist", async () => {
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#000" } }).png().toBuffer();
    const filas = new Map<string, number>();
    let n = 0;
    db.appConfig.findUnique.mockResolvedValue(null);
    db.imagenSubida.create.mockImplementation(async ({ data }) => {
      // The file is already on disk when the quota is charged
      expect(fs.existsSync(path.join(dir, data.nombre))).toBe(true);
      filas.set(String(++n), data.bytes);
      return { id: String(n) };
    });
    db.imagenSubida.delete.mockImplementation(async ({ where }) => filas.delete(where.id));
    const MB = 1024 * 1024;
    let tamano = 0;
    db.imagenSubida.aggregate.mockImplementation(async () => {
      const suma = [...filas.values()].reduce((a, b) => a + b, 0);
      tamano ||= suma;
      // Room for exactly one of these images in a 1 MB quota
      return { _sum: { bytes: MB - Math.floor(tamano * 1.5) + suma } };
    });
    const r = await Promise.allSettled([
      guardarImagenLocal("inst-1", png, 1),
      guardarImagenLocal("inst-1", png, 1),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(fs.readdirSync(dir)).toHaveLength(1);
    expect(filas.size).toBe(1);
  });
});

describe("re-downloading the report", () => {
  const fila = (extra: Record<string, unknown>) => ({
    cedula: "1234",
    presentadoEn: AHORA,
    respuestas: { a: { preguntaId: "a", respuestaIds: ["verdadero"] } },
    evaluacion: { ...evaluacion([vf("a", "falso")]) },
    ...extra,
  });
  const pedir = async () => {
    const { POST } = await import("@/app/api/evaluacion/pdf-resultado/[id]/route");
    const res = await POST(new NextRequest("http://test/x", { method: "POST", body: JSON.stringify({ cedula: "1234" }) }), {
      params: Promise.resolve({ id: "r" }),
    });
    return res.json();
  };
  // Assigned with the code turned off: the report asks for none
  beforeEach(() => db.asignacion.findUnique.mockResolvedValue({ codigoAcceso: null }));

  it("grades with the questions stored on the result, not the edited bank", async () => {
    db.resultado.findFirst.mockResolvedValue(fila({ preguntasPresentadas: [guardada("a")] }));
    const data = await pedir();
    // No ficha has it open, so closed: the key is the stored one, not the edited bank's
    expect(data.preguntas[0].respuestaCorrecta).toEqual(["verdadero"]);
    expect(data.resultado.detalleDelBancoActual).toBe(false);
  });

  it("says so when an older result has no stored questions", async () => {
    db.resultado.findFirst.mockResolvedValue(fila({ preguntasPresentadas: null }));
    expect((await pedir()).resultado.detalleDelBancoActual).toBe(true);
  });
});

describe("the deadline is enforced on submission", () => {
  const conExpiracion = (ms: number) => ({
    ...sesion([guardada("a")]),
    expiradoEn: new Date(AHORA.getTime() + ms),
  });

  it("rejects answers sent after the attempt expired, keeping nothing", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(conExpiracion(-1));
    const res = await finalizar();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/tiempo/i);
    expect(db.resultado.create).not.toHaveBeenCalled();
    expect(db.sesionEvaluacion.deleteMany).not.toHaveBeenCalled();
  });

  it("accepts the timer's own submission inside the grace margin", async () => {
    // The browser sends at the limit; expiradoEn is 30 s later
    db.sesionEvaluacion.findUnique.mockResolvedValue(conExpiracion(1_000));
    const res = await finalizar();
    expect(res.status).toBe(200);
    expect(db.resultado.create).toHaveBeenCalledTimes(1);
  });
});

describe("only the browser that started the attempt can send it", () => {
  it("refuses answers that do not name the start they belong to", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion([guardada("a")]));
    const res = await finalizar({ intentoIniciadoEn: undefined });
    expect(res.status).toBe(409);
    expect(db.resultado.create).not.toHaveBeenCalled();
  });
});
