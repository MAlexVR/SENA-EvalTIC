/** Estados y acciones de la revisión antiplagio. */

export type AccionRevision = "anular" | "descartar" | "reabrir";
export type EstadoRevision = "pendiente" | "anulada" | "descartada" | "anulada_automatica";

export const ETIQUETA_REVISION: Record<EstadoRevision, string> = {
  pendiente: "Revisión pendiente",
  anulada: "Anulada",
  descartada: "Alerta descartada",
  // Resultados anulados antes de que existiera la revisión
  anulada_automatica: "Anulada automáticamente",
};

export function estadoRevision(r: {
  anulada?: boolean | null;
  paraRevision?: boolean | null;
  revision?: string | null;
}): EstadoRevision | null {
  if (r.revision === "anulada") return "anulada";
  if (r.anulada) return "anulada_automatica";
  if (r.revision === "descartada") return "descartada";
  return r.paraRevision ? "pendiente" : null;
}

export function filtroRevision(valor: string | null | undefined) {
  if (valor === "pendiente") return { paraRevision: true, revision: null };
  if (valor === "anulada") return { anulada: true };
  if (valor === "descartada") return { revision: "descartada" };
  return {};
}

interface Nota {
  puntaje: number;
  aprobado: boolean;
  resultadosRA: unknown;
}

export interface ResultadoRevisable extends Nota {
  anulada: boolean;
  paraRevision: boolean;
  revision: string | null;
  antesDeAnular: unknown;
}

export function anularNota<T extends { puntaje: number; aprobado: boolean }>(
  nota: { puntaje: number; aprobado: boolean; resultadosRA: T[] | null },
) {
  return {
    anulada: true,
    revision: "anulada" as const,
    puntaje: 0,
    aprobado: false,
    antesDeAnular: nota,
    resultadosRA: nota.resultadosRA?.map((ra) => ({ ...ra, puntaje: 0, aprobado: false })) ?? null,
  };
}

/** Devuelve los campos a guardar, o null si la acción no aplica. */
export function aplicarRevision(
  r: ResultadoRevisable,
  accion: AccionRevision,
  ahora: Date = new Date(),
) {
  const estado = estadoRevision(r);
  if (!r.paraRevision || estado === "anulada_automatica") return null;
  const restaurada =
    estado === "anulada"
      ? { ...(r.antesDeAnular as Nota), anulada: false, antesDeAnular: null }
      : {};

  if (accion === "anular") {
    if (estado === "anulada") return null;
    const ra = r.resultadosRA as { puntaje: number; aprobado: boolean }[] | null;
    return {
      ...anularNota({ puntaje: r.puntaje, aprobado: r.aprobado, resultadosRA: ra }),
      revisadaEn: ahora,
    };
  }
  if (accion === "descartar") {
    if (estado === "descartada") return null;
    return { revision: "descartada", revisadaEn: ahora, ...restaurada };
  }
  if (estado === "pendiente") return null;
  // A timestamp stays: a request read before this decision must not apply
  return { revision: null, revisadaEn: ahora, ...restaurada };
}
