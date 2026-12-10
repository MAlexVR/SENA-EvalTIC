/**
 * Correo de resultados al instructor — función interna del servidor.
 * Nunca se envían correos a los aprendices.
 * No exponer como endpoint público; llamar desde API routes autenticadas.
 */
import { Resend } from "resend";
import { prisma } from "@/lib/prisma";
import { safeDecrypt } from "@/lib/crypto";
import { textoResultadoRA, type ResultadoRA } from "@/lib/resultados-aprendizaje";
import { registrarError } from "@/lib/registro";

interface EnviarCorreoResultadoParams {
  evaluacionId: string;
  fichaId: string;
  cedula: string;
  tipoDocumento: string;
  nombres: string;
  apellidos: string;
  email: string;
  tiempoUsado: number;
  incidencias?: number;
  paraRevision?: boolean;
  resultado: {
    puntajeTotal: number;
    preguntasCorrectas: number;
    totalPreguntas: number;
    aprobado: boolean;
    resultadosRA?: ResultadoRA[];
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}

function tablaRA(resultadosRA?: ResultadoRA[]): string {
  if (!resultadosRA?.length) return "";
  const filas = resultadosRA
    .map(
      (ra) =>
        `<tr><td style="padding: 7px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(ra.codigo)} - ${escapeHtml(ra.nombre)}</td><td style="padding: 7px 0 7px 12px; border-bottom: 1px solid #e5e7eb; text-align: right; white-space: nowrap; font-weight: 600; color: ${ra.aprobado ? "#39A900" : "#EF4444"};">${textoResultadoRA(ra)}</td></tr>`,
    )
    .join("");
  return `
        <h2 style="color: #00324D; border-bottom: 2px solid #39A900; padding-bottom: 5px; font-size: 15px;">Resultados de Aprendizaje (mínimo 60% en cada uno)</h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 20px;"><tbody>${filas}</tbody></table>`;
}

// ── Template email al instructor ──────────────────────────────────────────────

function buildHtmlInstructor(params: {
  nombres: string;
  apellidos: string;
  tipoDocumento: string;
  cedula: string;
  email: string;
  fichaNumero: string;
  fichaPrograma: string;
  puntajeTotal: number;
  preguntasCorrectas: number;
  totalPreguntas: number;
  aprobado: boolean;
  tiempoUsado: number;
  resultadosRA?: ResultadoRA[];
  incidencias?: number;
  paraRevision?: boolean;
}): string {
  const { nombres, apellidos, tipoDocumento, cedula, email, fichaNumero, fichaPrograma,
    puntajeTotal, preguntasCorrectas, totalPreguntas, aprobado, tiempoUsado, resultadosRA, incidencias, paraRevision } = params;
  const estadoTexto = aprobado ? "APROBADO" : "NO APROBADO";
  const colorEstado = aprobado ? "#39A900" : "#EF4444";

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #00324D; padding: 20px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 24px;">Resultados de Evaluación</h1>
        <p style="color: #ffffff; margin: 5px 0 0 0; opacity: 0.8;">EvalTIC SENA</p>
      </div>
      <div style="padding: 20px; background-color: #fafafa;">
        <h2 style="color: #00324D; border-bottom: 2px solid #39A900; padding-bottom: 5px;">Datos del Aprendiz</h2>
        <table style="width: 100%; border-collapse: collapse;">
          <tbody>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Nombre:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(nombres)} ${escapeHtml(apellidos)}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Documento:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(tipoDocumento)} ${escapeHtml(cedula)}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Correo:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(email)}</td></tr>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Ficha:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(fichaNumero)}</td></tr>
            <tr><td style="padding: 8px 0;"><strong>Programa:</strong></td><td style="padding: 8px 0;">${escapeHtml(fichaPrograma)}</td></tr>
          </tbody>
        </table>
        <h2 style="color: #00324D; border-bottom: 2px solid #39A900; padding-bottom: 5px; margin-top: 30px;">Resultados</h2>
        <div style="text-align: center; margin: 20px 0; padding: 20px; background-color: #ffffff; border-radius: 8px; border: 1px solid #e5e7eb;">
          <div style="font-size: 48px; font-weight: bold; color: ${colorEstado};">${puntajeTotal}%</div>
          <div style="font-size: 18px; font-weight: bold; color: ${colorEstado}; margin-top: 5px;">${estadoTexto}</div>
        </div>
        ${paraRevision ? `<p style="margin: 0 0 20px; padding: 12px 14px; background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; color: #92400e; font-size: 14px;"><strong>Marcada para revisión:</strong> se registraron ${incidencias} incidencias. La nota es la normal; en Resultados puedes anularla o descartar la alerta.</p>` : ""}
        ${tablaRA(resultadosRA)}
        <table style="width: 100%; border-collapse: collapse;">
          <tbody>
            <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Aciertos:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${preguntasCorrectas} de ${totalPreguntas}</td></tr>
            <tr><td style="padding: 8px 0;"><strong>Tiempo Utilizado:</strong></td><td style="padding: 8px 0;">${formatTime(tiempoUsado)}</td></tr>
          </tbody>
        </table>
        <p style="margin-top: 30px; font-size: 14px; color: #6b7280; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 15px;">
          Este es un correo automático generado por el sistema EvalTIC del SENA.
        </p>
      </div>
    </div>
  `;
}

// ── enviarCorreoResultado ─────────────────────────────────────────────────────

export async function enviarCorreoResultado(
  params: EnviarCorreoResultadoParams,
): Promise<{ success: boolean; reason?: string }> {
  const {
    evaluacionId,
    fichaId,
    cedula,
    tipoDocumento,
    nombres,
    apellidos,
    email,
    tiempoUsado,
    resultado,
    incidencias,
    paraRevision,
  } = params;

  try {
    // Obtener config del instructor y la ficha en paralelo
    const [evaluacion, ficha] = await Promise.all([
      prisma.evaluacion.findUnique({
        where: { id: evaluacionId },
        select: {
          instructor: {
            select: {
              email: true,
              resendApiKey: true,
              emailNotificaciones: true,
            },
          },
        },
      }),
      prisma.ficha.findUnique({
        where: { id: fichaId },
        select: { numero: true, programa: true },
      }),
    ]);

    if (
      !evaluacion?.instructor.emailNotificaciones ||
      !evaluacion.instructor.resendApiKey
    ) {
      return { success: false, reason: "email_disabled" };
    }

    const { puntajeTotal, preguntasCorrectas, totalPreguntas, aprobado } = resultado;
    const fichaNumero = ficha?.numero ?? fichaId;
    const fichaPrograma = ficha?.programa ?? "";

    const senderConfig = await prisma.appConfig.findUnique({
      where: { clave: "senderEmail" },
    });
    const senderEmail = senderConfig?.valor ?? "EvalTIC SENA <onboarding@resend.dev>";

    const apiKey = safeDecrypt(evaluacion.instructor.resendApiKey);
    const resend = new Resend(apiKey);

    // ── Email al instructor ──
    const htmlInstructor = buildHtmlInstructor({
      nombres, apellidos, tipoDocumento, cedula, email,
      fichaNumero, fichaPrograma,
      puntajeTotal, preguntasCorrectas, totalPreguntas, aprobado, tiempoUsado,
      resultadosRA: resultado.resultadosRA,
      incidencias,
      paraRevision,
    });

    const { error: errInstructor } = await resend.emails.send({
      from: senderEmail,
      to: [evaluacion.instructor.email],
      subject: `${paraRevision ? "[Para revisión] " : ""}Resultados Evaluación - ${nombres} ${apellidos} - Ficha ${fichaNumero}`,
      html: htmlInstructor,
    });

    if (errInstructor) {
      registrarError("Resend error (instructor)", errInstructor);
      return { success: false, reason: "resend_error" };
    }

    return { success: true };
  } catch (err) {
    registrarError("enviarCorreoResultado error", err);
    return { success: false, reason: "internal_error" };
  }
}
