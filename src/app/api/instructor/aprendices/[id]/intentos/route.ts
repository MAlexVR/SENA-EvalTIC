import { NextRequest, NextResponse } from "next/server";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { setIntentosExtra } from "@/lib/asignaciones-db";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

const schema = z.object({
  intentosExtra: z.number().int().min(0).max(20),
  evaluacionId: z.string().min(1).max(100),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id } = await params;

  const aprendiz = await prisma.aprendiz.findFirst({
    where: { id, ficha: { instructorId: session.user.instructorId } },
    select: { id: true, cedula: true, nombres: true, apellidos: true },
  });

  if (!aprendiz) {
    return NextResponse.json({ error: "Aprendiz no encontrado" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Valor inválido" },
      { status: 400 }
    );
  }

  const { intentosExtra, evaluacionId } = parsed.data;
  const evaluacion = await prisma.evaluacion.findFirst({
    where: { id: evaluacionId, instructorId: session.user.instructorId },
    select: { id: true },
  });
  if (!evaluacion) {
    return NextResponse.json({ error: "Evaluación no encontrada" }, { status: 404 });
  }

  await setIntentosExtra(id, evaluacionId, intentosExtra);

  return NextResponse.json({ ...aprendiz, intentosExtra });
}
