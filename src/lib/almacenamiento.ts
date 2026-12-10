/** Destino y cuota de las imágenes de preguntas (reglas puras). */

export type Destino = "cloudinary" | "local";

export const CUOTA_POR_DEFECTO_MB = 50;
export const CLAVE_CUOTA = "cuotaImagenesMB";
export const MB = 1024 * 1024;

/**
 * An instructor with Cloudinary keeps using it unless they choose local
 * storage; local is used when it is configured and Cloudinary is not.
 */
export function destinoImagenes(
  preferencia: string | null | undefined,
  tieneCloudinary: boolean,
  hayLocal: boolean,
): Destino | null {
  if (preferencia === "local" && hayLocal) return "local";
  if (tieneCloudinary) return "cloudinary";
  return hayLocal ? "local" : null;
}
