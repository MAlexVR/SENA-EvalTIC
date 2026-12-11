import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { backendSinDefinir } from "@/lib/config";
import { Contador } from "@/lib/contador";
import { ipCliente } from "@/lib/ip-cliente";
import { COOKIE_AULA, idDeMarca } from "@/lib/marca-salon";

// ── Rate limit (en memoria, una sola réplica) ─────────────────────────────
// Our front end does not pass the client address on, so this is one budget for
// everybody: X-Forwarded-For is whatever the client wrote, and rotating it would
// open new budgets. Declaring a proxy (see ipCliente) counts per address. Three classrooms of 40 acting within the same minute
// need about 1800 requests. It is also what bounds guessing the session code.
// Submissions are counted apart so nothing else can block them.
const MAXIMO_POR_MINUTO = 3000;
const peticiones = new Contador();
// A browser that proved the session code spends its own bucket first, so one
// machine flooding the shared address does not stop it. Kept apart from the
// addresses, which cannot evict these
const conMarca = new Contador();
const MAXIMO_POR_MARCA = 60;

function excedeLimite(request: NextRequest): boolean {
  const maximo = Number(process.env.RATE_LIMIT_PER_MINUTE) || MAXIMO_POR_MINUTO;
  const grupo = request.nextUrl.pathname.startsWith("/api/evaluacion/finalizar")
    ? "envio"
    : "general";
  const marca = idDeMarca(request.cookies.get(COOKIE_AULA)?.value);
  // Past its own bucket it counts with everyone else on the address
  if (marca && conMarca.sumar(`${grupo}:${marca}`, 60_000) <= MAXIMO_POR_MARCA) return false;
  const conProxy = process.env.TRUSTED_PROXY_HOPS || process.env.CLIENT_IP_HEADER;
  const origen = conProxy ? ipCliente(request.headers) : "todos";
  return peticiones.sumar(`${grupo}:${origen}`, 60_000) > maximo;
}

// ── Generación de nonce (Web Crypto — compatible con Edge runtime) ──────────
function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes));
}

// ── CSP con nonce ─────────────────────────────────────────────────────────
function buildCsp(nonce: string): string {
  const scriptSrc =
    process.env.NODE_ENV === "production"
      ? `script-src 'self' 'nonce-${nonce}'`
      : `script-src 'self' 'nonce-${nonce}' 'unsafe-eval'`; // Turbopack hot reload

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://res.cloudinary.com",
    "font-src 'self' data:",
    "connect-src 'self' https://api.cloudinary.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ── Rate limit en endpoints públicos de evaluación ──────────────────────
  if (pathname.startsWith("/api/evaluacion/") && excedeLimite(request)) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes. Intenta de nuevo en un minuto." },
      { status: 429 },
    );
  }

  if (pathname.startsWith("/api/evaluacion/") && backendSinDefinir()) {
    return NextResponse.json(
      {
        error:
          "El servidor no está configurado: falta NEXT_PUBLIC_USE_DB_BACKEND=true. Avisa a tu instructor.",
      },
      { status: 503 },
    );
  }

  // ── Proteger panel del instructor ───────────────────────────────────────
  if (pathname.startsWith("/instructor/") && !pathname.startsWith("/instructor/login")) {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    });
    if (!token) {
      const signInUrl = new URL("/instructor/login", request.url);
      signInUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
      return NextResponse.redirect(signInUrl);
    }
  }

  // ── CSP con nonce para todas las respuestas HTML ────────────────────────
  const nonce = generateNonce();
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  matcher: [
    // Every API request: a client can add prefetch headers to anything
    "/api/:path*",
    // Pages, except static assets and Next.js prefetches
    {
      source: "/((?!api/|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
