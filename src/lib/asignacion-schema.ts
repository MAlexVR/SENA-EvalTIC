import { z } from "zod";

export const fechasSchema = z.object({
  fechaInicio: z.string().optional().nullable(),
  fechaFin: z.string().optional().nullable(),
});

export const MENSAJE_RANGO_INVALIDO = "fechaFin debe ser igual o posterior a fechaInicio";

export function rangoValido(inicio: Date | null, fin: Date | null) {
  return !inicio || !fin || fin >= inicio;
}
