import { NextRequest, NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import {
  MENSAJE_DEMASIADOS_FALLOS,
  accesoBloqueado,
  anotarFallo,
} from "@/lib/codigo-acceso";
import { ipCliente } from "@/lib/ip-cliente";
import { demasiadoGrande, leerJson } from "@/lib/cuerpo";
import { registrarError } from "@/lib/registro";

// POST so the identity document never travels in the URL, which servers log
export async function POST(req: NextRequest) {
  const cuerpo = await leerJson(req, 4 * 1024);
  if (!cuerpo) return demasiadoGrande();
  const body = (cuerpo.datos ?? {}) as Record<string, unknown>;
  const texto = (valor: unknown) =>
    typeof valor === "string" && valor.length <= 100 ? valor : null;
  const cedula = texto(body.cedula);
  const fichaNumero = texto(body.ficha);
  const asignacionId = texto(body.asignacion);

  if (!cedula || !fichaNumero) {
    return NextResponse.json(
      { encontrado: false, error: "Cédula y número de ficha son requeridos" },
      { status: 400 }
    );
  }

  if (!APP_CONFIG.useDatabaseBackend) {
    return NextResponse.json({ encontrado: true });
  }

  const ip = ipCliente(req.headers);
  if (accesoBloqueado(ip, cedula)) {
    return NextResponse.json(
      { encontrado: false, error: MENSAJE_DEMASIADOS_FALLOS },
      { status: 429 },
    );
  }

  try {
    const { prisma } = await import("@/lib/prisma");

    const {
      resolverParaAprendiz,
      describirOpciones,
      getIntentosExtra,
      MENSAJE_NO_INSCRITO,
      MENSAJE_SIN_ASIGNACION,
      MENSAJE_NO_DISPONIBLE,
    } = await import("@/lib/asignaciones-db");

    // 1-2. Resolver la asignación (vigencia y roster) entre todas las fichas con ese número
    const resolucion = await resolverParaAprendiz(fichaNumero, cedula, asignacionId, body.codigo);
    if (resolucion.tipo === "no_inscrito") anotarFallo(ip, cedula);
    const rechazar = (error: string) => NextResponse.json({ encontrado: false, error });

    switch (resolucion.tipo) {
      case "sin_asignacion":
        return rechazar(MENSAJE_SIN_ASIGNACION);
      case "no_inscrito":
        return rechazar(MENSAJE_NO_INSCRITO);
      case "no_disponible":
        return rechazar(MENSAJE_NO_DISPONIBLE);
      case "fuera_de_vigencia": {
        const { reason, fecha } = resolucion.vigencia;
        return rechazar(
          reason === "antes"
            ? `La evaluación aún no está disponible. Disponible desde el ${fecha.toLocaleDateString("es-CO")}.`
            : `La evaluación finalizó el ${fecha.toLocaleDateString("es-CO")}.`,
        );
      }
      case "elegir":
        return NextResponse.json({
          encontrado: false,
          opciones: describirOpciones(resolucion.opciones),
        });
    }

    const { id, ficha, evaluacion, aprendiz } = resolucion.asignacion;

    // 3. Contar intentos usados (excluir pruebas del instructor)
    const intentosUsados = await prisma.resultado.count({
      where: { cedula, evaluacionId: evaluacion.id, esPrueba: false },
    });

    const intentosPermitidos = evaluacion.maxIntentos + (await getIntentosExtra(aprendiz.id, evaluacion.id));
    const puedeIniciar = intentosUsados < intentosPermitidos;

    // When attempts exhausted, fetch last resultado ID so the student can download their report
    let ultimoResultadoId: string | null = null;
    if (!puedeIniciar) {
      const ultimo = await prisma.resultado.findFirst({
        where: { cedula, evaluacionId: evaluacion.id, esPrueba: false },
        orderBy: { intento: "desc" },
        select: { id: true },
      });
      ultimoResultadoId = ultimo?.id ?? null;
    }

    const cfg = evaluacion.config as {
      timeLimitMinutes?: number;
      distribucionPreguntas?: Record<string, number>;
    } | null;

    const totalPreguntas = cfg?.distribucionPreguntas
      ? Object.values(cfg.distribucionPreguntas).reduce((a, b) => a + b, 0)
      : null;

    return NextResponse.json({
      encontrado: true,
      asignacionId: id,
      nombres: aprendiz.nombres,
      apellidos: aprendiz.apellidos,
      tipoDocumento: aprendiz.tipoDocumento,
      email: aprendiz.email,
      puedeIniciar,
      intentosUsados,
      intentosPermitidos,
      ultimoResultadoId,
      tiempoLimiteMinutos: cfg?.timeLimitMinutes ?? null,
      totalPreguntas,
      ficha: {
        id: ficha.id,
        numero: ficha.numero,
        programa: ficha.programa,
        evaluacion: {
          nombre: evaluacion.nombre,
          competencia: evaluacion.competencia,
          resultadoAprendizaje: evaluacion.resultadoAprendizaje,
        },
      },
    });
  } catch (error) {
    registrarError("Error al validar aprendiz", error);
    return NextResponse.json(
      { encontrado: false, error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
