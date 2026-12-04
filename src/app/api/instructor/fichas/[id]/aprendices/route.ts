import { NextRequest, NextResponse } from "next/server";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

// ─── Helpers ────────────────────────────────────────────────────────────────

async function getFichaForInstructor(fichaId: string, instructorId: string) {
  return prisma.ficha.findFirst({
    where: { id: fichaId, instructorId },
    select: { id: true },
  });
}

// ─── GET: list aprendices ────────────────────────────────────────────────────

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id } = await params;

  const ficha = await getFichaForInstructor(id, session.user.instructorId);
  if (!ficha) {
    return NextResponse.json({ error: "Ficha no encontrada" }, { status: 404 });
  }

  // Attempts are per evaluation: see the ficha detail page
  const aprendices = await prisma.aprendiz.findMany({
    where: { fichaId: id },
    orderBy: [{ apellidos: "asc" }, { nombres: "asc" }],
  });

  return NextResponse.json({ aprendices });
}

// ─── POST: add single or bulk ────────────────────────────────────────────────

const singleSchema = z.object({
  cedula: z.string().min(4),
  tipoDocumento: z.string().min(2).default("CC"),
  nombres: z.string().min(1),
  apellidos: z.string().min(1),
  email: z.string().email().optional().or(z.literal("")),
  emailInstitucional: z.string().email().optional().or(z.literal("")),
  emailPersonal: z.string().email().optional().or(z.literal("")),
});

const bulkSchema = z.object({
  mode: z.literal("bulk"),
  aprendices: z.array(
    z.object({
      cedula: z.string().min(4),
      tipoDocumento: z.string().min(2).default("CC"),
      nombres: z.string().min(1),
      apellidos: z.string().min(1),
      email: z.string().nullish(),
      emailInstitucional: z.string().nullish(),
      emailPersonal: z.string().nullish(),
    })
  ),
});

export async function POST(req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id } = await params;

  const ficha = await getFichaForInstructor(id, session.user.instructorId);
  if (!ficha) {
    return NextResponse.json({ error: "Ficha no encontrada" }, { status: 404 });
  }

  const body = await req.json();

  // ── Bulk import ──
  if (body.mode === "bulk") {
    const parsed = bulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    }

    let insertados = 0;
    let omitidos = 0;
    const errores: string[] = [];

    for (const ap of parsed.data.aprendices) {
      try {
        const existing = await prisma.aprendiz.findFirst({
          where: { cedula: ap.cedula, fichaId: id },
        });
        if (existing) {
          omitidos++;
          continue;
        }
        await prisma.aprendiz.create({
          data: {
            cedula: ap.cedula,
            tipoDocumento: ap.tipoDocumento || "CC",
            nombres: ap.nombres,
            apellidos: ap.apellidos,
            email: ap.email?.trim() || null,
            emailInstitucional: ap.emailInstitucional?.trim() || null,
            emailPersonal: ap.emailPersonal?.trim() || null,
            fichaId: id,
          },
        });
        insertados++;
      } catch {
        errores.push(`Error con cédula ${ap.cedula}`);
      }
    }

    return NextResponse.json({ insertados, omitidos, errores });
  }

  // ── Single add ──
  const parsed = singleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const { cedula, tipoDocumento, nombres, apellidos, email, emailInstitucional, emailPersonal } =
    parsed.data;

  const existing = await prisma.aprendiz.findFirst({
    where: { cedula, fichaId: id },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Ya existe un aprendiz con esa cédula en esta ficha" },
      { status: 409 }
    );
  }

  const aprendiz = await prisma.aprendiz.create({
    data: {
      cedula,
      tipoDocumento,
      nombres,
      apellidos,
      email: email?.trim() || null,
      emailInstitucional: emailInstitucional?.trim() || null,
      emailPersonal: emailPersonal?.trim() || null,
      fichaId: id,
    },
  });

  return NextResponse.json(aprendiz, { status: 201 });
}

// ─── DELETE: remove all aprendices from ficha ────────────────────────────────

export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id } = await params;

  const ficha = await getFichaForInstructor(id, session.user.instructorId);
  if (!ficha) {
    return NextResponse.json({ error: "Ficha no encontrada" }, { status: 404 });
  }

  const { count } = await prisma.aprendiz.deleteMany({ where: { fichaId: id } });

  return NextResponse.json({ eliminados: count });
}
