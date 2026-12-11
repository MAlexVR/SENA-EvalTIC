/**
 * Database access for ficha ↔ evaluation assignments.
 * No nested writes or upserts: the Neon HTTP adapter has no transactions.
 */
import { prisma } from "@/lib/prisma";
import { resolverAsignacion, type Resolucion } from "@/lib/asignaciones";
import { coincideCodigo } from "@/lib/codigo-acceso";

/** Every active assignment for a ficha number, flagged with the learner's enrollment. */
async function buscarCandidatas(numero: string, cedula: string) {
  const asignaciones = await prisma.asignacion.findMany({
    where: { activa: true, evaluacion: { activa: true }, ficha: { numero } },
    include: {
      ficha: {
        select: {
          id: true,
          numero: true,
          programa: true,
          aprendices: { where: { cedula } },
        },
      },
      evaluacion: true,
    },
    orderBy: { creadoEn: "asc" },
  });

  return asignaciones.map((a) => ({
    ...a,
    inscrito: a.ficha.aprendices.length > 0,
    aprendiz: a.ficha.aprendices[0],
  }));
}

export type CandidataDB = Awaited<ReturnType<typeof buscarCandidatas>>[number];

export async function resolverParaAprendiz(
  numero: string,
  cedula: string,
  seleccionada?: string | null,
  codigo?: unknown,
): Promise<Resolucion<CandidataDB> & { probado?: boolean }> {
  const candidatas = await buscarCandidatas(numero, cedula);
  const abiertas = candidatas.filter(
    (c) => !c.codigoAcceso || coincideCodigo(c.codigoAcceso, codigo),
  );
  // Without the code nothing about the learner or the dates is told: a wrong
  // code and an unknown document get the same answer
  if (candidatas.some((c) => c.codigoAcceso) && !abiertas.some((c) => c.inscrito)) {
    return { tipo: "no_inscrito" };
  }
  // Enrolled and with the right code: a code that was turned off proves nothing
  const probado = candidatas.some((c) => c.inscrito && coincideCodigo(c.codigoAcceso, codigo));
  return { ...resolverAsignacion(abiertas, new Date(), seleccionada), probado };
}

/** Options shown to the learner when a ficha has several evaluations. */
export function describirOpciones(opciones: CandidataDB[]) {
  return opciones.map((o) => ({
    asignacionId: o.id,
    evaluacion: o.evaluacion.nombre,
    competencia: o.evaluacion.competencia,
    programa: o.ficha.programa,
  }));
}

export const MENSAJE_NO_INSCRITO =
  "No encontramos tu inscripción. Revisa la ficha, tu documento y el código de la sesión con tu instructor.";
export const MENSAJE_SIN_ASIGNACION =
  "Ficha no válida o sin evaluación activa. Verifica el número con tu instructor.";
export const MENSAJE_NO_DISPONIBLE =
  "La evaluación seleccionada ya no está disponible. Vuelve a verificar tu registro.";

export async function getIntentosExtra(aprendizId: string, evaluacionId: string) {
  const registro = await prisma.intentoExtra.findUnique({
    where: { aprendizId_evaluacionId: { aprendizId, evaluacionId } },
  });
  return registro?.cantidad ?? 0;
}

export async function setIntentosExtra(
  aprendizId: string,
  evaluacionId: string,
  cantidad: number,
) {
  const where = { aprendizId_evaluacionId: { aprendizId, evaluacionId } };
  const registro = await prisma.intentoExtra.findUnique({ where });
  if (registro) {
    await prisma.intentoExtra.update({ where, data: { cantidad } });
  } else {
    await prisma.intentoExtra.create({ data: { aprendizId, evaluacionId, cantidad } });
  }
}
