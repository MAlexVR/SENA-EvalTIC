import { describe, it, expect } from "vitest";
import {
  resolverAsignacion,
  fichasDisponibles,
  getEstadoAsignacion,
  type Candidata,
} from "@/lib/asignaciones";

const now = new Date("2026-06-15T12:00:00Z");
const past = new Date("2026-01-01T00:00:00Z");
const future = new Date("2026-12-31T00:00:00Z");

const candidata = (id: string, extra: Partial<Candidata> = {}): Candidata => ({
  id,
  fechaInicio: null,
  fechaFin: null,
  evaluacion: { fechaInicio: null, fechaFin: null },
  inscrito: true,
  ...extra,
});

describe("resolverAsignacion", () => {
  it("reports sin_asignacion when there is no active assignment", () => {
    expect(resolverAsignacion([], now).tipo).toBe("sin_asignacion");
  });

  it("selects the only in-date assignment without asking", () => {
    const r = resolverAsignacion([candidata("a")], now);
    expect(r).toMatchObject({ tipo: "ok", asignacion: { id: "a" } });
  });

  it("asks to choose when several are in date", () => {
    const r = resolverAsignacion([candidata("a"), candidata("b")], now);
    expect(r.tipo).toBe("elegir");
    expect(r.tipo === "elegir" && r.opciones.map((o) => o.id)).toEqual(["a", "b"]);
  });

  it("honors the chosen assignment", () => {
    const r = resolverAsignacion([candidata("a"), candidata("b")], now, "b");
    expect(r).toMatchObject({ tipo: "ok", asignacion: { id: "b" } });
  });

  it("rejects a chosen assignment that is not available", () => {
    expect(resolverAsignacion([candidata("a")], now, "zzz").tipo).toBe("no_disponible");
  });

  it("ignores out-of-date assignments", () => {
    const r = resolverAsignacion([candidata("a", { fechaFin: past }), candidata("b")], now);
    expect(r).toMatchObject({ tipo: "ok", asignacion: { id: "b" } });
  });

  it("reports the effective date when nothing is in date", () => {
    const r = resolverAsignacion(
      [candidata("a", { evaluacion: { fechaInicio: future, fechaFin: null } })],
      now,
    );
    expect(r).toEqual({ tipo: "fuera_de_vigencia", vigencia: { ok: false, reason: "antes", fecha: future } });
  });

  it("considers only the fichas where the learner is enrolled", () => {
    // Two instructors using the same ficha number
    const r = resolverAsignacion([candidata("other", { inscrito: false }), candidata("mine")], now);
    expect(r).toMatchObject({ tipo: "ok", asignacion: { id: "mine" } });
  });

  it("reports the learner's own dates even if another ficha is in date", () => {
    const r = resolverAsignacion(
      [candidata("other", { inscrito: false }), candidata("mine", { fechaFin: past })],
      now,
    );
    expect(r).toMatchObject({ tipo: "fuera_de_vigencia", vigencia: { reason: "despues" } });
  });

  it("reports no_inscrito when no ficha has the learner", () => {
    expect(resolverAsignacion([candidata("a", { inscrito: false })], now).tipo).toBe("no_inscrito");
  });
});

describe("fichasDisponibles", () => {
  const item = (numero: string, fechaFin: Date | null = null) => ({
    fechaInicio: null,
    fechaFin,
    evaluacion: { fechaInicio: null, fechaFin: null },
    ficha: { numero, programa: `P ${numero}` },
  });

  it("lists each in-date ficha number once, sorted", () => {
    expect(fichasDisponibles([item("2"), item("1"), item("2"), item("3", past)], now)).toEqual([
      { numero: "1", programa: "P 1" },
      { numero: "2", programa: "P 2" },
    ]);
  });
});

describe("getEstadoAsignacion", () => {
  const evaluacion = { activa: true, fechaInicio: null, fechaFin: null };
  const asignacion = { activa: true, fechaInicio: null, fechaFin: null };

  it("derives the state from assignment, evaluation and effective dates", () => {
    expect(getEstadoAsignacion(asignacion, evaluacion, now)).toBe("activa");
    expect(getEstadoAsignacion({ ...asignacion, activa: false }, evaluacion, now)).toBe("inactiva");
    expect(getEstadoAsignacion(asignacion, { ...evaluacion, activa: false }, now)).toBe("evaluacion_inactiva");
    expect(getEstadoAsignacion({ ...asignacion, fechaInicio: future }, evaluacion, now)).toBe("programada");
    expect(getEstadoAsignacion({ ...asignacion, fechaFin: past }, evaluacion, now)).toBe("vencida");
  });
});
