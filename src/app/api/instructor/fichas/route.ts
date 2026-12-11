import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fechaOpcional } from "@/lib/fecha-schema";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";
import { generarCodigo } from "@/lib/codigo-acceso";

const crearFichaSchema = z
  .object({
    numero: z.string().min(1, "Número de ficha requerido").max(20),
    programa: z.string().min(3, "Nombre de programa muy corto").max(300),
    descripcion: z.string().max(500).optional(),
    // Optional: assign the new ficha to an evaluation right away
    evaluacionId: z.string().max(100).optional().nullable(),
    fechaInicio: fechaOpcional,
    fechaFin: fechaOpcional,
  })
  .refine(
    (d) => {
      if (d.fechaInicio && d.fechaFin) return new Date(d.fechaFin) >= new Date(d.fechaInicio);
      return true;
    },
    { message: "fechaFin debe ser igual o posterior a fechaInicio", path: ["fechaFin"] },
  );

export async function GET(req: NextRequest) {
  try {
    const session = await requireInstructor();
    const { searchParams } = new URL(req.url);
    const evaluacionId = searchParams.get("evaluacionId");

    const fichas = await prisma.ficha.findMany({
      where: {
        instructorId: session.user.instructorId,
        ...(evaluacionId ? { asignaciones: { some: { evaluacionId } } } : {}),
      },
      include: {
        asignaciones: { include: { evaluacion: { select: { id: true, nombre: true } } } },
        _count: { select: { resultados: true } },
      },
      orderBy: { creadoEn: "desc" },
    });

    return NextResponse.json(fichas);
  } catch {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireInstructor();
    const rawBody = await req.json();

    const parsed = crearFichaSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
        { status: 400 },
      );
    }

    const { numero, programa, descripcion, evaluacionId, fechaInicio, fechaFin } = parsed.data;

    // Verificar que la evaluación pertenece al instructor
    if (evaluacionId) {
      const evaluacion = await prisma.evaluacion.findFirst({
        where: { id: evaluacionId, instructorId: session.user.instructorId },
      });
      if (!evaluacion) {
        return NextResponse.json({ error: "Evaluación no encontrada" }, { status: 404 });
      }
    }

    const ficha = await prisma.ficha.create({
      data: {
        numero,
        programa,
        descripcion: descripcion ?? null,
        instructorId: session.user.instructorId,
      },
    });

    // Two separate writes: the Neon HTTP adapter has no transactions
    if (evaluacionId) {
      await prisma.asignacion.create({
        data: {
          fichaId: ficha.id,
          evaluacionId,
          codigoAcceso: generarCodigo(),
          // fechaInicio/fechaFin: string ISO → Date, vacío/null → null (sin override)
          fechaInicio: fechaInicio ? new Date(fechaInicio) : null,
          fechaFin: fechaFin ? new Date(fechaFin) : null,
        },
      });
    }

    return NextResponse.json(ficha, { status: 201 });
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Ya existe una ficha con ese número. Asígnala a la evaluación desde la tabla." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Error al crear la ficha" }, { status: 500 });
  }
}
