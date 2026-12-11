import { NextResponse } from "next/server";
import { z } from "zod";
import { demasiadoGrande, leerJson } from "@/lib/cuerpo";
import {
  MENSAJE_DEMASIADOS_FALLOS,
  reservarAcceso,
} from "@/lib/codigo-acceso";
import { ipCliente } from "@/lib/ip-cliente";
import { APP_CONFIG } from "@/lib/config";
import { prepareQuestionsForClient, prepararPreguntasPresentadas } from "@/lib/question-preparation";
import { conInstantanea, preguntasDelIntento, type Presentada } from "@/lib/intento";
import type { Prisma } from "@/generated/prisma/client";
import { MARGEN_SEGUNDOS, intentoActivo, segundosRestantes } from "@/lib/integridad";
import { listaRA, raSinCobertura, mensajeSinCobertura, datosCurriculares } from "@/lib/resultados-aprendizaje";
import allQuestions from "@/data/preguntas.json";
import fs from "fs";
import path from "path";
import { registrarError } from "@/lib/registro";
import { marcarAula } from "@/lib/marca-salon";

const COMPLETED_EVALUATIONS_FILE = path.join(
  process.cwd(),
  "src/data/evaluaciones-completadas.json",
);
const iniciarSchema = z.object({
  cedula: z.string().min(1, "Cédula requerida").max(20),
  ficha: z.string().max(50).optional(),
  asignacionId: z.string().max(100).nullish(),
  codigo: z.string().max(20).optional(),
});

