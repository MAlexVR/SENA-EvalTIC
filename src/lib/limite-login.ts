/**
 * Sign-in throttling, counted per account only: our front end does not pass the
 * client address on, so everybody arrives from the same one. A browser that
 * already signed in carries a signed mark with its own limit, which nobody else
 * can use up. Existing and unknown accounts are treated alike.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { Contador } from "@/lib/contador";

const VENTANA_MS = 15 * 60_000;
const MAXIMO = { equipo: 8, cuenta: 50 };

export const COOKIE_EQUIPO = "evaltic-equipo";
export const DURACION_EQUIPO_S = 90 * 24 * 60 * 60;

// Apart, so that trying thousands of invented emails cannot push the count of a
// real account out of the bounded memory
const reales = new Contador();
const inventadas = new Contador();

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
  /** The password was never checked: only this attempt is given back */
  devolver(): void;
  /** The browser already signed in to this account */
  conocido?: boolean;
}

/**
 * Counts a sign-in attempt before the password is checked, so parallel guesses
 * cannot slip through. Null when over a limit.
 */
export function reservarIntento(
  email: string,
  cookies?: unknown,
  clave = "",
): Intento | null {
  const cuenta = normalizar(email);

  const equipo = clave ? equipoConocido(cuenta, clave, cookies) : null;
  if (equipo && reales.total(`e:${equipo}`) < MAXIMO.equipo) {
    reales.sumar(`e:${equipo}`, VENTANA_MS);
    return {
      conocido: true,
      exito: () => reales.borrar(`e:${equipo}`),
      devolver: () => reales.restar(`e:${equipo}`),
    };
  }

  // Both are added up: the same email in other capitals finds no account, and
  // must still share the count, or the difference would give the account away
  const deCuenta = `c:${cuenta}`;
  if (reales.total(deCuenta) + inventadas.total(deCuenta) >= MAXIMO.cuenta) return null;
  // Only an existing account has a fingerprint
  const intentos = clave ? reales : inventadas;
  intentos.sumar(deCuenta, VENTANA_MS);
  const devolver = () => intentos.restar(deCuenta);
  return { exito: devolver, devolver };
}
