import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";
import { encryptValue, puedeCifrar, safeDecrypt } from "@/lib/crypto";
import { destinoImagenes } from "@/lib/almacenamiento";
import { bytesUsados, cuotaImagenesMB, directorioImagenes } from "@/lib/imagenes";

const perfilPutSchema = z.object({
  emailNotificaciones: z.boolean().optional(),
  resendApiKey: z.string().max(200).optional(),
  cloudinaryCloudName: z.string().max(200).optional(),
  cloudinaryApiKey: z.string().max(200).optional(),
  cloudinaryApiSecret: z.string().max(200).optional(),
  destinoImagenes: z.enum(["cloudinary", "local"]).optional(),
});

export async function GET() {
  try {
    const session = await requireInstructor();
    const id = session.user.instructorId;

    const instructor = await prisma.instructor.findUnique({
      where: { id },
      select: {
        nombre: true,
        email: true,
        resendApiKey: true,
        emailNotificaciones: true,
        cloudinaryCloudName: true,
        cloudinaryApiKey: true,
        cloudinaryApiSecret: true,
        destinoImagenes: true,
        cuotaImagenesMB: true,
      },
    });

    if (!instructor) {
      return NextResponse.json({ error: "Instructor no encontrado" }, { status: 404 });
    }

    // Descifrar para obtener el valor real, luego enmascarar los primeros chars
    let maskedKey: string | null = null;
    if (instructor.resendApiKey) {
      const plainKey = safeDecrypt(instructor.resendApiKey);
      maskedKey = `re_${"*".repeat(16)}${plainKey.slice(-4)}`;
    }

    return NextResponse.json({
      nombre: instructor.nombre,
      email: instructor.email,
      emailNotificaciones: instructor.emailNotificaciones,
      resendApiKey: maskedKey,
      tieneApiKey: !!instructor.resendApiKey,
      cloudinaryCloudName: instructor.cloudinaryCloudName ?? null,
      cloudinaryApiKey: instructor.cloudinaryApiKey
        ? `${"*".repeat(Math.max(0, instructor.cloudinaryApiKey.length - 4))}${instructor.cloudinaryApiKey.slice(-4)}`
        : null,
      tieneCloudinary: !!instructor.cloudinaryApiSecret,
      almacenamiento: {
        destino: destinoImagenes(
          instructor.destinoImagenes,
          !!(instructor.cloudinaryCloudName && instructor.cloudinaryApiKey && instructor.cloudinaryApiSecret),
          !!directorioImagenes(),
        ),
        local: !!directorioImagenes(),
        usadoBytes: await bytesUsados(id),
        cuotaMB: await cuotaImagenesMB(instructor.cuotaImagenesMB),
      },
    });
  } catch {
    return NextResponse.json({ error: "Error al obtener el perfil" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireInstructor();
    const id = session.user.instructorId;

    const rawBody = await req.json();
    const parsed = perfilPutSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
        { status: 400 },
      );
    }

    const { emailNotificaciones, resendApiKey, cloudinaryCloudName, cloudinaryApiKey, cloudinaryApiSecret, destinoImagenes: destino } = parsed.data;
    const data: Record<string, unknown> = {};

    const secretoNuevo = [resendApiKey, cloudinaryApiSecret].some(
      (v) => v?.trim() && !v.includes("*"),
    );
    if (secretoNuevo && !puedeCifrar()) {
      return NextResponse.json(
        {
          error:
            "No se guardó: el servidor no tiene una ENCRYPTION_KEY válida para cifrar el secreto. Pide al administrador que la configure.",
        },
        { status: 503 },
      );
    }

    if (typeof emailNotificaciones === "boolean") {
      data.emailNotificaciones = emailNotificaciones;
    }

    if (typeof resendApiKey === "string") {
      if (resendApiKey.trim() === "") {
        data.resendApiKey = null;
      } else if (!resendApiKey.includes("*")) {
        // No es la versión enmascarada
        data.resendApiKey = encryptValue(resendApiKey.trim());
      }
      // Si contiene asteriscos es la versión enmascarada — no sobreescribir
    }

    if (typeof cloudinaryCloudName === "string") {
      data.cloudinaryCloudName = cloudinaryCloudName.trim() || null;
    }

    if (typeof cloudinaryApiKey === "string") {
      data.cloudinaryApiKey = cloudinaryApiKey.trim() || null;
    }

    if (typeof cloudinaryApiSecret === "string") {
      if (cloudinaryApiSecret.trim() === "") {
        data.cloudinaryApiSecret = null;
      } else if (!cloudinaryApiSecret.includes("*")) {
        // No es versión enmascarada
        data.cloudinaryApiSecret = encryptValue(cloudinaryApiSecret.trim());
      }
      // Si contiene asteriscos es la versión enmascarada — no sobreescribir
    }

    if (destino) {
      data.destinoImagenes = destino;
    }

    const updated = await prisma.instructor.update({
      where: { id },
      data,
      select: {
        emailNotificaciones: true,
        resendApiKey: true,
        cloudinaryCloudName: true,
        cloudinaryApiKey: true,
        cloudinaryApiSecret: true,
      },
    });

    let maskedKey: string | null = null;
    if (updated.resendApiKey) {
      const plainKey = safeDecrypt(updated.resendApiKey);
      maskedKey = `re_${"*".repeat(16)}${plainKey.slice(-4)}`;
    }

    return NextResponse.json({
      emailNotificaciones: updated.emailNotificaciones,
      resendApiKey: maskedKey,
      tieneApiKey: !!updated.resendApiKey,
      cloudinaryCloudName: updated.cloudinaryCloudName ?? null,
      cloudinaryApiKey: updated.cloudinaryApiKey
        ? `${"*".repeat(Math.max(0, updated.cloudinaryApiKey.length - 4))}${updated.cloudinaryApiKey.slice(-4)}`
        : null,
      tieneCloudinary: !!updated.cloudinaryApiSecret,
    });
  } catch {
    return NextResponse.json({ error: "Error al actualizar el perfil" }, { status: 500 });
  }
}
