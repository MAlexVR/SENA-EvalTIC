import { NextRequest, NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import { resolverAsignacion } from "@/lib/asignaciones";
import { registrarError } from "@/lib/registro";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const numero = searchParams.get("numero");

  if (!numero) {
    return NextResponse.json({ valida: false, error: "Número de ficha requerido" }, { status: 400 });
  }

  // Solo tiene sentido validar contra DB cuando el backend DB está activo
  if (!APP_CONFIG.useDatabaseBackend) {
    // En modo legacy no hay validación de fichas; siempre es válida
    return NextResponse.json({ valida: true });
  }

  try {
    const { prisma } = await import("@/lib/prisma");

    const asignaciones = await prisma.asignacion.findMany({
      where: { activa: true, evaluacion: { activa: true }, ficha: { numero } },
      select: {
        id: true,
        fechaInicio: true,
        fechaFin: true,
        ficha: { select: { programa: true } },
        evaluacion: { select: { nombre: true, fechaInicio: true, fechaFin: true } },
      },
    });

    // Sin roster aquí: todas las asignaciones con ese número cuentan
    const resolucion = resolverAsignacion(
      asignaciones.map((a) => ({ ...a, inscrito: true })),
      new Date(),
    );

    if (resolucion.tipo === "fuera_de_vigencia") {
      const { reason, fecha } = resolucion.vigencia;
      return NextResponse.json({
        valida: false,
        error:
          reason === "antes"
            ? `Disponible desde el ${fecha.toLocaleDateString("es-CO")}`
            : `Venció el ${fecha.toLocaleDateString("es-CO")}`,
      });
    }

    const asignacion =
      resolucion.tipo === "ok"
        ? resolucion.asignacion
        : resolucion.tipo === "elegir"
          ? resolucion.opciones[0]
          : null;
    if (!asignacion) {
      return NextResponse.json({ valida: false });
    }

    return NextResponse.json({
      valida: true,
      programa: asignacion.ficha.programa,
      evaluacion: asignacion.evaluacion.nombre,
    });
  } catch (error) {
    registrarError("Error al validar ficha", error);
    return NextResponse.json({ valida: false, error: "Error interno" }, { status: 500 });
  }
}
