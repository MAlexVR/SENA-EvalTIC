import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";
import {
  resultadosAprendizajeSchema,
} from "@/lib/ra-schema";
import {
  listaRA,
  validarRA,
  validarPreguntasRA,
  normalizarCodigosRA,
} from "@/lib/resultados-aprendizaje";

interface Params {
  params: Promise<{ id: string }>;
}

const editarEvaluacionSchema = z.object({
  nombre: z.string().min(3).max(200).optional(),
  descripcion: z.string().max(500).optional().nullable(),
  competencia: z.string().min(3).max(300).optional(),
  codigoCompetencia: z.string().min(1).max(20).optional(),
  resultadoAprendizaje: z.string().min(3).max(500).optional(),
  codigoRA: z.string().min(1).max(20).optional(),
  resultadosAprendizaje: resultadosAprendizajeSchema.optional(),
  preguntas: z.array(
    z.object({ tipo: z.enum(["seleccion_unica","seleccion_multiple","emparejamiento","verdadero_falso","numerica","ordenamiento","completar","clasificacion","hotspot"]) }).passthrough()
  ).optional(),
  fechaInicio: z.string().optional().nullable(),
  fechaFin: z.string().optional().nullable(),
  config: z.object({
    timeLimitMinutes: z.number().int().min(1).max(180).optional(),
    passingScorePercentage: z.number().min(0).max(100).optional(),
    distribucionPreguntas: z.record(z.string(), z.number().int().min(0)).optional(),
    aleatorizarOpciones: z.boolean().optional(),
    umbralAntiplagio: z.object({
      medio: z.number().int().min(1).optional(),
      alto: z.number().int().min(1).optional(),
    }).optional(),
  }).optional(),
  maxIntentos: z.number().int().min(1).max(10).optional(),
});

async function getEvaluacionOrFail(id: string, instructorId: string) {
  const ev = await prisma.evaluacion.findFirst({
    where: { id, instructorId },
  });
  return ev;
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const session = await requireInstructor();
    const { id } = await params;

    const evaluacion = await getEvaluacionOrFail(id, session.user.instructorId);
    if (!evaluacion) {
      return NextResponse.json({ error: "No encontrada" }, { status: 404 });
    }

    return NextResponse.json(evaluacion);
  } catch {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const session = await requireInstructor();
    const { id } = await params;

    const existing = await getEvaluacionOrFail(id, session.user.instructorId);
    if (!existing) {
      return NextResponse.json({ error: "No encontrada" }, { status: 404 });
    }

    const rawBody = await req.json();
    const parsed = editarEvaluacionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
        { status: 400 },
      );
    }

    const {
      nombre,
      descripcion,
      competencia,
      codigoCompetencia,
      resultadoAprendizaje,
      codigoRA,
      resultadosAprendizaje,
      preguntas,
      fechaInicio,
      fechaFin,
      config,
      maxIntentos,
    } = parsed.data;

    const banco = preguntas && normalizarCodigosRA(preguntas);
    // Validate the RA list and the bank as they will be after this update
    if (banco || resultadosAprendizaje || codigoRA) {
      const [principal, ...adicionales] = listaRA({
        codigoRA: codigoRA ?? existing.codigoRA,
        resultadoAprendizaje: resultadoAprendizaje ?? existing.resultadoAprendizaje,
        resultadosAprendizaje: resultadosAprendizaje ?? existing.resultadosAprendizaje,
      });
      const errorRA =
        validarRA(principal.codigo, adicionales) ??
        validarPreguntasRA(
          banco ?? (existing.preguntas as unknown[]),
          [principal, ...adicionales].map((r) => r.codigo),
        );
      if (errorRA) {
        return NextResponse.json({ error: errorRA }, { status: 400 });
      }
    }

    const updated = await prisma.evaluacion.update({
      where: { id },
      data: {
        ...(nombre && { nombre }),
        ...(descripcion !== undefined && { descripcion }),
        ...(competencia && { competencia }),
        ...(codigoCompetencia && { codigoCompetencia }),
        ...(resultadoAprendizaje && { resultadoAprendizaje }),
        ...(codigoRA && { codigoRA }),
        ...(resultadosAprendizaje && { resultadosAprendizaje }),
        ...(banco && { preguntas: banco as Prisma.InputJsonValue }),
        ...(fechaInicio !== undefined && { fechaInicio: fechaInicio ? new Date(fechaInicio) : null }),
        ...(fechaFin !== undefined && { fechaFin: fechaFin ? new Date(fechaFin) : null }),
        ...(config && { config: config as Prisma.InputJsonValue }),
        ...(typeof maxIntentos === "number" ? { maxIntentos } : {}),
      },
    });

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Error al actualizar la evaluación" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const session = await requireInstructor();
    const { id } = await params;

    const existing = await getEvaluacionOrFail(id, session.user.instructorId);
    if (!existing) {
      return NextResponse.json({ error: "No encontrada" }, { status: 404 });
    }

    // Results are never removed implicitly; fichas and rosters are never touched
    const resultados = await prisma.resultado.count({ where: { evaluacionId: id } });
    if (resultados > 0) {
      return NextResponse.json(
        {
          error: `No se puede eliminar: la evaluación tiene ${resultados} resultado(s) registrado(s). Puedes desactivarla.`,
        },
        { status: 409 },
      );
    }

    await prisma.evaluacion.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error al eliminar la evaluación" }, { status: 500 });
  }
}
