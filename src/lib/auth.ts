import { type NextAuthOptions, type Session } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { ipCliente } from "@/lib/ip-cliente";
import { reservarIntento } from "@/lib/limite-login";
import { createHash } from "crypto";

// Unknown accounts cost the same as a wrong password
let senuelo: Promise<string> | undefined;

/** Changes with the password, without putting its hash in the cookie. */
const huella = (hash: string) =>
  createHash("sha256").update(hash).digest("base64url").slice(0, 22);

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

        const intento = await reservarIntento(
          credentials.email,
          ipCliente(req?.headers),
          req?.headers?.cookie,
        );
        // next-auth hands this message to the sign-in form
        if (!intento) throw new Error("DemasiadosIntentos");

        let instructor;
        try {
          instructor = await prisma.instructor.findUnique({
            where: { email: credentials.email },
          });
          const valid = await bcrypt.compare(
            credentials.password,
            instructor?.password ?? (await (senuelo ??= bcrypt.hash("sin-cuenta", 12)))
          );
          if (!instructor || !valid) return null;
          intento.exito();
        } finally {
          intento.fin();
        }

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
