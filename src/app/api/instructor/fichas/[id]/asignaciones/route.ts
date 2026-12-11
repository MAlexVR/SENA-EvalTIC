import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";
import { generarCodigo } from "@/lib/codigo-acceso";
import { fechasSchema, rangoValido, MENSAJE_RANGO_INVALIDO } from "@/lib/asignacion-schema";

type Params = { params: Promise<{ id: string }> };

const schema = fechasSchema.extend({
  evaluacionId: z.string().min(1, "Selecciona una evaluación").max(100),
});

// Assigns an existing ficha (and its roster) to an evaluation
export async function POST(req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id: fichaId } = await params;
  const { instructorId } = session.user;

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 },
    );
  }
  const { evaluacionId } = parsed.data;
  const fechaInicio = parsed.data.fechaInicio ? new Date(parsed.data.fechaInicio) : null;
  const fechaFin = parsed.data.fechaFin ? new Date(parsed.data.fechaFin) : null;
  if (!rangoValido(fechaInicio, fechaFin)) {
    return NextResponse.json({ error: MENSAJE_RANGO_INVALIDO }, { status: 400 });
  }

  const [ficha, evaluacion] = await Promise.all([
    prisma.ficha.findFirst({ where: { id: fichaId, instructorId }, select: { id: true } }),
    prisma.evaluacion.findFirst({
      where: { id: evaluacionId, instructorId },
      select: { id: true },
    }),
  ]);
  if (!ficha || !evaluacion) {
    return NextResponse.json({ error: "Ficha o evaluación no encontrada" }, { status: 404 });
  }

  const existente = await prisma.asignacion.findUnique({
    where: { fichaId_evaluacionId: { fichaId, evaluacionId } },
  });
  if (existente) {
    return NextResponse.json(
      { error: "La ficha ya está asignada a esta evaluación" },
      { status: 409 },
    );
  }

  const asignacion = await prisma.asignacion.create({
    data: { fichaId, evaluacionId, fechaInicio, fechaFin, codigoAcceso: generarCodigo() },
  });
  return NextResponse.json(asignacion, { status: 201 });
}
