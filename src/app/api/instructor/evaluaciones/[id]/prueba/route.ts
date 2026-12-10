import { NextRequest, NextResponse } from "next/server";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { prepareQuestionsForClient } from "@/lib/question-preparation";

import {
  listaRA,
  raSinCobertura,
  mensajeSinCobertura,
  clavePrueba,
  datosCurriculares,
} from "@/lib/resultados-aprendizaje";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id } = await params;

  const evaluacion = await prisma.evaluacion.findFirst({
    where: { id, instructorId: session.user.instructorId },
  });

  if (!evaluacion) {
    return NextResponse.json({ error: "Evaluación no encontrada" }, { status: 404 });
  }

  const config = evaluacion.config as {
    timeLimitMinutes: number;
    passingScorePercentage: number;
    distribucionPreguntas: Record<string, number>;
    aleatorizarOpciones: boolean;
    umbralAntiplagio?: { medio: number; alto: number };
  };

  const banco = evaluacion.preguntas as any[];
  const preguntasCliente = prepareQuestionsForClient(
    banco,
    config.distribucionPreguntas,
    config.aleatorizarOpciones,
    listaRA(evaluacion).map((r) => r.codigo),
  );

  const codigosRA = listaRA(evaluacion).map((r) => r.codigo);
  if (codigosRA.length > 1) {
    const faltantes = raSinCobertura(preguntasCliente, codigosRA);
    if (faltantes.length > 0) {
      return NextResponse.json({ error: mensajeSinCobertura(faltantes) }, { status: 422 });
    }
  }

  // Test attempts keep their presented questions under a reserved key,
  // overwritten on every start so a finish never grades a stale list
  const clave = clavePrueba(session.user.instructorId, id);
  const datos = {
    expiradoEn: new Date(Date.now() + config.timeLimitMinutes * 60_000),
    preguntasPresentadas: preguntasCliente.map((p) => ({ id: p.id, codigoRA: p.codigoRA ?? null })),
  };
  await prisma.sesionEvaluacion.upsert({
    where: { cedula_evaluacionId_fichaId: clave },
    create: { ...clave, ...datos },
    update: datos,
  });

  return NextResponse.json({
    yaPresento: false,
    preguntas: preguntasCliente,
    tiempoLimite: config.timeLimitMinutes * 60,
    fichaId: null,
    evaluacionId: id,
    intentoNumero: 0,
    testMode: true,
    umbralAntiplagio: config.umbralAntiplagio ?? { medio: 2, alto: 3 },
    aprendizInfo: {
      nombres: session.user.name ?? "Instructor",
      apellidos: "(Modo Prueba)",
      tipoDocumento: "CC",
      email: null,
      programa: evaluacion.nombre,
      competencia: evaluacion.competencia,
      resultadoAprendizaje: evaluacion.resultadoAprendizaje,
      curriculo: datosCurriculares(evaluacion),
    },
  });
}
