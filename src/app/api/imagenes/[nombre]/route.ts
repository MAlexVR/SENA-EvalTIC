import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { NOMBRE_IMAGEN, directorioImagenes } from "@/lib/imagenes";

/**
 * Public like the Cloudinary URLs it replaces: learners are not signed in. The
 * name is random and must match the generated shape, so no client path reaches
 * the disk.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ nombre: string }> },
) {
  const { nombre } = await params;
  const dir = directorioImagenes();
  const noEsta = new NextResponse(null, { status: 404 });
  if (!dir || !NOMBRE_IMAGEN.test(nombre)) return noEsta;
  try {
    const datos = await readFile(path.join(/* turbopackIgnore: true */ dir, nombre));
    return new NextResponse(new Uint8Array(datos), {
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return noEsta;
  }
}
