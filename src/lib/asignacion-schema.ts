import { z } from "zod";
import { fechaOpcional } from "./fecha-schema";

export const fechasSchema = z.object({
  fechaInicio: fechaOpcional,
  fechaFin: fechaOpcional,
});

export const MENSAJE_RANGO_INVALIDO = "fechaFin debe ser igual o posterior a fechaInicio";

export function rangoValido(inicio: Date | null, fin: Date | null) {
  return !inicio || !fin || fin >= inicio;
}
