import { NextRequest, NextResponse } from "next/server";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { APP_CONFIG } from "@/lib/config";
import { estadoRevision } from "@/lib/revision";
import { tieneCopia, type Presentada } from "@/lib/intento";
import { datosCurriculares } from "@/lib/resultados-aprendizaje";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireInstructor();
  const { id } = await params;

  const resultado = await prisma.resultado.findFirst({
    where: {
      id,
      evaluacion: { instructorId: session.user.instructorId },
    },
    include: {
      evaluacion: {
        select: {
          preguntas: true,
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

  if (!resultado) {
    return NextResponse.json({ error: "Resultado no encontrado" }, { status: 404 });
  }

  // Filter the full question bank to only the answered questions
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

  const passingScore =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (resultado.evaluacion.config as any)?.passingScorePercentage ??
    APP_CONFIG.passingScorePercentage;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const umbralAntiplagio = (resultado.evaluacion.config as any)?.umbralAntiplagio ?? { medio: 2, alto: 3 };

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
      resultadosRA: resultado.resultadosRA ?? undefined,
      revision: estadoRevision(resultado),
      detalleDelBancoActual,
      ...datosCurriculares(resultado.evaluacion),
      incidenciasAntiplagio: resultado.incidenciasAntiplagio,
    },
    preguntas: preguntasEvaluadas,
    passingScore,
    umbralAntiplagio,
  });
}
