/** Public re-download of a report, from the browser. */
import { generatePDF, savePdf } from "@/lib/pdf-generator";
import type { EvaluacionResultado } from "@/lib/score";

export async function descargarInforme(id: string, cedula: string, codigo: string) {
  const res = await fetch(`/api/evaluacion/pdf-resultado/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cedula, codigo }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "No se pudo descargar el informe.");
  const { resultado, ficha, preguntas, umbralAntiplagio } = data;

  // The stored score is the authoritative one: it is not recalculated here
  const evaluacion: EvaluacionResultado = {
    puntajeTotal: resultado.puntaje,
    aprobado: resultado.aprobado,
    preguntasCorrectas: resultado.preguntasCorrectas,
    preguntasIncorrectas: resultado.totalPreguntas - resultado.preguntasCorrectas,
    preguntasParciales: 0,
    totalPreguntas: resultado.totalPreguntas,
    puntajePorTema: {},
    resultadosRA: resultado.resultadosRA,
    revision: resultado.revision,
    claveOculta: resultado.claveOculta,
    detalleDelBancoActual: resultado.detalleDelBancoActual,
    competencia: resultado.competencia,
    aprendizajes: resultado.aprendizajes,
  };

  const bytes = await generatePDF(
    {
      nombres: resultado.nombres,
      apellidos: resultado.apellidos,
      tipoDocumento: resultado.tipoDocumento,
      numeroDocumento: resultado.cedula,
      correo: resultado.email ?? "",
      ficha: ficha.numero,
      programaFormacion: ficha.programa,
    },
    evaluacion,
    resultado.tiempoUsado,
    preguntas,
    resultado.respuestas,
    resultado.incidenciasAntiplagio,
    umbralAntiplagio,
  );
  savePdf(
    bytes,
    `Evaluacion_${resultado.nombres.replace(/\s+/g, "")}_${resultado.cedula}_I${resultado.intento}.pdf`,
  );
}
