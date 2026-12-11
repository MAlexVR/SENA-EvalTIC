import { NextRequest, NextResponse } from "next/server";
import { getInstructorSession } from "@/lib/auth-utils";
import { demasiadoGrande, leerJson } from "@/lib/cuerpo";
import { respuestasSchema } from "@/lib/respuestas";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { APP_CONFIG } from "@/lib/config";
import {
  EVENTOS_ANTIPLAGIO,
  MAX_PENDIENTES,
  intentoActivo,
  sumarPendientes,
} from "@/lib/integridad";
import { preguntasDelIntento, tieneCopia, type Presentada } from "@/lib/intento";
import { calcularPuntaje } from "@/lib/score";
import { anularNota } from "@/lib/revision";
import { enviarCorreoResultado } from "@/lib/email";
import { conClave, detalleRaRevela, estadoClave, sinClave } from "@/lib/clave";
import {
  listaRA,
  raSinCobertura,
  armarResultadosRA,
  clavePrueba,
  datosCurriculares,
} from "@/lib/resultados-aprendizaje";
import allQuestions from "@/data/preguntas.json";
import fs from "fs";
import path from "path";
import { registrarError } from "@/lib/registro";

const COMPLETED_EVALUATIONS_FILE = path.join(
  process.cwd(),
  "src/data/evaluaciones-completadas.json",
);

const MENSAJE_SIN_SESION =
  "Esta evaluación ya fue enviada o la sesión no existe. Si no ves tu resultado, inicia de nuevo la evaluación.";

const MENSAJE_TIEMPO_AGOTADO =
  "El tiempo de este intento terminó antes de que llegaran las respuestas, así que no se registraron. Avisa a tu instructor o inicia de nuevo la evaluación.";

const finalizarSchema = z.object({
  cedula: z.string().min(4, "Cédula muy corta").max(20, "Cédula muy larga"),
  tipoDocumento: z.string().max(10).optional(),
  nombres: z.string().max(100).optional(),
  apellidos: z.string().max(100).optional(),
  email: z.string().max(200).optional(),
  programaFormacion: z.string().max(300).optional(),
  respuestasUsuario: respuestasSchema,
  fichaId: z.string().max(100).optional(),
  evaluacionId: z.string().max(100).optional(),
  tiempoUsado: z.number().int().min(0).max(18000).optional(),
  intentoNumero: z.number().int().min(0).max(100).optional(),
  esPrueba: z.boolean().optional(),
  incidenciasAntiplagio: z.number().int().min(0).max(500).optional(),
  // Identifies the attempt the answers belong to
  intentoIniciadoEn: z.string().max(40).optional(),
  incidenciasPendientes: z
    .array(
      z.object({
        id: z.string().uuid(),
        evento: z.enum(EVENTOS_ANTIPLAGIO),
        hace: z.number().int().min(0).max(18_000_000),
      }),
    )
    .max(MAX_PENDIENTES, "Demasiadas incidencias pendientes")
    .optional(),
});

/** The learner's review: score and own answers; the key only once it is closed. */
function revisionDe(
  resultado: ReturnType<typeof calcularPuntaje>,
  preguntas: any[],
  clave: { disponible: boolean; desde: string | null },
  presentadas: Presentada[] = [],
) {
  if (clave.disponible) return { resultado, preguntasCompletas: preguntas.map(conClave) };
  const sinDetalleRA = detalleRaRevela(
    (resultado as { resultadosRA?: { codigo: string }[] }).resultadosRA,
    presentadas,
  );
  return {
    // Per-topic and thin per-RA scores would tell which question was right
    resultado: {
      ...resultado,
      puntajePorTema: undefined,
      ...(sinDetalleRA && { resultadosRA: undefined, puntajePorRA: undefined }),
      claveOculta: { desde: clave.desde, ...(sinDetalleRA && { sinDetalleRA }) },
    },
    preguntasCompletas: preguntas.map(sinClave),
  };
}

