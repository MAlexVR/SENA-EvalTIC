import { crearTurnos } from "@/lib/turnos";
import { type NextAuthOptions, type Session } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { huella, reservarIntento } from "@/lib/limite-login";

// Checking a password is expensive on purpose: only a few at once, and the
// browsers that already signed in have their own lane
const turnosConocidos = crearTurnos(1, 8);
const turnosDesconocidos = crearTurnos(1, 3);

// Unknown accounts cost the same as a wrong password
let senuelo: Promise<string> | undefined;

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credenciales",
      credentials: {
        email: { label: "Correo electrónico", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) return null;

        const instructor = await prisma.instructor.findUnique({
          where: { email: credentials.email },
        });
        const intento = reservarIntento(
          credentials.email,
          req?.headers?.cookie,
          instructor ? huella(instructor.password) : "",
        );
        // next-auth hands this message to the sign-in form
        if (!intento) throw new Error("DemasiadosIntentos");

        const comprobacion = (intento.conocido ? turnosConocidos : turnosDesconocidos)(async () =>
          bcrypt.compare(
            credentials.password,
            instructor?.password ?? (await (senuelo ??= bcrypt.hash("sin-cuenta", 12)))
          )
        );
        if (!comprobacion) {
          intento.devolver(); // not checked: it must not count as a failure
          throw new Error("IngresoOcupado");
        }
        const valid = await comprobacion;
        if (!instructor || !valid) return null;
        intento.exito();

        return {
          id: instructor.id,
          email: instructor.email,
          name: instructor.nombre,
          isAdmin: instructor.isAdmin,
          huella: huella(instructor.password),
        };
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8 horas — jornada laboral típica
  },
  cookies: {
    sessionToken: {
      name:
        process.env.NODE_ENV === "production"
          ? "__Secure-next-auth.session-token"
          : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  pages: {
    signIn: "/instructor/login",
    error: "/instructor/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.instructorId = user.id;
        token.isAdmin = (user as { isAdmin?: boolean }).isAdmin ?? false;
        token.huella = (user as { huella?: string }).huella;
      } else if (token.instructorId) {
        // The cookie is only a claim: the account decides on every request
        const cuenta = await prisma.instructor.findUnique({
          where: { id: token.instructorId },
          select: { password: true, isAdmin: true },
        });
        const vigente = !!cuenta && token.huella === huella(cuenta.password);
        if (!vigente) token.instructorId = "";
        token.isAdmin = vigente && cuenta.isAdmin;
      }
      return token;
    },
    async session({ session, token }) {
      // next-auth reads an empty session as signed out
      if (!token.instructorId) return {} as Session;
      if (session.user) {
        session.user.instructorId = token.instructorId as string;
        session.user.isAdmin = token.isAdmin as boolean;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
