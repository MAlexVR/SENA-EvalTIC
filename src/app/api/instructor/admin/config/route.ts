import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { CLAVE_CUOTA } from "@/lib/almacenamiento";
import { cuotaImagenesMB, directorioImagenes } from "@/lib/imagenes";

const DEFAULT_SENDER = "EvalTIC SENA <onboarding@resend.dev>";

export async function GET() {
  await requireAdmin();

  const config = await prisma.appConfig.findUnique({
    where: { clave: "senderEmail" },
  });

  return NextResponse.json({
    senderEmail: config?.valor ?? DEFAULT_SENDER,
    cuotaImagenesMB: await cuotaImagenesMB(null),
    almacenamientoLocal: !!directorioImagenes(),
  });
}

const schema = z
  .object({
    senderEmail: z.string().trim().min(1, "Escribe el remitente.").max(200).optional(),
    cuotaImagenesMB: z.number().int().min(0).max(100_000).optional(),
  })
  .refine((d) => d.senderEmail !== undefined || d.cuotaImagenesMB !== undefined, {
    message: "No hay nada que guardar.",
  });

export async function PUT(req: NextRequest) {
  await requireAdmin();

  const body = schema.safeParse(await req.json().catch(() => ({})));
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0].message }, { status: 400 });
  }

  const cambios: [string, string | number | undefined][] = [
    ["senderEmail", body.data.senderEmail],
    [CLAVE_CUOTA, body.data.cuotaImagenesMB],
  ];
  for (const [clave, valor] of cambios) {
    if (valor === undefined) continue;
    await prisma.appConfig.upsert({
      where: { clave },
      update: { valor: String(valor) },
      create: { clave, valor: String(valor) },
    });
  }

  return NextResponse.json({ success: true });
}
