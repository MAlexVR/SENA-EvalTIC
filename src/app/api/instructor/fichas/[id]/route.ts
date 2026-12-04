import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";

interface Params {
  params: Promise<{ id: string }>;
}

const editarFichaSchema = z.object({
  numero: z.string().min(1).max(20).optional(),
  programa: z.string().min(3).max(300).optional(),
  descripcion: z.string().max(500).optional().nullable(),
});

async function getFichaOrFail(id: string, instructorId: string) {
  return prisma.ficha.findFirst({
    where: { id, instructorId },
  });
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const session = await requireInstructor();
    const { id } = await params;

    const existing = await getFichaOrFail(id, session.user.instructorId);
    if (!existing) {
      return NextResponse.json({ error: "No encontrada" }, { status: 404 });
    }

    const rawBody = await req.json();
    const parsed = editarFichaSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
        { status: 400 },
      );
    }

    const { numero, programa, descripcion } = parsed.data;

    const updated = await prisma.ficha.update({
      where: { id },
      data: {
        ...(numero && { numero }),
        ...(programa && { programa }),
        descripcion: descripcion ?? null,
      },
    });

    return NextResponse.json(updated);
  } catch (err: unknown) {
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
      return NextResponse.json({ error: "Ya existe una ficha con ese número" }, { status: 409 });
    }
    return NextResponse.json({ error: "Error al actualizar la ficha" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const session = await requireInstructor();
    const { id } = await params;

    const existing = await getFichaOrFail(id, session.user.instructorId);
    if (!existing) {
      return NextResponse.json({ error: "No encontrada" }, { status: 404 });
    }

    await prisma.ficha.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error al eliminar la ficha" }, { status: 500 });
  }
}
