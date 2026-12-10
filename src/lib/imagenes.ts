/** Almacenamiento local de imágenes (UPLOAD_DIR). Solo servidor. */
import { randomUUID } from "crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { CLAVE_CUOTA, CUOTA_POR_DEFECTO_MB, MB } from "@/lib/almacenamiento";
import { prisma } from "@/lib/prisma";

export const NOMBRE_IMAGEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
const LADO_MAXIMO = 1920;
const FORMATOS = ["jpeg", "png", "webp", "gif"];

export const directorioImagenes = () => process.env.UPLOAD_DIR?.trim() || null;

export class ImagenInvalida extends Error {}
export class CuotaSuperada extends Error {}

/**
 * Longest side up to 1920 px, never upscaled, EXIF orientation applied and no
 * metadata. Hotspot zones are percentages, so resizing keeps them in place.
 */
export async function aWebp(entrada: Buffer): Promise<Buffer> {
  const invalida = new ImagenInvalida("El archivo no es una imagen JPEG, PNG, WebP o GIF válida.");
  try {
    // The real content decides the type, not the name or the declared MIME
    const meta = await sharp(entrada).metadata();
    if (!meta.format || !FORMATOS.includes(meta.format)) throw invalida;
    const animada = (meta.pages ?? 1) > 1;
    const base = sharp(entrada, { animated: animada, limitInputPixels: 50_000_000 });
    if (!animada) base.autoOrient();
    base.resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: "inside", withoutEnlargement: true });

    const conPerdida = await base.clone().webp({ quality: 85, smartSubsample: true }).toBuffer();
    if (meta.format !== "png" && meta.format !== "gif") return conPerdida;
    // Diagrams and text: lossless is sharper and often smaller
    const sinPerdida = await base.clone().webp({ lossless: true }).toBuffer();
    return sinPerdida.length <= conPerdida.length ? sinPerdida : conPerdida;
  } catch {
    throw invalida;
  }
}

export async function cuotaImagenesMB(propia: number | null | undefined): Promise<number> {
  if (propia !== null && propia !== undefined) return propia;
  const global = await prisma.appConfig.findUnique({ where: { clave: CLAVE_CUOTA } });
  const valor = Number(global?.valor);
  return global && Number.isFinite(valor) && valor >= 0 ? valor : CUOTA_POR_DEFECTO_MB;
}

export async function bytesUsados(instructorId: string): Promise<number> {
  const { _sum } = await prisma.imagenSubida.aggregate({
    where: { instructorId },
    _sum: { bytes: true },
  });
  return _sum.bytes ?? 0;
}

/** Saves an upload within the instructor's quota and returns its URL. */
export async function guardarImagenLocal(
  instructorId: string,
  entrada: Buffer,
  cuotaPropia: number | null | undefined,
): Promise<string> {
  const dir = directorioImagenes()!;
  const datos = await aWebp(entrada);
  const nombre = `${randomUUID()}.webp`;
  const cuota = await cuotaImagenesMB(cuotaPropia);

  // Record first, then check: two uploads at once cannot both slip under the
  // limit, and there are no transactions on Neon HTTP
  const registro = await prisma.imagenSubida.create({
    data: { instructorId, nombre, bytes: datos.length },
  });
  try {
    if ((await bytesUsados(instructorId)) > cuota * MB) {
      throw new CuotaSuperada(
        `Esta imagen supera tu espacio de ${cuota} MB. Pide al administrador que lo amplíe.`,
      );
    }
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, nombre), datos, { flag: "wx" });
  } catch (error) {
    await prisma.imagenSubida.delete({ where: { id: registro.id } });
    await unlink(path.join(dir, nombre)).catch(() => {});
    throw error;
  }
  return `/api/imagenes/${nombre}`;
}
