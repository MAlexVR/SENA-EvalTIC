/**
 * The mark left in a browser that proved the session code. The proxy gives it a
 * bucket of its own, so a flood from the shared classroom address does not stop
 * it. Server only.
 */
import { createHmac, timingSafeEqual } from "crypto";

export const COOKIE_AULA = "evaltic-aula";
/** One class day: longer than the longest attempt, short for a shared computer */
const DURACION_S = 8 * 60 * 60;

const hmac = (...datos: string[]) =>
  createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "")
    .update(JSON.stringify(["aula", ...datos]))
    .digest("base64url");

/**
 * Leaves the mark on a reply. The id depends only on who proved the code, so
 * proving it again adds no capacity: there are as many buckets as learners.
 */
export function marcarAula<T extends Response>(respuesta: T, ficha: string, cedula: string): T {
  if (!process.env.NEXTAUTH_SECRET) return respuesta;
  const id = hmac("id", ficha, cedula).slice(0, 22);
  const vence = String(Date.now() + DURACION_S * 1000);
  const seguro = process.env.NODE_ENV === "production" ? "; Secure" : "";
  respuesta.headers.append(
    "set-cookie",
    `${COOKIE_AULA}=${id}.${vence}.${hmac(id, vence)}; Path=/api/evaluacion; Max-Age=${DURACION_S}; HttpOnly; SameSite=Lax${seguro}`,
  );
  return respuesta;
}

/** The id of a current mark, or null. Needs no database, so the proxy can ask. */
export function idDeMarca(valor: string | undefined): string | null {
  const [id, vence, firma] = valor?.split(".") ?? [];
  if (!process.env.NEXTAUTH_SECRET || !id || !firma || !(Number(vence) > Date.now())) return null;
  const buena = Buffer.from(hmac(id, vence));
  const dada = Buffer.from(firma);
  return buena.length === dada.length && timingSafeEqual(buena, dada) ? id : null;
}
