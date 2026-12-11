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
 * A report opens with the assignment's current code or the one in force when it
 * was sent, so regenerating it does not lock a learner out. Turned off: no code.
 */
export function puedeVerInforme(
  asignacion: { codigoAcceso: string | null } | null,
  usado: string | null | undefined,
  dado: unknown,
): boolean {
  if (asignacion ? !asignacion.codigoAcceso : !usado) return true;
  return coincideCodigo(asignacion?.codigoAcceso, dado) || coincideCodigo(usado, dado);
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
