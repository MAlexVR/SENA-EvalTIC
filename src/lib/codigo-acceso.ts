/**
 * The access code the instructor announces in class for one ficha-evaluation
 * assignment. Server only. Never put it in a URL or a log.
 */
import { randomInt } from "crypto";

// No 0/O, 1/I/L: it is read from a board and typed on a phone
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

// Wrong codes are not counted per learner: everybody shares one address, so
// anyone who knew a document could shut its owner out. Guessing is bounded by
// the request limit of the proxy
export const generarCodigo = () =>
  Array.from({ length: 6 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");

export function coincideCodigo(esperado: string | null | undefined, dado: unknown): boolean {
  if (!esperado || typeof dado !== "string") return false;
  return dado.replace(/[\s-]/g, "").toUpperCase() === esperado;
}

/**
 * A report opens only with the assignment's current code, so an old one that
 * leaked is worthless. Turned off: no code. Unassigned: there is no current
 * code, so it stays closed until the evaluation is assigned again.
 */
export function puedeVerInforme(
  asignacion: { codigoAcceso: string | null } | null,
  dado: unknown,
): boolean {
  if (!asignacion) return false;
  return !asignacion.codigoAcceso || coincideCodigo(asignacion.codigoAcceso, dado);
}
