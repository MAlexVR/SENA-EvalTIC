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

// Failures are counted per learner and, far more loosely, per address: a whole
// classroom shares one
const fallos = new Contador();
const VENTANA_MS = 10 * 60_000;
const claves = (ip: string, cedula: string) => [`d:${ip}|${cedula}`, `i:${ip}`];

export const MENSAJE_DEMASIADOS_FALLOS =
  "Demasiados intentos con datos que no coinciden. Espera 10 minutos o avisa a tu instructor.";

export function accesoBloqueado(ip: string, cedula: string): boolean {
  const [documento, direccion] = claves(ip, cedula);
  return fallos.total(documento) >= 10 || fallos.total(direccion) >= 300;
}

export function anotarFallo(ip: string, cedula: string) {
  claves(ip, cedula).forEach((c) => fallos.sumar(c, VENTANA_MS));
}
