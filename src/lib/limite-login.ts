/**
 * Sign-in throttling that never turns the right password away for good.
 *
 * Within the limits a password is checked at once. Past them it is still
 * checked, but slowly and one at a time per address (and a few at a time per
 * account), so guessing stays at a trickle. A browser that signed in to that
 * account before carries a signed mark and has its own limit, which nobody
 * else can use up. Existing and unknown accounts are treated alike.
 */
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { Contador } from "@/lib/contador";

const VENTANA_MS = 15 * 60_000;
// One person mistyping, one account attacked from many places, one place
// trying many accounts
const MAXIMO = { cuentaIp: 8, cuenta: 50, ip: 40 };
const PAUSA_MS = 3000;
const LENTOS_POR_CUENTA = 5;

export const COOKIE_EQUIPO = "evaltic-equipo";
export const DURACION_EQUIPO_S = 90 * 24 * 60 * 60;

const intentos = new Contador();
// Slow checks in progress: by address, and how many per account
const lentas = new Set<string>();
const porCuenta = new Map<string, number>();

const normalizar = (email: string) => email.trim().toLowerCase().slice(0, 200);

const firma = (cuenta: string, id: string) =>
  createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "")
    .update(`equipo|${cuenta}|${id}`)
    .digest("base64url");

/** The mark left in a browser after it signed in to this account. */
export function marcaEquipo(email: string) {
  const id = randomBytes(12).toString("base64url");
  return `${id}.${firma(normalizar(email), id)}`;
}

/** The id of a genuine mark for this account among the request cookies. */
function equipoConocido(cuenta: string, cookies: unknown) {
  if (!process.env.NEXTAUTH_SECRET || typeof cookies !== "string") return null;
  const valor = cookies
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE_EQUIPO}=`))
    ?.slice(COOKIE_EQUIPO.length + 1);
  const [id, dada] = valor?.split(".") ?? [];
  if (!id || !dada) return null;
  const buena = Buffer.from(firma(cuenta, id));
  const recibida = Buffer.from(dada);
  return buena.length === recibida.length && timingSafeEqual(buena, recibida) ? id : null;
}

export interface Intento {
  /** The password was right */
  exito(): void;
  /** The check is over, right or wrong */
  fin(): void;
}

/**
 * Counts a sign-in attempt before the password is checked, so parallel guesses
 * cannot slip through, and waits when over a limit. Null when a slow check is
 * already running there: try again shortly.
 */
export async function reservarIntento(
  email: string,
  ip: string,
  cookies?: unknown,
): Promise<Intento | null> {
  const cuenta = normalizar(email);
  const deCuentaIp = `ci:${cuenta}|${ip}`;

  const equipo = equipoConocido(cuenta, cookies);
  if (equipo && intentos.total(`e:${equipo}`) < MAXIMO.cuentaIp) {
    intentos.sumar(`e:${equipo}`, VENTANA_MS);
    return {
      exito() {
        intentos.borrar(`e:${equipo}`);
      },
      fin() {},
    };
  }

  const limites = [
    [deCuentaIp, MAXIMO.cuentaIp],
    [`c:${cuenta}`, MAXIMO.cuenta],
    [`i:${ip}`, MAXIMO.ip],
  ] as const;
  const lento = limites.some(([clave, max]) => intentos.total(clave) >= max);
  const enCurso = porCuenta.get(cuenta) ?? 0;
  if (lento && (lentas.has(ip) || enCurso >= LENTOS_POR_CUENTA)) return null;
  limites.forEach(([clave]) => intentos.sumar(clave, VENTANA_MS));

  const intento: Intento = {
    exito() {
      intentos.borrar(deCuentaIp);
      intentos.restar(`c:${cuenta}`);
      intentos.restar(`i:${ip}`);
    },
    fin() {},
  };
  if (!lento) return intento;

  lentas.add(ip);
  porCuenta.set(cuenta, enCurso + 1);
  intento.fin = () => {
    lentas.delete(ip);
    const quedan = (porCuenta.get(cuenta) ?? 1) - 1;
    if (quedan > 0) porCuenta.set(cuenta, quedan);
    else porCuenta.delete(cuenta);
  };
  await new Promise((listo) => setTimeout(listo, PAUSA_MS));
  return intento;
}
