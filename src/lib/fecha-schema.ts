import { z } from "zod";

// Optional date string coming from a form; empty or null means "no override".
export const fechaOpcional = z
  .string()
  .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Fecha inválida")
  .optional()
  .nullable();
