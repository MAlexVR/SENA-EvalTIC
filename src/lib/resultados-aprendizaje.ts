/** Learning outcomes (RA) of an evaluation: the primary one plus an optional list. */
import { PUNTAJE_MINIMO_RA } from "@/lib/score";
import { fmtScore } from "@/lib/utils";

export interface ResultadoAprendizaje {
  codigo: string;
  nombre: string;
}

export interface ResultadoRA extends ResultadoAprendizaje {
  puntaje: number;
  aprobado: boolean;
}

interface EvaluacionConRA {
  codigoRA: string;
  resultadoAprendizaje: string;
  resultadosAprendizaje?: unknown;
}

/** Every RA of an evaluation, primary first. */
export function listaRA(evaluacion: EvaluacionConRA): ResultadoAprendizaje[] {
  const adicionales = Array.isArray(evaluacion.resultadosAprendizaje)
    ? (evaluacion.resultadosAprendizaje as ResultadoAprendizaje[])
    : [];
  return [
    { codigo: evaluacion.codigoRA, nombre: evaluacion.resultadoAprendizaje },
    ...adicionales,
  ];
}

/** Real competencia and RA of an evaluation, for screens and reports. */
export function datosCurriculares(
  evaluacion: EvaluacionConRA & { competencia: string; codigoCompetencia: string },
) {
  return {
    competencia: { codigo: evaluacion.codigoCompetencia, nombre: evaluacion.competencia },
    aprendizajes: listaRA(evaluacion),
  };
}

/** Per-RA scores stored on a result; empty for single-RA attempts. */
export function leerResultadosRA(valor: unknown): ResultadoRA[] {
  return Array.isArray(valor) ? (valor as ResultadoRA[]) : [];
}

export function textoResultadoRA({ puntaje, aprobado }: ResultadoRA): string {
  return `${fmtScore(puntaje)}% (${aprobado ? "Aprobado" : "No aprobado"})`;
}

export function textoResultadosRA(valor: unknown): string {
  return leerResultadosRA(valor)
    .map((ra) => `${ra.codigo}: ${textoResultadoRA(ra)}`)
    .join("; ");
}

export function validarRA(
  codigoPrincipal: string,
  adicionales: ResultadoAprendizaje[],
): string | null {
  const vistos = new Set([codigoPrincipal.trim()]);
  for (const { codigo, nombre } of adicionales) {
    if (!codigo.trim() || !nombre.trim()) {
      return "Cada resultado de aprendizaje adicional necesita código y nombre.";
    }
    if (vistos.has(codigo.trim())) {
      return `El código de resultado de aprendizaje ${codigo.trim()} está repetido.`;
    }
    vistos.add(codigo.trim());
  }
  return null;
}

/** Banks written by hand may use numbers or padded text for codigoRA. */
export function normalizarCodigosRA<T>(preguntas: T[]): T[] {
  return preguntas.map((pregunta) => {
    if (!pregunta || typeof pregunta !== "object" || !("codigoRA" in pregunta)) return pregunta;
    const { codigoRA, ...resto } = pregunta as Record<string, unknown>;
    const codigo = String(codigoRA ?? "").trim();
    return (codigo ? { ...resto, codigoRA: codigo } : resto) as T;
  });
}

/** Questions without RA are allowed (they are never presented); unknown codes are not. */
export function validarPreguntasRA(preguntas: unknown[], codigos: string[]): string | null {
  if (codigos.length < 2) return null;
  const normalizadas = normalizarCodigosRA(preguntas) as { codigoRA?: string }[];
  const indice = normalizadas.findIndex((p) => p?.codigoRA && !codigos.includes(p.codigoRA));
  if (indice < 0) return null;
  return `La pregunta ${indice + 1} usa el codigoRA "${normalizadas[indice].codigoRA}", que no pertenece a esta evaluación (${codigos.join(", ")}).`;
}

export function raSinCobertura(preguntas: { codigoRA?: string | null }[], codigos: string[]): string[] {
  return codigos.filter((codigo) => !preguntas.some((p) => p.codigoRA === codigo));
}

export function mensajeSinCobertura(faltantes: string[]): string {
  return `No es posible iniciar: el banco o la distribución de preguntas no cubre el resultado de aprendizaje ${faltantes.join(", ")}. Informa a tu instructor.`;
}

export function armarResultadosRA(
  lista: ResultadoAprendizaje[],
  puntajePorRA: Record<string, number>,
): ResultadoRA[] {
  return lista.map(({ codigo, nombre }) => {
    const puntaje = puntajePorRA[codigo] ?? 0;
    return { codigo, nombre, puntaje, aprobado: puntaje >= PUNTAJE_MINIMO_RA };
  });
}

/** SesionEvaluacion key of an instructor test attempt (no real ficha or learner). */
export function clavePrueba(instructorId: string, evaluacionId: string) {
  return { cedula: `prueba:${instructorId}`, evaluacionId, fichaId: "prueba" };
}
