import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { APP_CONFIG } from "@/lib/config";
import { demasiadoGrande, leerJson } from "@/lib/cuerpo";
import {
  MENSAJE_DEMASIADOS_FALLOS,
  reservarAcceso,
  puedeVerInforme,
} from "@/lib/codigo-acceso";
import { ipCliente } from "@/lib/ip-cliente";
import { conClave, detalleRaRevela, estadoClave, sinClave } from "@/lib/clave";
import { estadoRevision } from "@/lib/revision";
import { tieneCopia, type Presentada } from "@/lib/intento";
import { datosCurriculares } from "@/lib/resultados-aprendizaje";

/**
 * Public endpoint — lets a student download their own result PDF.
 * Security: the cedula in the body must match the resultado's cedula, plus the
 * session code while the instructor keeps it on.
 * POST so the document never travels in the URL, which servers log.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const cuerpo = await leerJson(req, 4 * 1024);
  if (!cuerpo) return demasiadoGrande();
  const body = (cuerpo.datos ?? {}) as Record<string, unknown>;
  const cedula =
    typeof body.cedula === "string" && body.cedula.length <= 20 ? body.cedula : null;

  if (!cedula) {
    return NextResponse.json({ error: "Cédula requerida" }, { status: 400 });
  }

  const ip = ipCliente(req.headers);
  const acceso = reservarAcceso(ip, cedula);
  if (!acceso) {
    return NextResponse.json({ error: MENSAJE_DEMASIADOS_FALLOS }, { status: 429 });
  }

  const resultado = await prisma.resultado.findFirst({
    where: { id, cedula, esPrueba: false },
    include: {
      ficha: { select: { numero: true, programa: true } },
      evaluacion: {
        select: {
          preguntas: true,
          activa: true,
          fechaInicio: true,
          fechaFin: true,
          config: true,
          competencia: true,
          codigoCompetencia: true,
          codigoRA: true,
          resultadoAprendizaje: true,
          resultadosAprendizaje: true,
        },
      },
    },
  });

  const asignacion =
    resultado &&
    (await prisma.asignacion.findUnique({
      where: {
        fichaId_evaluacionId: {
          fichaId: resultado.fichaId,
          evaluacionId: resultado.evaluacionId,
        },
      },
      select: { codigoAcceso: true, activa: true, fechaInicio: true, fechaFin: true },
    }));
  // A wrong code answers like a report that does not exist
  if (!resultado || !puedeVerInforme(asignacion, resultado.codigoAcceso, body.codigo)) {
    return NextResponse.json({ error: "Resultado no encontrado" }, { status: 404 });
  }

  const respuestasMap = resultado.respuestas as Record<string, unknown>;
  const idsRespondidos = Object.keys(respuestasMap);
  // The copy stored with the result keeps the report consistent with the score
  const copia = resultado.preguntasPresentadas as unknown as Presentada[] | null;
  const detalleDelBancoActual = !tieneCopia(copia);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const todasPreguntas: any[] = detalleDelBancoActual
    ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (resultado.evaluacion.preguntas as any[])
    : copia!.map((v) => v.pregunta!);
  const preguntasEvaluadas = todasPreguntas.filter((q) =>
    idsRespondidos.includes(String(q.id)),
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const passingScore =
    (resultado.evaluacion.config as any)?.passingScorePercentage ??
    APP_CONFIG.passingScorePercentage;

  acceso.acierto();

  const clave = await estadoClave(asignacion, resultado.evaluacion, {
    evaluacionId: resultado.evaluacionId,
    fichaId: resultado.fichaId,
  });

  const resultadosRA = (resultado.resultadosRA ?? undefined) as { codigo: string }[] | undefined;
  const sinDetalleRA = !clave.disponible && detalleRaRevela(resultadosRA, copia);

  return NextResponse.json({
    resultado: {
      cedula: resultado.cedula,
      tipoDocumento: resultado.tipoDocumento,
      nombres: resultado.nombres,
      apellidos: resultado.apellidos,
      email: resultado.email,
      puntaje: resultado.puntaje,
      aprobado: resultado.aprobado,
      preguntasCorrectas: resultado.preguntasCorrectas,
      totalPreguntas: resultado.totalPreguntas,
      tiempoUsado: resultado.tiempoUsado,
      intento: resultado.intento,
      presentadoEn: resultado.presentadoEn.toISOString(),
      respuestas: resultado.respuestas,
      resultadosRA: sinDetalleRA ? undefined : resultadosRA,
      revision: estadoRevision(resultado),
      detalleDelBancoActual,
      ...(!clave.disponible && {
        claveOculta: { desde: clave.desde, ...(sinDetalleRA && { sinDetalleRA }) },
      }),
      ...datosCurriculares(resultado.evaluacion),
      incidenciasAntiplagio: resultado.incidenciasAntiplagio,
    },
    ficha: resultado.ficha,
    preguntas: preguntasEvaluadas.map(clave.disponible ? conClave : sinClave),
    passingScore,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    umbralAntiplagio: (resultado.evaluacion.config as any)?.umbralAntiplagio ?? { medio: 2, alto: 3 },
  });
}
