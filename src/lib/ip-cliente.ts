type Cabeceras = Headers | Record<string, unknown> | undefined;

/**
 * The client address as reported by our own front end. A client can send any
 * X-Forwarded-For, and a proxy appends to it, so only the entry written by the
 * trusted hop counts: the last one by default.
 *
 * CLIENT_IP_HEADER   header to read (default x-forwarded-for)
 * TRUSTED_PROXY_HOPS proxies in front of the app that append to it (default 1)
 */
export function ipCliente(cabeceras: Cabeceras): string {
  const nombre = (process.env.CLIENT_IP_HEADER || "x-forwarded-for").toLowerCase();
  const valor =
    cabeceras instanceof Headers ? cabeceras.get(nombre) : cabeceras?.[nombre];
  const saltos = Math.max(1, Math.floor(Number(process.env.TRUSTED_PROXY_HOPS)) || 1);
  const partes = String(valor ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return partes[Math.max(0, partes.length - saltos)]?.slice(0, 64) ?? "desconocida";
}
