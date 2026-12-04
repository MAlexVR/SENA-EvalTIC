import { NextRequest, NextResponse } from "next/server";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { Resend } from "resend";
import { safeDecrypt } from "@/lib/crypto";
import { getEffectiveDates } from "@/lib/effective-dates";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  mensaje: z.string().max(2000).optional(),
  evaluacionId: z.string().min(1).max(100),
});

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

function formatFechaEsCO(date: Date | null | undefined): string {
  if (!date) return "—";
  return `${date.getDate()} de ${MESES[date.getMonth()]} de ${date.getFullYear()}`;
}

function buildHtmlNotificacion(params: {
  nombres: string;
  evaluacionNombre: string;
  fichaNumero: string;
  fichaPrograma: string;
  fechaInicio: string;
  fechaFin: string;
  maxIntentos: number;
  mensaje?: string;
}): string {
  const { nombres, evaluacionNombre, fichaNumero, fichaPrograma,
    fechaInicio, fechaFin, maxIntentos, mensaje } = params;

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #00324D; padding: 20px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 22px;">Convocatoria de Evaluación</h1>
        <p style="color: #ffffff; margin: 5px 0 0 0; opacity: 0.8;">EvalTIC SENA</p>
      </div>
      <div style="padding: 24px; background-color: #fafafa;">
        <p style="font-size: 15px; color: #374151; margin-top: 0;">
          Hola <strong>${nombres}</strong>, tienes una evaluación disponible en el sistema EvalTIC del SENA.
        </p>

        <h2 style="color: #00324D; border-bottom: 2px solid #39A900; padding-bottom: 5px; font-size: 15px;">Información de la evaluación</h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tbody>
            <tr><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6; color: #6b7280; width: 45%;">Evaluación</td><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6; font-weight: 500;">${evaluacionNombre}</td></tr>
            <tr><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6; color: #6b7280;">Ficha</td><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6;">${fichaNumero} — ${fichaPrograma}</td></tr>
            <tr><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6; color: #6b7280;">Disponible desde</td><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6;">${fechaInicio}</td></tr>
            <tr><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6; color: #6b7280;">Disponible hasta</td><td style="padding: 7px 0; border-bottom: 1px solid #f3f4f6;">${fechaFin}</td></tr>
            <tr><td style="padding: 7px 0; color: #6b7280;">Intentos disponibles</td><td style="padding: 7px 0;">${maxIntentos}</td></tr>
          </tbody>
        </table>

        <div style="margin-top: 20px; padding: 14px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 14px; color: #166534;">
          <strong>¿Cómo presentar la evaluación?</strong><br/>
          Ingresa a la plataforma EvalTIC con tu número de cédula cuando el período esté activo.
          Asegúrate de tener buena conexión a internet y evita cambiar de pestaña durante la prueba.
        </div>

        ${mensaje ? `
        <div style="margin-top: 16px; padding: 14px; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; font-size: 14px; color: #1e40af;">
          <strong>Mensaje de tu instructor:</strong><br/>
          ${mensaje}
        </div>
        ` : ""}

        <p style="margin-top: 24px; font-size: 13px; color: #9ca3af; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 15px;">
          Este es un correo automático generado por el sistema EvalTIC del SENA. No respondas a este correo.
        </p>
      </div>
    </div>
  `;
}

export async function POST(req: NextRequest, { params }: Params) {
  const session = await requireInstructor();
  const { id: fichaId } = await params;

  // 1. Parsear body
  const rawBody = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { mensaje, evaluacionId } = parsed.data;

  // 2. Verificar que la ficha pertenece al instructor y tiene esa evaluación asignada
  const asignacion = await prisma.asignacion.findFirst({
    where: { fichaId, evaluacionId, ficha: { instructorId: session.user.instructorId } },
    select: {
      fechaInicio: true,
      fechaFin: true,
      ficha: { select: { numero: true, programa: true } },
      evaluacion: {
        select: {
          nombre: true,
          maxIntentos: true,
          fechaInicio: true,
          fechaFin: true,
          instructor: {
            select: {
              email: true,
              resendApiKey: true,
            },
          },
        },
      },
    },
  });

  if (!asignacion) {
    return NextResponse.json({ error: "Asignación no encontrada" }, { status: 404 });
  }
  const ficha = { ...asignacion.ficha, evaluacion: asignacion.evaluacion };

  const { resendApiKey } = ficha.evaluacion.instructor;
  if (!resendApiKey) {
    return NextResponse.json(
      { error: "El instructor no tiene una API key de Resend configurada" },
      { status: 422 },
    );
  }

  // 3. Obtener aprendices con emailPersonal
  const aprendices = await prisma.aprendiz.findMany({
    where: { fichaId },
    select: { nombres: true, apellidos: true, emailPersonal: true },
  });

  const conEmail = aprendices.filter((a) => a.emailPersonal);
  const sinEmail = aprendices.length - conEmail.length;

  if (conEmail.length === 0) {
    return NextResponse.json({ enviados: 0, sinEmail });
  }

  // 4. Preparar datos de envío
  const senderConfig = await prisma.appConfig.findUnique({
    where: { clave: "senderEmail" },
  });
  const senderEmail = senderConfig?.valor ?? "EvalTIC SENA <onboarding@resend.dev>";
  const apiKey = safeDecrypt(resendApiKey);
  const resend = new Resend(apiKey);

  // Usar fechas de la asignación si existen, si no las de la evaluación
  const efectivas = getEffectiveDates(asignacion, asignacion.evaluacion);
  const fechaInicio = formatFechaEsCO(efectivas.fechaInicio);
  const fechaFin    = formatFechaEsCO(efectivas.fechaFin);

  // 5. Enviar emails uno a uno (Neon HTTP no soporta transacciones, los envíos son independientes)
  let enviados = 0;
  for (const aprendiz of conEmail) {
    const html = buildHtmlNotificacion({
      nombres:         aprendiz.nombres,
      evaluacionNombre: ficha.evaluacion.nombre,
      fichaNumero:     ficha.numero,
      fichaPrograma:   ficha.programa,
      fechaInicio,
      fechaFin,
      maxIntentos:     ficha.evaluacion.maxIntentos,
      mensaje,
    });

    try {
      const { error } = await resend.emails.send({
        from: senderEmail,
        to: [aprendiz.emailPersonal!],
        subject: `Evaluación disponible: ${ficha.evaluacion.nombre} — Ficha ${ficha.numero}`,
        html,
      });
      if (!error) enviados++;
      else console.warn(`Resend error para ${aprendiz.emailPersonal}:`, error);
    } catch (err) {
      console.warn(`Fallo de envío para ${aprendiz.emailPersonal}:`, err);
    }
  }

  // Resumen al instructor (fire-and-forget)
  ;(async () => {
    try {
      const instructorEmail = ficha.evaluacion.instructor.email;
      const htmlResumen = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
          <div style="background-color:#00324D;padding:20px;text-align:center;">
            <h1 style="color:#ffffff;margin:0;font-size:20px;">Resumen de notificación</h1>
            <p style="color:#ffffff;margin:5px 0 0 0;opacity:0.8;">EvalTIC SENA</p>
          </div>
          <div style="padding:24px;background-color:#fafafa;">
            <p style="font-size:15px;color:#374151;margin-top:0;">
              La convocatoria de evaluación fue enviada a los aprendices de la ficha <strong>${ficha.numero}</strong>.
            </p>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <tbody>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;width:50%;">Evaluación</td><td style="padding:7px 0;border-bottom:1px solid #f3f4f6;font-weight:500;">${ficha.evaluacion.nombre}</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">Ficha</td><td style="padding:7px 0;border-bottom:1px solid #f3f4f6;">${ficha.numero} — ${ficha.programa}</td></tr>
                <tr><td style="padding:7px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">Correos enviados</td><td style="padding:7px 0;border-bottom:1px solid #f3f4f6;">${enviados}</td></tr>
                <tr><td style="padding:7px 0;color:#6b7280;">Sin correo registrado</td><td style="padding:7px 0;">${sinEmail}</td></tr>
              </tbody>
            </table>
            ${mensaje ? `
            <div style="margin-top:16px;padding:14px;background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;font-size:14px;color:#166534;">
              <strong>Mensaje enviado a los aprendices:</strong><br/>${mensaje}
            </div>` : ""}
            <p style="margin-top:24px;font-size:13px;color:#9ca3af;text-align:center;border-top:1px solid #e5e7eb;padding-top:15px;">
              Este es un correo automático generado por el sistema EvalTIC del SENA.
            </p>
          </div>
        </div>
      `;
      await resend.emails.send({
        from: senderEmail,
        to: [instructorEmail],
        subject: `Notificación enviada — Ficha ${ficha.numero} — ${ficha.evaluacion.nombre}`,
        html: htmlResumen,
      });
    } catch (err) {
      console.warn("Error al enviar resumen al instructor:", err);
    }
  })();

  return NextResponse.json({ enviados, sinEmail });
}
