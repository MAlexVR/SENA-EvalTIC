import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { aplicarRevision } from "@/lib/revision";

const schema = z.object({
  accion: z.enum(["anular", "descartar", "reabrir"]),
  // The decision shown on the screen where this one was taken
  revisadaEn: z.string().max(40).nullable().optional(),
});

/** Revisión antiplagio de un intento marcado. Solo evaluaciones propias. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireInstructor();
  const { id } = await params;
  const body = schema.safeParse(await req.json().catch(() => ({})));
  if (!body.success) {
    return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  }

  const resultado = await prisma.resultado.findFirst({
    where: { id, esPrueba: false, evaluacion: { instructorId: session.user.instructorId } },
  });
  if (!resultado) {
    return NextResponse.json({ error: "Resultado no encontrado" }, { status: 404 });
  }

  const visto = body.data.revisadaEn;
  if (visto !== undefined && visto !== (resultado.revisadaEn?.toISOString() ?? null)) {
    return NextResponse.json(
      { error: "El resultado cambió mientras lo revisabas. Actualiza la página." },
      { status: 409 },
    );
  }

  const cambios = aplicarRevision(resultado, body.data.accion);
  if (!cambios) {
    return NextResponse.json(
      { error: "Esa acción no aplica a este resultado. Actualiza la página." },
      { status: 409 },
    );
  }

  const data: Record<string, unknown> = { ...cambios };
  // A JSON column is cleared with DbNull, not null
  for (const campo of ["antesDeAnular", "resultadosRA"]) {
    if (campo in data && data[campo] === null) data[campo] = Prisma.DbNull;
  }
  // The condition makes two simultaneous decisions fail instead of mixing grades
  const { count } = await prisma.resultado.updateMany({
    where: { id, revision: resultado.revision, revisadaEn: resultado.revisadaEn },
    data,
  });
  if (count === 0) {
    return NextResponse.json(
      { error: "El resultado cambió mientras lo revisabas. Actualiza la página." },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
