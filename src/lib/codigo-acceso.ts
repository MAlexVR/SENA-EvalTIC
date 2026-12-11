/**
 * The access code the instructor announces in class for one ficha-evaluation
 * assignment. Server only. Never put it in a URL or a log.
 */
import { randomInt } from "crypto";
import { Contador } from "@/lib/contador";

// No 0/O, 1/I/L: it is read from a board and typed on a phone
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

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

// Only per learner and address: a whole classroom shares one address, so a
// limit on the address would shut out classmates who have the right code.
// Across learners, guessing is bounded by the request limit of the proxy
const fallos = new Contador();
const VENTANA_MS = 10 * 60_000;
const MAXIMO_FALLOS = 10;

export const MENSAJE_DEMASIADOS_FALLOS =
  "Demasiados intentos con datos que no coinciden. Espera 10 minutos o avisa a tu instructor.";

/**
 * Counts the attempt as a failure before anything is checked, so requests sent
 * together cannot slip past the limit; `acierto` gives it back. Null when over.
 */
export function reservarAcceso(ip: string, cedula: string) {
  const clave = `${ip}|${cedula}`;
  if (fallos.total(clave) >= MAXIMO_FALLOS) return null;
  fallos.sumar(clave, VENTANA_MS);
  return { acierto: () => fallos.restar(clave) };
}
