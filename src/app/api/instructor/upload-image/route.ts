import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";
import { safeDecrypt } from "@/lib/crypto";
import { demasiadoGrande, leerCuerpo } from "@/lib/cuerpo";
import { destinoImagenes } from "@/lib/almacenamiento";
import {
  CuotaSuperada,
  ImagenInvalida,
  directorioImagenes,
  guardarImagenLocal,
} from "@/lib/imagenes";
import { registrarError } from "@/lib/registro";
import { randomUUID } from "crypto";

export async function POST(req: NextRequest) {
  try {
    const session = await requireInstructor();
    const id = session.user.instructorId;

    const instructor = await prisma.instructor.findUnique({
      where: { id },
      select: {
        cloudinaryCloudName: true,
        cloudinaryApiKey: true,
        cloudinaryApiSecret: true,
        destinoImagenes: true,
        cuotaImagenesMB: true,
      },
    });

    const destino = destinoImagenes(
      instructor?.destinoImagenes,
      !!(instructor?.cloudinaryCloudName && instructor.cloudinaryApiKey && instructor.cloudinaryApiSecret),
      !!directorioImagenes(),
    );
    if (!instructor || !destino) {
      return NextResponse.json(
        { error: "Cloudinary no configurado" },
        { status: 400 },
      );
    }

    const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
    // The multipart envelope adds a little to the file
    const cuerpo = await leerCuerpo(req, MAX_SIZE_BYTES + 64 * 1024);
    if (!cuerpo) return demasiadoGrande();
    const formData = await new Response(cuerpo, {
      headers: { "content-type": req.headers.get("content-type") ?? "" },
    }).formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No se recibió ningún archivo" }, { status: 400 });
    }

    const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    if (!ALLOWED_MIME.includes(file.type)) {
      return NextResponse.json(
        { error: "Tipo de archivo no permitido. Solo se aceptan JPEG, PNG, WebP y GIF." },
        { status: 400 },
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: "El archivo supera el límite de 5 MB." },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (destino === "local") {
      return NextResponse.json({
        url: await guardarImagenLocal(id, buffer, instructor.cuotaImagenesMB),
      });
    }

    cloudinary.config({
      cloud_name: instructor.cloudinaryCloudName!,
      api_key: instructor.cloudinaryApiKey!,
      api_secret: safeDecrypt(instructor.cloudinaryApiSecret!),
    });

    const result = await new Promise<{ secure_url: string }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          { folder: "evaluaciones", resource_type: "image" },
          (error, uploadResult) => {
            if (error) reject(error);
            else resolve(uploadResult as { secure_url: string });
          },
        )
        .end(buffer);
    });

    return NextResponse.json({ url: result.secure_url });
  } catch (err) {
    if (err instanceof ImagenInvalida) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof CuotaSuperada) {
      return NextResponse.json({ error: err.message }, { status: 413 });
    }
    // Storage and provider messages stay on the server
    const referencia = randomUUID().slice(0, 8);
    registrarError(`Error al subir una imagen [${referencia}]`, err);
    return NextResponse.json(
      { error: `No se pudo subir la imagen. Referencia: ${referencia}` },
      { status: 500 },
    );
  }
}
