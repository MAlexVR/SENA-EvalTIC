import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";
import { demasiadoGrande, leerJson } from "@/lib/cuerpo";

const handler = NextAuth(authOptions);

async function POST(req: Request, contexto: unknown) {
  // Sign-in is public: bound the body before next-auth parses it
  if (!(await leerJson(req.clone(), 16 * 1024))) return demasiadoGrande();
  return handler(req, contexto);
}

export { handler as GET, POST };
