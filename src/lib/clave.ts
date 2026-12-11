/**
 * When a learner may see the answers: once the evaluation is closed for every
 * ficha that has it and nobody is presenting it. Until then nothing that tells
 * them leaves the server.
 */
import { getEffectiveDates, type DateSource } from "@/lib/effective-dates";
import { sanitizarParaCliente } from "@/lib/question-preparation";

// The bank is hand written JSON
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Pregunta = Record<string, any>;

export type AsignacionClave = DateSource & { activa: boolean };

/** Closed: unassigned, switched off or past its effective end. */
export function cierreDeClave(
  asignacion: AsignacionClave | null | undefined,
  evaluacion: DateSource & { activa: boolean },
  ahora: Date = new Date(),
): { cerrada: boolean; desde: Date | null } {
  if (!asignacion || asignacion.activa === false || evaluacion.activa === false) {
    return { cerrada: true, desde: null };
  }
  const { fechaFin } = getEffectiveDates(asignacion, evaluacion);
  return fechaFin && ahora > fechaFin
    ? { cerrada: true, desde: null }
    : { cerrada: false, desde: fechaFin };
}

/**
 * The same questions go to every ficha, so one that is still open, or anyone
 * still presenting, keeps them hidden from all. `desde` is when the last open
 * one ends, when they all have an end.
 */
export async function estadoClave(
  evaluacion: DateSource & { activa: boolean },
  evaluacionId: string,
): Promise<{ disponible: boolean; desde: string | null }> {
  const ahora = new Date();
  const { prisma } = await import("@/lib/prisma");
  const asignaciones = await prisma.asignacion.findMany({
    where: { evaluacionId },
    select: { activa: true, fechaInicio: true, fechaFin: true },
  });
  const abiertas = asignaciones
    .map((a) => cierreDeClave(a, evaluacion, ahora))
    .filter((c) => !c.cerrada);
  if (abiertas.length > 0) {
    const fines = abiertas.map((c) => c.desde?.getTime());
    return {
      disponible: false,
      desde: fines.every((f) => f !== undefined) ? new Date(Math.max(...fines)).toISOString() : null,
    };
  }
  const presentando = await prisma.sesionEvaluacion.count({
    // The instructor's own test attempt does not count
    where: { evaluacionId, fichaId: { not: "prueba" }, expiradoEn: { gt: ahora } },
  });
  return { disponible: !presentando, desde: null };
}

/** An RA score over one or two questions tells whether each was right. */
const MINIMO_PREGUNTAS_POR_RA = 3;

export function detalleRaRevela(
  resultadosRA: { codigo: string }[] | null | undefined,
  presentadas: { codigoRA?: string | null }[] | null | undefined,
): boolean {
  return !!resultadosRA?.some(
    (ra) =>
      (presentadas ?? []).filter((p) => p.codigoRA === ra.codigo).length <
      MINIMO_PREGUNTAS_POR_RA,
  );
}

/** The question as the exam screen showed it. */
export const sinClave = (q: Pregunta) => sanitizarParaCliente(q, q.tipo);

/** With the answers and feedback, for the review once it is closed. */
export function conClave(q: Pregunta) {
  const r = sinClave(q);
  for (const campo of ["retroalimentacion", "respuestaCorrecta", "tolerancia", "pares", "zonaCorrecta"]) {
    if (q[campo] !== undefined) r[campo] = q[campo];
  }
  if (q.tipo === "completar" && Array.isArray(q.segmentos)) r.segmentos = q.segmentos;
  return r;
}
