import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireInstructor } from "@/lib/auth-utils";
import {
  resultadosAprendizajeSchema,
} from "@/lib/ra-schema";
import {
  validarRA,
  validarPreguntasRA,
  normalizarCodigosRA,
} from "@/lib/resultados-aprendizaje";

const crearEvaluacionSchema = z.object({
  nombre: z.string().min(3, "Nombre muy corto").max(200),
  descripcion: z.string().max(500).optional().nullable(),
  competencia: z.string().min(3, "Competencia muy corta").max(300),
  codigoCompetencia: z.string().min(1, "Código de competencia requerido").max(20),
  resultadoAprendizaje: z.string().min(3, "Resultado de aprendizaje muy corto").max(500),
  codigoRA: z.string().min(1, "Código RA requerido").max(20),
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

export async function GET() {
  try {
    const session = await requireInstructor();

    const evaluaciones = await prisma.evaluacion.findMany({
      where: { instructorId: session.user.instructorId },
      include: {
        _count: { select: { asignaciones: true, resultados: true } },
      },
      orderBy: { creadoEn: "desc" },
    });

    return NextResponse.json(evaluaciones);
  } catch {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireInstructor();
    const rawBody = await req.json();

    const parsed = crearEvaluacionSchema.safeParse(rawBody);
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
      resultadosAprendizaje = [],
      preguntas,
      fechaInicio,
      fechaFin,
      config,
      maxIntentos,
    } = parsed.data;

    const banco = normalizarCodigosRA(preguntas ?? []);
    const errorRA =
      validarRA(codigoRA, resultadosAprendizaje) ??
      validarPreguntasRA(banco, [codigoRA, ...resultadosAprendizaje.map((r) => r.codigo)]);
    if (errorRA) {
      return NextResponse.json({ error: errorRA }, { status: 400 });
    }

    const evaluacion = await prisma.evaluacion.create({
      data: {
        nombre,
        descripcion: descripcion ?? null,
        competencia,
        codigoCompetencia,
        resultadoAprendizaje,
        codigoRA,
        resultadosAprendizaje,
        preguntas: banco as Prisma.InputJsonValue,
        activa: false,
        fechaInicio: fechaInicio ? new Date(fechaInicio) : null,
        fechaFin: fechaFin ? new Date(fechaFin) : null,
        config: (config ?? {
          timeLimitMinutes: 30,
          passingScorePercentage: 65,
          umbralAntiplagio: { medio: 2, alto: 3 },
          distribucionPreguntas: {
            seleccion_unica: 5, seleccion_multiple: 3, emparejamiento: 2,
            verdadero_falso: 0, completar: 0, ordenamiento: 0,
            hotspot: 0, clasificacion: 0, numerica: 0,
          },
          aleatorizarOpciones: true,
        }) as Prisma.InputJsonValue,
        maxIntentos: maxIntentos ?? 1,
        instructorId: session.user.instructorId,
      },
    });

    return NextResponse.json(evaluacion, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error al crear la evaluación" }, { status: 500 });
  }
}
