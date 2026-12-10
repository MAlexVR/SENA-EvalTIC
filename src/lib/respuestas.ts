import { z } from "zod";

// Option and element ids are text, or numbers in hand written banks
const id = z.union([z.string().max(500), z.number()]);
const lista = z.array(id).max(100);
const texto = z.string().max(5000);

const acotado = <T extends z.ZodType>(valor: T, maximo: number) =>
  z
    .record(z.string().max(5000), valor)
    .refine((r) => Object.keys(r).length <= maximo, "Demasiadas respuestas");

/** What the exam screen sends; anything else is dropped or refused. */
const respuestaSchema = z.object({
  preguntaId: id.optional(),
  respuestaIds: lista.optional(),
  emparejamientos: acotado(z.union([texto, z.number()]), 100).optional(),
  espacios: acotado(texto, 100).optional(),
  ordenamiento: lista.optional(),
  clasificacion: acotado(lista, 100).optional(),
  // JSON turns NaN into null
  valorNumerico: z.number().nullable().optional(),
  hotspotClick: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const respuestasSchema = acotado(respuestaSchema, 500);
