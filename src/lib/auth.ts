import { type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { ipCliente } from "@/lib/ip-cliente";
import { reservarIntento } from "@/lib/limite-login";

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

        const intento = reservarIntento(credentials.email, ipCliente(req?.headers));
        // next-auth hands this message to the sign-in form
        if (!intento) throw new Error("DemasiadosIntentos");

        const instructor = await prisma.instructor.findUnique({
          where: { email: credentials.email },
        });
        const valid = await bcrypt.compare(
          credentials.password,
          instructor?.password ?? (await (senuelo ??= bcrypt.hash("sin-cuenta", 12)))
        );
        if (!instructor || !valid) return null;
        intento.exito();

        return {
          id: instructor.id,
          email: instructor.email,
          name: instructor.nombre,
          isAdmin: instructor.isAdmin,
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
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.instructorId = token.instructorId as string;
        session.user.isAdmin = token.isAdmin as boolean;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
