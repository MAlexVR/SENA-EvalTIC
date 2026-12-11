import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";
import { demasiadoGrande, leerCuerpo } from "@/lib/cuerpo";
import { COOKIE_EQUIPO, DURACION_EQUIPO_S, marcaEquipo } from "@/lib/limite-login";

const handler = NextAuth(authOptions);

/** The address that was signed in to, from the body next-auth also parses. */
function emailDe(cuerpo: Uint8Array): string | null {
  const texto = new TextDecoder().decode(cuerpo);
  try {
    return texto.startsWith("{")
      ? JSON.parse(texto).email ?? null
      : new URLSearchParams(texto).get("email");
  } catch {
    return null;
  }
}

async function POST(req: Request, contexto: unknown) {
  // Sign-in is public: bound the body before next-auth parses it
  const cuerpo = await leerCuerpo(req.clone(), 16 * 1024);
  if (!cuerpo) return demasiadoGrande();
  const respuesta: Response = await handler(req, contexto);

  // A browser that gets in is not slowed by others guessing that password
  const entro =
    new URL(req.url).pathname.endsWith("/callback/credentials") &&
    respuesta.headers.getSetCookie().some((c) => /next-auth\.session-token(\.0)?=[^;]/.test(c));
  const email = entro ? emailDe(cuerpo) : null;
  if (email) {
    const seguro = process.env.NODE_ENV === "production" ? "; Secure" : "";
    respuesta.headers.append(
      "set-cookie",
      `${COOKIE_EQUIPO}=${marcaEquipo(email)}; Path=/api/auth; Max-Age=${DURACION_EQUIPO_S}; HttpOnly; SameSite=Lax${seguro}`,
    );
  }
  return respuesta;
}

export { handler as GET, POST };