export async function POST(request: Request) {
  try {
    const cuerpo = await leerJson(request, 4 * 1024);
    if (!cuerpo) return demasiadoGrande();
    const parsed = iniciarSchema.safeParse(cuerpo.datos);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    }
    const { cedula, ficha, asignacionId, codigo } = parsed.data;

    // ═══ RAMA DB (feature flag) ═══════════════════════════════════════════════
    if (APP_CONFIG.useDatabaseBackend) {
      const { prisma } = await import("@/lib/prisma");

      if (!ficha) {
        return NextResponse.json(
          { error: "Número de ficha requerido" },
          { status: 400 },
        );
      }

      const {
        resolverParaAprendiz,
        describirOpciones,
        getIntentosExtra,
        MENSAJE_NO_INSCRITO,
        MENSAJE_SIN_ASIGNACION,
        MENSAJE_NO_DISPONIBLE,
      } = await import("@/lib/asignaciones-db");

      const ip = ipCliente(request.headers);
      const acceso = reservarAcceso(ip, cedula);
      if (!acceso) {
        return NextResponse.json({ error: MENSAJE_DEMASIADOS_FALLOS }, { status: 429 });
      }

      // 1-3. Resolver la asignación (vigencia y roster) entre todas las fichas con ese número
      const resolucion = await resolverParaAprendiz(ficha, cedula, asignacionId, codigo);
      if (resolucion.tipo !== "no_inscrito") acceso.acierto();

      if (resolucion.tipo === "sin_asignacion") {
        return NextResponse.json({ error: MENSAJE_SIN_ASIGNACION }, { status: 404 });
      }
      if (resolucion.tipo === "fuera_de_vigencia") {
        const { reason, fecha } = resolucion.vigencia;
        return NextResponse.json(
          {
            error:
              reason === "antes"
                ? `La evaluación aún no está disponible. Fecha de inicio: ${fecha.toLocaleDateString("es-CO")}.`
                : `La evaluación finalizó el ${fecha.toLocaleDateString("es-CO")}.`,
          },
          { status: 403 },
        );
      }
      if (resolucion.tipo === "no_inscrito") {
        return NextResponse.json(
          { error: MENSAJE_NO_INSCRITO, notInRoster: true },
          { status: 403 },
        );
      }
      if (resolucion.tipo === "no_disponible") {
        return NextResponse.json({ error: MENSAJE_NO_DISPONIBLE }, { status: 403 });
      }
      if (resolucion.tipo === "elegir") {
        return NextResponse.json(
          {
            error: "Tienes varias evaluaciones disponibles. Selecciona una.",
            opciones: describirOpciones(resolucion.opciones),
          },
          { status: 409 },
        );
      }

      const { evaluacion, aprendiz, ficha: fichaDB } = resolucion.asignacion;
      const evaluacionId = evaluacion.id;

      // 4. Contar intentos usados (excluir pruebas del instructor)
      const intentosUsados = await prisma.resultado.count({
        where: { cedula, evaluacionId, esPrueba: false },
      });
      const intentosPermitidos =
        evaluacion.maxIntentos + (await getIntentosExtra(aprendiz.id, evaluacionId));

      if (intentosUsados >= intentosPermitidos && process.env.NODE_ENV !== "development") {
        const ultimoIntento = await prisma.resultado.findFirst({
          where: { cedula, evaluacionId, esPrueba: false },
          orderBy: { presentadoEn: "desc" },
        });
        return NextResponse.json({
          yaPresento: true,
          intentosUsados,
          intentosPermitidos,
          ultimoIntento: ultimoIntento
            ? {
                fecha: ultimoIntento.presentadoEn.toISOString(),
                puntaje: ultimoIntento.puntaje,
                aprobado: ultimoIntento.aprobado,
              }
            : null,
        });
      }

      // 4. Preparar preguntas desde la evaluación en DB
      const config = evaluacion.config as {
        timeLimitMinutes: number;
        passingScorePercentage: number;
        distribucionPreguntas: Record<string, number>;
        aleatorizarOpciones: boolean;
        umbralAntiplagio?: { medio: number; alto: number };
      };
      const banco = evaluacion.preguntas as any[];
      const codigosRA = listaRA(evaluacion).map((r) => r.codigo);

      // A started, unexpired attempt is resumed: same start, deadline,
      // questions and counted incidents
      const clave = { cedula, evaluacionId, fichaId: fichaDB.id };
      const sesion = await prisma.sesionEvaluacion.findUnique({
        where: { cedula_evaluacionId_fichaId: clave },
      });
      const activa = intentoActivo(sesion) ? sesion : null;
      // An active attempt is never resampled: another tab would lose answers
      const anteriores = (activa?.preguntasPresentadas ?? []) as unknown as Presentada[];
      const retomado = !!activa && anteriores.length > 0;
      let preguntasCliente;
      if (retomado) {
        const originales = preguntasDelIntento(anteriores, banco);
        preguntasCliente =
          originales &&
          prepararPreguntasPresentadas(originales, anteriores, config.aleatorizarOpciones);
        if (!preguntasCliente) {
          return NextResponse.json(
            {
              error: `La evaluación cambió mientras presentabas este intento y no se puede retomar aquí. Envíalo desde la pestaña donde lo empezaste o avisa a tu instructor; podrás iniciar de nuevo en ${Math.ceil(segundosRestantes(activa.expiradoEn) / 60)} min.`,
            },
            { status: 409 },
          );
        }
      } else {
        preguntasCliente = prepareQuestionsForClient(
          banco,
          config.distribucionPreguntas,
          config.aleatorizarOpciones,
          codigosRA,
        );
      }
      const faltantes =
        codigosRA.length > 1 ? raSinCobertura(preguntasCliente, codigosRA) : [];
      if (faltantes.length > 0) {
        return NextResponse.json({ error: mensajeSinCobertura(faltantes) }, { status: 422 });
      }

      // A5 — Registrar inicio de sesión en BD para validación server-side del tiempo
      let intentoIniciadoEn = activa?.iniciadoEn;
      if (!retomado) {
        const preguntasPresentadas = conInstantanea(
          preguntasCliente,
          banco,
        ) as unknown as Prisma.InputJsonValue;
        const ahora = new Date();
        const expiradoEn = new Date(
          ahora.getTime() + (config.timeLimitMinutes * 60 + MARGEN_SEGUNDOS) * 1000,
        );
        intentoIniciadoEn ??= ahora;
        await prisma.sesionEvaluacion.upsert({
          where: { cedula_evaluacionId_fichaId: clave },
          create: { ...clave, iniciadoEn: ahora, expiradoEn, preguntasPresentadas },
          update: activa
            ? { preguntasPresentadas }
            : { iniciadoEn: ahora, expiradoEn, preguntasPresentadas },
        });
      }

      const incidencias = activa
        ? await prisma.incidenciaAntiplagio.count({
            where: { ...clave, registradoEn: { gte: activa.iniciadoEn } },
          })
        : 0;

      const respuesta = NextResponse.json({
        yaPresento: false,
        preguntas: preguntasCliente,
        tiempoLimite: activa
          ? segundosRestantes(activa.expiradoEn)
          : config.timeLimitMinutes * 60,
        reanudado: !!activa,
        incidencias,
        intentoIniciadoEn: intentoIniciadoEn!.toISOString(),
        fichaId: fichaDB.id,
        evaluacionId,
        intentoNumero: intentosUsados + 1,
        umbralAntiplagio: config.umbralAntiplagio ?? { medio: 2, alto: 3 },
        aprendizInfo: {
          nombres: aprendiz.nombres,
          apellidos: aprendiz.apellidos,
          tipoDocumento: aprendiz.tipoDocumento,
          email: aprendiz.email,
          programa: fichaDB.programa,
          competencia: evaluacion.competencia,
          resultadoAprendizaje: evaluacion.resultadoAprendizaje,
          curriculo: datosCurriculares(evaluacion),
        },
      });
      return resolucion.probado ? marcarAula(respuesta, ficha, cedula) : respuesta;
    }

    // ═══ RAMA LEGACY (archivos JSON) ══════════════════════════════════════════
    let completadas: any[] = [];
    if (fs.existsSync(COMPLETED_EVALUATIONS_FILE)) {
      try {
        const data = fs.readFileSync(COMPLETED_EVALUATIONS_FILE, "utf8");
        if (data.trim() !== "") {
          completadas = JSON.parse(data);
        }
      } catch (e) {
        registrarError("Error leyendo las completadas", e);
        completadas = [];
      }
    }

    const registroExistente = completadas.find((r) => r.cedula === cedula);
    if (registroExistente && process.env.NODE_ENV !== "development") {
      return NextResponse.json({
        yaPresento: true,
        fecha: registroExistente.fecha,
        puntaje: registroExistente.puntaje,
        aprobado: registroExistente.aprobado,
      });
    }

    const dist = APP_CONFIG.distribucionPreguntas;
    const preguntasCliente = prepareQuestionsForClient(
      allQuestions.preguntas as any[],
      dist,
      APP_CONFIG.aleatorizarOpciones,
    );

    return NextResponse.json({
      yaPresento: false,
      preguntas: preguntasCliente,
      tiempoLimite: APP_CONFIG.timeLimitMinutes * 60,
    });
  } catch (error) {
    registrarError("Error al iniciar evaluación", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 },
    );
  }
}
