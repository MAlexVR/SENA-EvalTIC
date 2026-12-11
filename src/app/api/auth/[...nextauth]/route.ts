import NextAuth from "next-auth";
import { decode } from "next-auth/jwt";
import { authOptions } from "@/lib/auth";
import { demasiadoGrande, leerCuerpo } from "@/lib/cuerpo";
import { COOKIE_EQUIPO, DURACION_EQUIPO_S, huella, marcaEquipo } from "@/lib/limite-login";
import { prisma } from "@/lib/prisma";

const handler = NextAuth(authOptions);

/**
 * The mark for the account that actually signed in, read from the session that
 * was just issued: anything in the request body is chosen by the client.
 */
async function marcaDe(respuesta: Response) {
  const token = respuesta.headers
    .getSetCookie()
    .map((c) => /next-auth\.session-token=([^;]+)/.exec(c)?.[1])
    .find(Boolean);
  if (!token) return null;
  const sesion = await decode({ token, secret: process.env.NEXTAUTH_SECRET ?? "" });
  if (!sesion?.instructorId) return null;
  const cuenta = await prisma.instructor.findUnique({
    where: { id: sesion.instructorId as string },
    select: { email: true, password: true },
  });
  return cuenta && marcaEquipo(cuenta.email, huella(cuenta.password));
}

async function POST(req: Request, contexto: unknown) {
  // Sign-in is public: bound the body before next-auth parses it
  const cuerpo = await leerCuerpo(req.clone(), 16 * 1024);
  if (!cuerpo) return demasiadoGrande();
  const respuesta: Response = await handler(req, contexto);

  // A browser that gets in is not blocked by others guessing that password
  if (new URL(req.url).pathname.endsWith("/callback/credentials")) {
    const marca = await marcaDe(respuesta);
    if (marca) {
      const seguro = process.env.NODE_ENV === "production" ? "; Secure" : "";
      respuesta.headers.append(
        "set-cookie",
        `${COOKIE_EQUIPO}=${marca}; Path=/api/auth; Max-Age=${DURACION_EQUIPO_S}; HttpOnly; SameSite=Lax${seguro}`,
      );
    }
  }
  return respuesta;
}

export { handler as GET, POST };