export async function POST(request: NextRequest) {
  try {
    const cuerpo = await leerJson(request, 256 * 1024);
    if (!cuerpo) return demasiadoGrande();
    // Taken once the whole body has arrived: a slow upload does not buy time
    const recibidoEn = new Date();
    const parsed = finalizarSchema.safeParse(cuerpo.datos);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
        { status: 400 },
      );
    }

    const body = parsed.data;
    const {
      cedula,
      tipoDocumento,
      nombres,
      apellidos,
      email,
      respuestasUsuario,
      fichaId,
      evaluacionId,
      tiempoUsado,
      esPrueba,
      incidenciasAntiplagio,
      intentoIniciadoEn,
      incidenciasPendientes,
    } = body;

    // C3 — Verificar JWT ANTES de cualquier acceso a BD
    let instructorPrueba: string | null = null;
    if (esPrueba === true) {
      // Checked against the account: test mode returns the answer key
      const sesionInstructor = await getInstructorSession();
      if (!sesionInstructor) {
        return NextResponse.json(
          { error: "No autorizado para modo prueba" },
          { status: 401 },
        );
      }
      instructorPrueba = sesionInstructor.user.instructorId;
    }

    // ═══ RAMA DB (feature flag) ═══════════════════════════════════════════════
    if (APP_CONFIG.useDatabaseBackend) {
      if (!evaluacionId) {
        return NextResponse.json(
          { error: "Faltan datos de la evaluación (evaluacionId)" },
          { status: 400 },
        );
      }

      const { prisma } = await import("@/lib/prisma");

      // 1. Cargar la evaluación desde DB (tiene preguntas con respuestas correctas)
      const evaluacion = await prisma.evaluacion.findUnique({
        where: { id: evaluacionId },
      });

      // Test mode returns the answer key: only the owner may use it
      if (!evaluacion || (instructorPrueba && evaluacion.instructorId !== instructorPrueba)) {
        return NextResponse.json({ error: "Evaluación no encontrada" }, { status: 404 });
      }

      const bancoCompleto = evaluacion.preguntas as any[];
      const passingScore =
        (evaluacion.config as any).passingScorePercentage ??
        APP_CONFIG.passingScorePercentage;

      // A5 — Calcular tiempo real desde la BD (no del cliente)
      // Se obtiene primero para reutilizar sesion.iniciadoEn en el filtro M3
      const sesion = fichaId
        ? await prisma.sesionEvaluacion.findUnique({
            where: {
              cedula_evaluacionId_fichaId: { cedula, evaluacionId, fichaId },
            },
          })
        : null;

      const tiempoUsadoFinal = sesion
        ? Math.min(
            Math.round((Date.now() - sesion.iniciadoEn.getTime()) / 1000),
            18000, // cap en 5h para evitar valores absurdos por bugs de reloj
          )
        : (tiempoUsado ?? 0);

      // S1 — Sin sesión no podemos filtrar incidencias por tiempo ni calcular tiempo real.
      // Rechazar en modo normal (no prueba) en lugar de aceptar datos del cliente sin validación.
      // El modo prueba del instructor no crea SesionEvaluacion, por eso se excluye.
      if (fichaId && !sesion && esPrueba !== true) {
        return NextResponse.json({ error: MENSAJE_SIN_SESION }, { status: 409 });
      }

      // Only the browser that got in with the session code knows when it started
      if (sesion && esPrueba !== true && intentoIniciadoEn !== sesion.iniciadoEn.toISOString()) {
        return NextResponse.json(
          { error: "Este intento fue reemplazado por uno nuevo, por ejemplo desde otra pestaña. Estas respuestas no se enviaron: continúa en la pestaña más reciente." },
          { status: 409 },
        );
      }

      // expiradoEn already includes the margin the timer's own submission needs
      if (sesion && esPrueba !== true && !intentoActivo(sesion, recibidoEn)) {
        return NextResponse.json({ error: MENSAJE_TIEMPO_AGOTADO }, { status: 409 });
      }

      // M3 — Contar incidencias del intento actual filtradas por inicio de sesión.
      const guardados = fichaId && sesion
        ? await prisma.incidenciaAntiplagio.findMany({
            where: { cedula, evaluacionId, fichaId, registradoEn: { gte: sesion.iniciadoEn } },
            orderBy: { registradoEn: "asc" },
            select: { id: true, evento: true, registradoEn: true },
          })
        : [];
      // Reports that never arrived travel with the submission
      const eventos = sesion
        ? sumarPendientes(guardados, incidenciasPendientes ?? [], sesion.iniciadoEn)
        : guardados;
      const incidenciasServidor = fichaId && sesion
        ? eventos.length
        : (incidenciasAntiplagio ?? 0); // fallback solo en modo prueba (sin fichaId)

      const umbralAltoConfig = (evaluacion.config as any)?.umbralAntiplagio?.alto ?? 3;
      const anulada = incidenciasServidor >= umbralAltoConfig;
      const integridad = { anulada, paraRevision: anulada, incidenciasAntiplagio: incidenciasServidor };

      // Several RA: denominators come from the questions presented in this attempt
      const lista = listaRA(evaluacion);
      const codigosRA = lista.map((r) => r.codigo);
      const multiRA = codigosRA.length > 1;
      // The server-side list of presented questions decides what gets graded
      const sesionPreguntas = instructorPrueba
        ? await prisma.sesionEvaluacion.findUnique({
            where: { cedula_evaluacionId_fichaId: clavePrueba(instructorPrueba, evaluacionId) },
          })
        : sesion;
      const presentadas = (sesionPreguntas?.preguntasPresentadas ?? []) as unknown as Presentada[];
      const hayPresentadas = presentadas.length > 0;
      if (instructorPrueba && !sesionPreguntas) {
        return NextResponse.json({ error: MENSAJE_SIN_SESION }, { status: 409 });
      }
      if (
        (multiRA && raSinCobertura(presentadas, codigosRA).length > 0) ||
        ((instructorPrueba || fichaId) && !hayPresentadas)
      ) {
        return NextResponse.json(
          { error: "La evaluación cambió o la sesión no es válida. Inicia de nuevo la evaluación." },
          { status: 409 },
        );
      }
      const raPresentado = new Map(presentadas.map((p) => [p.id, p.codigoRA]));

      // Only answers to questions of this attempt are graded and stored
      const idsDelIntento = new Set(presentadas.map((p) => String(p.id)));
      const respuestas = hayPresentadas
        ? Object.fromEntries(
            Object.entries(respuestasUsuario).filter(([id]) => idsDelIntento.has(id)),
          )
        : respuestasUsuario;

      // 2. Filtrar solo las preguntas que fueron respondidas y normalizar campos
      const idsRespondidos = Object.keys(respuestas);
      // Grade what the learner saw, even if the bank changed meanwhile
      const delIntento = hayPresentadas
        ? preguntasDelIntento(
            presentadas.filter((p) => p.pregunta || idsRespondidos.includes(p.id)),
            bancoCompleto,
          )
        : bancoCompleto;
      if (!delIntento) {
        return NextResponse.json(
          { error: "La evaluación cambió y no se puede calificar este intento sin perder respuestas. No cierres esta pestaña y avisa a tu instructor." },
          { status: 409 },
        );
      }
      const preguntasEvaluadas = delIntento
        .filter((q) => idsRespondidos.includes(String(q.id)))
        .filter((q) => !hayPresentadas || raPresentado.has(String(q.id)))
        .map((q: any) => ({
          ...q,
          id: String(q.id),
          enunciado: q.enunciado ?? q.texto ?? "",
          ...(multiRA ? { codigoRA: raPresentado.get(String(q.id)) } : {}),
        }));
      const esperadasPorRA = multiRA
        ? Object.fromEntries(
            codigosRA.map((c) => [c, presentadas.filter((p) => p.codigoRA === c).length]),
          )
        : undefined;

      // Total de preguntas que se presentaron al aprendiz (según distribución configurada).
      // Usado como denominador del puntaje para que no responder = 0, no = ignorado.
      const distribucion = (evaluacion.config as any).distribucionPreguntas as Record<string, number> | undefined;
      const totalEsperado = hayPresentadas
        ? presentadas.length
        : distribucion
          ? Object.values(distribucion).reduce((a, b) => a + b, 0)
          : preguntasEvaluadas.length;

      const calculado = calcularPuntaje(preguntasEvaluadas, respuestas as any, passingScore, totalEsperado, esperadasPorRA);

      const resultadosRA = multiRA
        ? armarResultadosRA(
            lista,
            (calculado as { puntajePorRA?: Record<string, number> }).puntajePorRA ?? {},
          )
        : undefined;
      const anulacion = anulada
        ? anularNota({
            puntaje: calculado.puntajeTotal,
            aprobado: calculado.aprobado,
            resultadosRA: resultadosRA ?? null,
          })
        : null;
      const revision = anulacion?.revision ?? null;
      const resultado = {
        ...calculado,
        ...datosCurriculares(evaluacion),
        resultadosRA: (anulacion ? anulacion.resultadosRA : resultadosRA) ?? undefined,
        ...(anulacion && {
          revision,
          puntajeTotal: anulacion.puntaje,
          aprobado: anulacion.aprobado,
          puntajePorTema: undefined,
          puntajePorRA: anulacion.resultadosRA
            ? Object.fromEntries(anulacion.resultadosRA.map(({ codigo, puntaje }) => [codigo, puntaje]))
            : undefined,
        }),
      };

      // 3. Modo prueba del instructor: calcular pero NO guardar
      if (instructorPrueba) {
        // One finish per test start: a later test never reuses these questions
        await prisma.sesionEvaluacion.deleteMany({
          where: clavePrueba(instructorPrueba, evaluacionId),
        });

        return NextResponse.json({
          resultado,
          preguntasCompletas: preguntasEvaluadas.map(conClave),
          esPrueba: true,
          ...integridad,
          revision,
        });
      }

      // 4. Guardar en DB — fichaId requerido solo en modo normal
      if (!fichaId) {
        return NextResponse.json(
          { error: "Faltan datos de la evaluación (fichaId)" },
          { status: 400 },
        );
      }

      // Consume the session before creating the result: parallel submits of one
      // attempt delete zero rows. A single DELETE works without transactions.
      const { count: consumidas } = await prisma.sesionEvaluacion.deleteMany({
        where: { cedula, evaluacionId, fichaId, iniciadoEn: sesion!.iniciadoEn },
      });
      if (consumidas === 0) {
        return NextResponse.json({ error: MENSAJE_SIN_SESION }, { status: 409 });
      }

      let guardado = false;
      let clave: Awaited<ReturnType<typeof estadoClave>>;
      try {
        const asignacion = await prisma.asignacion.findUnique({
          where: { fichaId_evaluacionId: { fichaId, evaluacionId } },
          select: { codigoAcceso: true },
        });
        clave = await estadoClave(evaluacion, evaluacionId);
        // A3+B1 — Verificar límite de intentos y calcular intentoNumero server-side
        // One read gives both the used count and the next number: if two submits see
      // the same snapshot they pick the same number and the unique index rejects one.
      const previos = await prisma.resultado.findMany({
        where: { cedula, evaluacionId },
        select: { intento: true, esPrueba: true },
      });
      const intentosUsados = previos.filter((r) => !r.esPrueba).length;

      let intentosExtra = 0;
        const aprendizData = await prisma.aprendiz.findUnique({
          where: { cedula_fichaId: { cedula, fichaId } },
          select: { id: true },
        });
        if (aprendizData) {
          const { getIntentosExtra } = await import("@/lib/asignaciones-db");
          intentosExtra = await getIntentosExtra(aprendizData.id, evaluacionId);
        }

        const intentosPermitidos = (evaluacion.maxIntentos ?? 1) + intentosExtra;
        if (intentosUsados >= intentosPermitidos) {
          return NextResponse.json(
            { error: "Has agotado el número de intentos permitidos para esta evaluación." },
            { status: 403 },
          );
        }

        // B1 — intento calculado server-side (no confiar en el cliente)
      // Highest number + 1: deleted results leave gaps that a count would reuse
      const intento = Math.max(0, ...previos.map((r) => r.intento)) + 1;

        await prisma.resultado.create({
          data: {
            cedula,
            tipoDocumento: tipoDocumento ?? "CC",
            nombres: nombres ?? "",
            apellidos: apellidos ?? "",
            email: email ?? "",
            puntaje: resultado.puntajeTotal,
            aprobado: resultado.aprobado,
            preguntasCorrectas: resultado.preguntasCorrectas,
            totalPreguntas: resultado.totalPreguntas,
            tiempoUsado: tiempoUsadoFinal,
            respuestas: respuestas as Prisma.InputJsonValue,
            ...(resultado.resultadosRA && {
              resultadosRA: resultado.resultadosRA as unknown as Prisma.InputJsonValue,
            }),
            intento,
            esPrueba: false,
            ...integridad,
            revision,
            // Keep the original grade private; only the instructor can restore it.
            ...(anulacion && {
              antesDeAnular: anulacion.antesDeAnular as unknown as Prisma.InputJsonValue,
            }),
            ...(tieneCopia(presentadas) && {
              preguntasPresentadas: presentadas as unknown as Prisma.InputJsonValue,
            }),
            eventosAntiplagio: eventos.map((e) => ({
              evento: e.evento,
              registradoEn: e.registradoEn.toISOString(),
            })),
            evaluacionId,
            fichaId,
            codigoAcceso: asignacion?.codigoAcceso ?? null,
          },
        });
        guardado = true;
      } catch (dbErr: any) {
        if (dbErr?.code === "P2002") {
          return NextResponse.json(
            { error: "Ya existe un resultado para este intento. Intenta de nuevo." },
            { status: 409 },
          );
        }
        throw dbErr;
      } finally {
        if (!guardado) {
          // Fails only if the learner already started a new session: keep that one
          await prisma.sesionEvaluacion
            .create({
              data: {
                ...sesion!,
                preguntasPresentadas: sesion!.preguntasPresentadas as Prisma.InputJsonValue,
              },
            })
            .catch((e) => registrarError("No se pudo restaurar la sesión", e));
        }
      }

      // 5. Notificar por correo al instructor (fire-and-forget; nunca al aprendiz)
      void enviarCorreoResultado({
        evaluacionId,
        fichaId,
        cedula,
        tipoDocumento: tipoDocumento ?? "CC",
        nombres: nombres ?? "",
        apellidos: apellidos ?? "",
        email: email ?? "",
        tiempoUsado: tiempoUsadoFinal,
        incidencias: incidenciasServidor,
        anulada,
        resultado: {
          puntajeTotal: resultado.puntajeTotal,
          preguntasCorrectas: resultado.preguntasCorrectas,
          totalPreguntas: resultado.totalPreguntas,
          aprobado: resultado.aprobado,
          resultadosRA: resultado.resultadosRA,
        },
      });

      return NextResponse.json({
        ...revisionDe(resultado, preguntasEvaluadas, clave, presentadas),
        ...integridad,
        revision,
      });
    }

    // ═══ RAMA LEGACY (archivos JSON) ══════════════════════════════════════════
    let completadas: {
      cedula: string;
      fecha: string;
      puntaje: number;
      aprobado: boolean;
    }[] = [];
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
      return NextResponse.json(
        { error: "La evaluación ya fue presentada anteriormente." },
        { status: 403 },
      );
    }

    const idsRespondidos = Object.keys(respuestasUsuario);
    const preguntasEvaluadas = allQuestions.preguntas.filter((q) =>
      idsRespondidos.includes(q.id.toString()),
    );

    const totalEsperadoLegacy = Object.values(APP_CONFIG.distribucionPreguntas).reduce((a, b) => a + b, 0);
    const resultado = calcularPuntaje(preguntasEvaluadas, respuestasUsuario as any, APP_CONFIG.passingScorePercentage, totalEsperadoLegacy);

    const nuevoRegistro = {
      cedula,
      nombre: `${nombres} ${apellidos}`,
      fecha: new Date().toISOString(),
      puntaje: resultado.puntajeTotal,
      aprobado: resultado.aprobado,
    };

    completadas.push(nuevoRegistro);

    try {
      const dir = path.dirname(COMPLETED_EVALUATIONS_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(
        COMPLETED_EVALUATIONS_FILE,
        JSON.stringify(completadas, null, 2),
      );
    } catch (fsError) {
      registrarError("No se pudo guardar la evaluación en disco", fsError);
    }

    // The JSON mode has no closing: its answers are never published
    return NextResponse.json(
      revisionDe(resultado, preguntasEvaluadas, { disponible: false, desde: null }),
    );
  } catch (error) {
    registrarError("Error al finalizar evaluación", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 },
    );
  }
}
