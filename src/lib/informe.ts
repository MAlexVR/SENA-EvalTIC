import type { EvaluacionResultado } from "@/lib/score";

interface ValoresGuardados {
  puntaje: number;
  aprobado: boolean;
  preguntasCorrectas: number;
  totalPreguntas: number;
}

// Stored values are authoritative: recalculating from answered questions
// alone ignores the unanswered ones and can raise the score.
export function conValoresGuardados(
  recalculado: EvaluacionResultado,
  guardado: ValoresGuardados,
): EvaluacionResultado {
  return {
    ...recalculado,
    puntajeTotal: guardado.puntaje,
    aprobado: guardado.aprobado,
    preguntasCorrectas: guardado.preguntasCorrectas,
    totalPreguntas: guardado.totalPreguntas,
    preguntasIncorrectas: Math.max(
      0,
      guardado.totalPreguntas - guardado.preguntasCorrectas - recalculado.preguntasParciales,
    ),
  };
}
