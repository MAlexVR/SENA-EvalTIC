import { z } from "zod";

export const resultadosAprendizajeSchema = z
  .array(
    z.object({
      codigo: z.string().trim().min(1, "Código RA requerido").max(20),
      nombre: z.string().trim().min(3, "Resultado de aprendizaje muy corto").max(500),
    }),
  )
  .max(10, "Máximo 10 resultados de aprendizaje adicionales");
