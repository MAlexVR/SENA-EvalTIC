import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { demasiadoGrande, leerJson } from "@/lib/cuerpo";
import { EVENTOS_ANTIPLAGIO, VENTANA_INTERRUPCION_MS, intentoActivo, idDeReporte } from "@/lib/integridad";

const heartbeatSchema = z.object({
  cedula:       z.string().min(4).max(20),
  evaluacionId: z.string().min(1).max(100),
  fichaId:      z.string().min(1).max(100),
  evento:       z.enum(EVENTOS_ANTIPLAGIO),
  clientTimestamp: z.number().optional(),
  // Lets the submission recognise a report that did arrive
  id: z.string().uuid().optional(),
  // The start the browser was told when it got in with the session code
  intentoIniciadoEn: z.string().max(40).optional(),
});

export async function POST(req: NextRequest) {
  const cuerpo = await leerJson(req, 4 * 1024);
  if (!cuerpo) return demasiadoGrande();
  const raw = heartbeatSchema.safeParse(cuerpo.datos);
  if (!raw.success) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const { cedula, evaluacionId, fichaId, evento, id, intentoIniciadoEn } = raw.data;
  const clave = { cedula, evaluacionId, fichaId };

  const { prisma } = await import("@/lib/prisma");

  const sesion = await prisma.sesionEvaluacion.findUnique({
    where: { cedula_evaluacionId_fichaId: clave },
  });
  // Without that start a classmate could add incidents to someone else
  if (!intentoActivo(sesion) || intentoIniciadoEn !== sesion.iniciadoEn.toISOString()) {
    return NextResponse.json({ ok: false }, { status: 409 });
  }

  // registradoEn se asigna por @default(now()) — no confiamos en el cliente
  let nueva;
  try {
    nueva = await prisma.incidenciaAntiplagio.create({
      data: { ...clave, evento, ...(id && { id: idDeReporte(id) }) },
    });
  } catch (error) {
    // The same report sent twice is already stored
    if ((error as { code?: string }).code === "P2002") return NextResponse.json({ ok: true });
    throw error;
  }
  // A report with an id already stands for one exit: its arrival time says
  // nothing (a delayed one may land next to the following exit)
  if (id) return NextResponse.json({ ok: true });

  // One record per interruption: create first, then keep only the earliest, so
  // simultaneous reports cannot both survive (no transactions on Neon HTTP)
  const primera = await prisma.incidenciaAntiplagio.findFirst({
    where: {
      ...clave,
      registradoEn: {
        gte: new Date(nueva.registradoEn.getTime() - VENTANA_INTERRUPCION_MS),
        lte: nueva.registradoEn,
      },
    },
    orderBy: [{ registradoEn: "asc" }, { id: "asc" }],
  });
  if (primera && primera.id !== nueva.id) {
    await prisma.incidenciaAntiplagio.delete({ where: { id: nueva.id } });
  }

  return NextResponse.json({ ok: true });
}
