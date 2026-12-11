import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  MENSAJE_DEMASIADOS_FALLOS,
  reservarAcceso,
  puedeVerInforme,
} from "@/lib/codigo-acceso";
import { demasiadoGrande, leerJson } from "@/lib/cuerpo";
import { ipCliente } from "@/lib/ip-cliente";
import { registrarError } from "@/lib/registro";

const schema = z.object({
  ficha: z.string().min(1).max(50),
  cedula: z.string().min(1).max(20),
  codigo: z.string().max(20).optional(),
});

/**
 * Public: the learner's past results of a ficha, also after the evaluation
 * closed and the ficha left the home page. Gated like the report itself; only
 * evaluation names and dates come back.
 */
export async function POST(req: NextRequest) {
  const cuerpo = await leerJson(req, 4 * 1024);
  if (!cuerpo) return demasiadoGrande();
  const parsed = schema.safeParse(cuerpo.datos);
  if (!parsed.success) {
    return NextResponse.json({ error: "Escribe tu ficha y tu documento." }, { status: 400 });
  }
  const { ficha, cedula, codigo } = parsed.data;

  const ip = ipCliente(req.headers);
  const acceso = reservarAcceso(ip, cedula);
  if (!acceso) {
    return NextResponse.json({ error: MENSAJE_DEMASIADOS_FALLOS }, { status: 429 });
  }

  try {
    const { prisma } = await import("@/lib/prisma");
    const resultados = await prisma.resultado.findMany({
      where: { cedula, esPrueba: false, ficha: { numero: ficha } },
      orderBy: { presentadoEn: "desc" },
      take: 50,
      select: {
        id: true,
        fichaId: true,
        evaluacionId: true,
        codigoAcceso: true,
        intento: true,
        presentadoEn: true,
        evaluacion: { select: { nombre: true } },
      },
    });

    const informes = [];
    for (const r of resultados) {
      const asignacion = await prisma.asignacion.findUnique({
        where: { fichaId_evaluacionId: { fichaId: r.fichaId, evaluacionId: r.evaluacionId } },
        select: { codigoAcceso: true },
      });
      if (!puedeVerInforme(asignacion, r.codigoAcceso, codigo)) continue;
      informes.push({
        id: r.id,
        evaluacion: r.evaluacion.nombre,
        intento: r.intento,
        presentadoEn: r.presentadoEn.toISOString(),
      });
    }
    if (informes.length > 0) acceso.acierto();

    return NextResponse.json({ informes });
  } catch (error) {
    registrarError("Error al buscar informes", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
