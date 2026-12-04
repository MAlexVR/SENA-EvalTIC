/**
 * Pure rules for ficha ↔ evaluation assignments (no database access).
 */
import {
  getEffectiveDates,
  isVigente,
  type DateSource,
  type VigenciaResult,
} from "@/lib/effective-dates";

export interface Candidata extends DateSource {
  id: string;
  evaluacion: DateSource;
  /** Whether the learner is in the roster of this assignment's ficha. */
  inscrito: boolean;
}

type FueraDeVigencia = Extract<VigenciaResult, { ok: false }>;

export type Resolucion<T> =
  | { tipo: "ok"; asignacion: T }
  | { tipo: "elegir"; opciones: T[] }
  | { tipo: "sin_asignacion" }
  | { tipo: "fuera_de_vigencia"; vigencia: FueraDeVigencia }
  | { tipo: "no_inscrito" }
  | { tipo: "no_disponible" };

/**
 * Resolves which assignment a learner takes. `candidatas` are every active
 * assignment (of an active evaluation) for a ficha number, across instructors.
 */
export function resolverAsignacion<T extends Candidata>(
  candidatas: T[],
  now: Date,
  seleccionada?: string | null,
): Resolucion<T> {
  if (candidatas.length === 0) return { tipo: "sin_asignacion" };

  const inscritas = candidatas.filter((c) => c.inscrito);
  const propias = inscritas.length > 0 ? inscritas : candidatas;
  const estados = propias.map((c) => ({
    candidata: c,
    vigencia: isVigente(getEffectiveDates(c, c.evaluacion), now),
  }));
  const vigentes = estados.filter((e) => e.vigencia.ok).map((e) => e.candidata);

  if (vigentes.length === 0) {
    const fallos = estados
      .map((e) => e.vigencia)
      .filter((v): v is FueraDeVigencia => !v.ok);
    // Prefer the next opening; otherwise the most recent closing.
    fallos.sort((a, b) => {
      if (a.reason !== b.reason) return a.reason === "antes" ? -1 : 1;
      const diff = a.fecha.getTime() - b.fecha.getTime();
      return a.reason === "antes" ? diff : -diff;
    });
    return { tipo: "fuera_de_vigencia", vigencia: fallos[0] };
  }

  if (inscritas.length === 0) return { tipo: "no_inscrito" };

  if (seleccionada) {
    const asignacion = vigentes.find((c) => c.id === seleccionada);
    return asignacion ? { tipo: "ok", asignacion } : { tipo: "no_disponible" };
  }
  return vigentes.length === 1
    ? { tipo: "ok", asignacion: vigentes[0] }
    : { tipo: "elegir", opciones: vigentes };
}

/** Distinct ficha numbers that currently have an in-date assignment. */
export function fichasDisponibles(
  asignaciones: (DateSource & {
    evaluacion: DateSource;
    ficha: { numero: string; programa: string };
  })[],
  now: Date,
): { numero: string; programa: string }[] {
  const porNumero = new Map<string, string>();
  for (const a of asignaciones) {
    if (!isVigente(getEffectiveDates(a, a.evaluacion), now).ok) continue;
    if (!porNumero.has(a.ficha.numero)) porNumero.set(a.ficha.numero, a.ficha.programa);
  }
  return [...porNumero]
    .map(([numero, programa]) => ({ numero, programa }))
    .sort((a, b) => a.numero.localeCompare(b.numero));
}

export type EstadoAsignacion =
  | "activa"
  | "inactiva"
  | "evaluacion_inactiva"
  | "programada"
  | "vencida";

export function getEstadoAsignacion(
  asignacion: DateSource & { activa: boolean },
  evaluacion: DateSource & { activa: boolean },
  now: Date,
): EstadoAsignacion {
  if (!asignacion.activa) return "inactiva";
  if (!evaluacion.activa) return "evaluacion_inactiva";
  const vigencia = isVigente(getEffectiveDates(asignacion, evaluacion), now);
  if (vigencia.ok) return "activa";
  return vigencia.reason === "antes" ? "programada" : "vencida";
}
