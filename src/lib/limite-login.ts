/**
 * Sign-in throttling. A browser that never signed in to the account has firm
 * limits per account and address, per address and per account. One that did
 * carries a signed mark with its own limit, which nobody else can use up.
 * Existing and unknown accounts are treated alike.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { Contador } from "@/lib/contador";

const VENTANA_MS = 15 * 60_000;
// One person mistyping, one account attacked from many places, one place
// trying many accounts
const MAXIMO = { cuentaIp: 8, cuenta: 50, ip: 40 };

export const COOKIE_EQUIPO = "evaltic-equipo";
export const DURACION_EQUIPO_S = 90 * 24 * 60 * 60;

const intentos = new Contador();

const normalizar = (email: string) => email.trim().toLowerCase().slice(0, 200);

/** Changes with the password, without putting its hash anywhere. */
export const huella = (hash: string) =>
  createHash("sha256").update(hash).digest("base64url").slice(0, 22);

const firma = (cuenta: string, clave: string, id: string, emitida: string) =>
  createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "")
    .update(JSON.stringify(["equipo", cuenta, clave, id, emitida]))
    .digest("base64url");

/** The mark left in a browser after it signed in to this account. */
export function marcaEquipo(email: string, clave: string) {
  const id = randomBytes(12).toString("base64url");
  const emitida = String(Date.now());
  return `${id}.${emitida}.${firma(normalizar(email), clave, id, emitida)}`;
}

/** The id of a current mark for this account and password among the cookies. */
export function equipoConocido(email: string, clave: string, cookies: unknown) {
  if (!process.env.NEXTAUTH_SECRET || typeof cookies !== "string") return null;
  const valor = cookies
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE_EQUIPO}=`))
    ?.slice(COOKIE_EQUIPO.length + 1);
  const [id, emitida, dada] = valor?.split(".") ?? [];
  if (!id || !emitida || !dada) return null;
  if (!(Date.now() - Number(emitida) < DURACION_EQUIPO_S * 1000)) return null;
  const buena = Buffer.from(firma(normalizar(email), clave, id, emitida));
  const recibida = Buffer.from(dada);
  return buena.length === recibida.length && timingSafeEqual(buena, recibida) ? id : null;
}

export interface Intento {
  /** The password was right */
  exito(): void;
}

/**
 * Counts a sign-in attempt before the password is checked, so parallel guesses
 * cannot slip through. Null when over a limit.
 */
export function reservarIntento(
  email: string,
  ip: string,
  cookies?: unknown,
  clave = "",
): Intento | null {
  const cuenta = normalizar(email);

  const equipo = clave ? equipoConocido(cuenta, clave, cookies) : null;
  if (equipo && intentos.total(`e:${equipo}`) < MAXIMO.cuentaIp) {
    intentos.sumar(`e:${equipo}`, VENTANA_MS);
    return { exito: () => intentos.borrar(`e:${equipo}`) };
  }

  const deCuentaIp = `ci:${cuenta}|${ip}`;
  const limites = [
    [deCuentaIp, MAXIMO.cuentaIp],
    [`c:${cuenta}`, MAXIMO.cuenta],
    [`i:${ip}`, MAXIMO.ip],
  ] as const;
  if (limites.some(([k, max]) => intentos.total(k) >= max)) return null;
  limites.forEach(([k]) => intentos.sumar(k, VENTANA_MS));
  return {
    exito() {
      intentos.borrar(deCuentaIp);
      intentos.restar(`c:${cuenta}`);
      intentos.restar(`i:${ip}`);
    },
  };
}
