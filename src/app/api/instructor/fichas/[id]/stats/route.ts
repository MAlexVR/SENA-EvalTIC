import { NextRequest, NextResponse } from "next/server";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

// Metrics of one ficha for one evaluation (?evaluacionId=, default: first assigned)
export async function GET(req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id } = await params;
  const solicitada = new URL(req.url).searchParams.get("evaluacionId");

  const ficha = await prisma.ficha.findFirst({
    where: { id, instructorId: session.user.instructorId },
    select: {
      asignaciones: {
        orderBy: { creadoEn: "asc" },
        select: {
          activa: true,
          fechaInicio: true,
          fechaFin: true,
          evaluacion: {
            select: { id: true, nombre: true, competencia: true, maxIntentos: true },
          },
        },
      },
    },
  });

  if (!ficha) {
    return NextResponse.json({ error: "Ficha no encontrada" }, { status: 404 });
  }

  const asignacion = solicitada
    ? ficha.asignaciones.find((a) => a.evaluacion.id === solicitada)
    : ficha.asignaciones[0];

  const [totalAprendices, resultados] = await Promise.all([
    prisma.aprendiz.count({ where: { fichaId: id } }),
    asignacion
      ? prisma.resultado.findMany({
          where: { fichaId: id, evaluacionId: asignacion.evaluacion.id, esPrueba: false },
          select: { cedula: true, puntaje: true, aprobado: true },
        })
      : Promise.resolve([]),
  ]);

  const totalPresentaciones = resultados.length;

  // Distinct cedulas con al menos 1 aprobado
  const aprobadosPorCedula = new Set(
    resultados.filter((r) => r.aprobado).map((r) => r.cedula)
  );
  const aprendicesAprobados = aprobadosPorCedula.size;

  const tasaAprobacion =
    totalPresentaciones > 0
      ? Math.round((resultados.filter((r) => r.aprobado).length / totalPresentaciones) * 100)
      : 0;

  const promedioPuntaje =
    totalPresentaciones > 0
      ? Math.round(
          resultados.reduce((acc, r) => acc + r.puntaje, 0) / totalPresentaciones
        )
      : 0;

  return NextResponse.json({
    totalAprendices,
    totalPresentaciones,
    aprendicesAprobados,
    tasaAprobacion,
    promedioPuntaje,
    evaluacion: asignacion
      ? {
          ...asignacion.evaluacion,
          activa: asignacion.activa,
          fechaInicio: asignacion.fechaInicio?.toISOString() ?? null,
          fechaFin: asignacion.fechaFin?.toISOString() ?? null,
        }
      : null,
  });
}
