import { Contador } from "@/lib/contador";

const VENTANA_MS = 15 * 60_000;
// One person mistyping, one account attacked from many places, one place
// trying many accounts. Every block ends with its window.
const MAXIMO = { cuentaIp: 8, cuenta: 50, ip: 40 };

const intentos = new Contador();

/**
 * Counts a sign-in attempt before the password is checked, so parallel guesses
 * cannot slip through. Null when the attempt is over a limit; existing and
 * unknown accounts are treated alike.
 */
export function reservarIntento(email: string, ip: string) {
  const cuenta = email.trim().toLowerCase().slice(0, 200);
  const limites = [
    [`ci:${cuenta}|${ip}`, MAXIMO.cuentaIp],
    [`c:${cuenta}`, MAXIMO.cuenta],
    [`i:${ip}`, MAXIMO.ip],
  ] as const;
  if (limites.some(([clave, max]) => intentos.total(clave) >= max)) return null;
  limites.forEach(([clave]) => intentos.sumar(clave, VENTANA_MS));

  return {
    exito() {
      intentos.borrar(limites[0][0]);
      intentos.borrar(limites[1][0]);
      intentos.restar(limites[2][0]);
    },
  };
}
