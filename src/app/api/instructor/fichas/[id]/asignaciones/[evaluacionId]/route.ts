import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";
import { generarCodigo } from "@/lib/codigo-acceso";
import { fechasSchema, rangoValido, MENSAJE_RANGO_INVALIDO } from "@/lib/asignacion-schema";

type Params = { params: Promise<{ id: string; evaluacionId: string }> };

const schema = fechasSchema.extend({
  activa: z.boolean().optional(),
  // Session code: a new one, or none at all
  codigo: z.enum(["regenerar", "quitar"]).optional(),
});

async function getAsignacion({ params }: Params) {
  const session = await requireInstructor();
  const { id: fichaId, evaluacionId } = await params;

  const ficha = await prisma.ficha.findFirst({
    where: { id: fichaId, instructorId: session.user.instructorId },
    select: { id: true },
  });
  if (!ficha) return null;

  return prisma.asignacion.findUnique({
    where: { fichaId_evaluacionId: { fichaId, evaluacionId } },
  });
}

const noEncontrada = () =>
  NextResponse.json({ error: "Asignación no encontrada" }, { status: 404 });

// Activation, date overrides and session code of one assignment
export async function PATCH(req: NextRequest, context: Params) {
  const asignacion = await getAsignacion(context);
  if (!asignacion) return noEncontrada();

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { activa, codigo } = parsed.data;
  // undefined → keep; null/"" → clear the override
  const fecha = (valor: string | null | undefined, actual: Date | null) =>
    valor === undefined ? actual : valor ? new Date(valor) : null;
  const fechaInicio = fecha(parsed.data.fechaInicio, asignacion.fechaInicio);
  const fechaFin = fecha(parsed.data.fechaFin, asignacion.fechaFin);
  if (!rangoValido(fechaInicio, fechaFin)) {
    return NextResponse.json({ error: MENSAJE_RANGO_INVALIDO }, { status: 400 });
  }

  const updated = await prisma.asignacion.update({
    where: { id: asignacion.id },
    data: {
      activa,
      fechaInicio,
      fechaFin,
      ...(codigo && { codigoAcceso: codigo === "regenerar" ? generarCodigo() : null }),
    },
  });
  return NextResponse.json(updated);
}

// Unassign: the ficha, its roster and the recorded results are kept
export async function DELETE(_req: NextRequest, context: Params) {
  const asignacion = await getAsignacion(context);
  if (!asignacion) return noEncontrada();

  await prisma.asignacion.delete({ where: { id: asignacion.id } });
  return NextResponse.json({ ok: true });
}
