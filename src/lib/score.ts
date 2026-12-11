import { aciertaEspacio } from "@/lib/detalle-respuesta";
import type { EstadoRevision } from "@/lib/revision";
import { RespuestaAprendiz } from "@/stores/evaluacion-store";

export interface EvaluacionResultado {
  puntajeTotal: number;
  preguntasCorrectas: number;       // crédito completo (1.0)
  preguntasIncorrectas: number;     // crédito 0
  preguntasParciales: number;       // crédito entre 0 y 1 (nuevo)
  totalPreguntas: number;
  aprobado: boolean;
  puntajePorTema?: Record<string, number>;
  puntajePorRA?: Record<string, number>;
  // Set only for multi-RA attempts
  resultadosRA?: { codigo: string; nombre: string; puntaje: number; aprobado: boolean }[];
  competencia?: { codigo: string; nombre: string };
  // Every RA of the evaluation, single-RA ones included
  aprendizajes?: { codigo: string; nombre: string }[];
  // Antiplagio review state of a stored or just finished attempt
  revision?: EstadoRevision | null;
  // Present while the evaluation is open: no answers or verdicts per question.
  // `desde` is when it closes, if it has an end date
  claveOculta?: { desde: string | null; sinDetalleRA?: boolean };
  // A stored report rebuilt without the questions the learner saw
  detalleDelBancoActual?: boolean;
}

// Minimum score required in every RA when an evaluation covers several.
export const PUNTAJE_MINIMO_RA = 60;

// -------------------------------------------------------------------------
// Crédito por pregunta (0..1)
// - seleccion_unica: todo o nada
// - seleccion_multiple: correctas_seleccionadas / total_correctas (leniente)
// - emparejamiento: pares_correctos / total_pares (leniente)
// -------------------------------------------------------------------------
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function calcularCreditoPregunta(
  pregunta: any,
  respuestaApp: RespuestaAprendiz | undefined,
): number {
  if (!respuestaApp) return 0;

  if (pregunta.tipo === "seleccion_unica") {
    const correctas: string[] = pregunta.respuestaCorrecta ?? [];
    const seleccionadas = respuestaApp.respuestaIds ?? [];
    const sorted = (a: string[]) => [...a].sort();
    const eq =
      sorted(seleccionadas).join(",") === sorted(correctas).join(",");
    return eq ? 1 : 0;
  }

  if (pregunta.tipo === "seleccion_multiple") {
    const correctas: string[] = pregunta.respuestaCorrecta ?? [];
    if (correctas.length === 0) return 0;
    const seleccionadas = [...new Set(respuestaApp.respuestaIds ?? [])];
    const aciertos = seleccionadas.filter((id) => correctas.includes(id)).length;
    return aciertos / correctas.length;
  }

  if (pregunta.tipo === "emparejamiento") {
    const pares: { izquierda: string; derecha: string }[] = pregunta.pares ?? [];
    if (pares.length === 0) return 0;
    const emparej = respuestaApp.emparejamientos ?? {};
    const aciertos = pares.filter(
      (par) => (emparej[par.izquierda] ?? "") === par.derecha,
    ).length;
    return aciertos / pares.length;
  }

  if (pregunta.tipo === "verdadero_falso") {
    const correctas: string[] = pregunta.respuestaCorrecta ?? [];
    const seleccionadas = respuestaApp.respuestaIds ?? [];
    return seleccionadas[0] === correctas[0] ? 1 : 0;
  }

  if (pregunta.tipo === "numerica") {
    const valorNumerico = respuestaApp.valorNumerico;
    // No answer or non-numeric value → 0
    if (valorNumerico === undefined || valorNumerico === null) return 0;
    const respuestaCorrecta: number = pregunta.respuestaCorrecta ?? 0;
    const tolerancia: number = pregunta.tolerancia ?? 0;
    // tolerancia=0 → exact match (diff must be exactly 0)
    // The slack absorbs binary rounding: |3.1 - 3| is 0.10000000000000009
    const holgura = 1e-9 * Math.max(1, Math.abs(respuestaCorrecta));
    return Math.abs(valorNumerico - respuestaCorrecta) <= tolerancia + holgura ? 1 : 0;
  }

  if (pregunta.tipo === "ordenamiento") {
    const respuestaCorrecta: string[] = pregunta.respuestaCorrecta ?? [];
    const studentOrder: string[] = respuestaApp.ordenamiento ?? [];
    if (respuestaCorrecta.length === 0) return 0;
    let aciertos = 0;
    for (let i = 0; i < respuestaCorrecta.length; i++) {
      if (studentOrder[i] === respuestaCorrecta[i]) aciertos++;
    }
    return aciertos / respuestaCorrecta.length;
  }

  if (pregunta.tipo === "completar") {
    const segmentos: any[] = pregunta.segmentos ?? [];
    const espacios = segmentos.filter((s: any) => s.tipo === "espacio");
    if (espacios.length === 0) return 0;
    const respuestaEspacios: Record<string, string> = respuestaApp.espacios ?? {};
    const correctos = espacios.filter((e: any) =>
      aciertaEspacio(e, respuestaEspacios[e.id] ?? ""),
    ).length;
    return correctos / espacios.length;
  }

  if (pregunta.tipo === "hotspot") {
    const zona = pregunta.zonaCorrecta;
    if (!zona) return 0;
    const click = respuestaApp.hotspotClick;
    if (!click) return 0;
    const dx = click.x - zona.cx;
    const dy = click.y - zona.cy;
    return Math.sqrt(dx * dx + dy * dy) <= zona.radio ? 1 : 0;
  }

  if (pregunta.tipo === "clasificacion") {
    const correctMap: Record<string, string[]> = pregunta.respuestaCorrecta ?? {};
    const studentMap: Record<string, string[]> = respuestaApp.clasificacion ?? {};
    // Build element → correct category mapping
    const elementoACategoria: Record<string, string> = {};
    for (const [catId, elementos] of Object.entries(correctMap)) {
      for (const elemId of (elementos as string[])) {
        elementoACategoria[elemId] = catId;
      }
    }
    const totalElementos = Object.keys(elementoACategoria).length;
    if (totalElementos === 0) return 0;
    let correctos = 0;
    // Check student's classification
    for (const [catId, elementos] of Object.entries(studentMap)) {
      for (const elemId of new Set(elementos as string[])) {
        if (elementoACategoria[elemId] === catId) correctos++;
      }
    }
    return correctos / totalElementos;
  }

  console.warn(`[score] Tipo de pregunta desconocido: ${pregunta.tipo}`);
  return 0;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function calcularPuntaje(
  preguntas: any[],
  respuestasUsuario: Record<string, RespuestaAprendiz>,
  scoreParaAprobar: number,
  totalEsperado?: number,
  esperadasPorRA?: Record<string, number>,
): EvaluacionResultado {
  let sumaCreditos = 0;
  let preguntasCompletas = 0;
  let preguntasParciales = 0;

  const puntajePorTema: Record<string, { creditos: number; total: number }> =
    {};

  preguntas.forEach((pregunta) => {
    const tema = pregunta.tema || "General";
    if (!puntajePorTema[tema]) {
      puntajePorTema[tema] = { creditos: 0, total: 0 };
    }
    puntajePorTema[tema].total += 1;

    const respuestaApp = respuestasUsuario[String(pregunta.id)];
    const credito = calcularCreditoPregunta(pregunta, respuestaApp);

    sumaCreditos += credito;
    puntajePorTema[tema].creditos += credito;

    if (credito === 1) preguntasCompletas += 1;
    else if (credito > 0) preguntasParciales += 1;
  });

  // Usar totalEsperado como denominador para que preguntas no respondidas
  // cuenten como 0, en vez de ignorarse y elevar artificialmente el puntaje.
  const total = totalEsperado ?? preguntas.length;
  const puntajeBase100 = total > 0 ? (sumaCreditos / total) * 100 : 0;

  // With several RA, passing depends on each RA instead of the global score.
  let puntajePorRA: Record<string, number> | undefined;
  if (esperadasPorRA && Object.keys(esperadasPorRA).length > 1) {
    puntajePorRA = {};
    for (const [codigoRA, esperadas] of Object.entries(esperadasPorRA)) {
      const creditos = preguntas
        .filter((p) => p.codigoRA === codigoRA)
        .reduce((s, p) => s + calcularCreditoPregunta(p, respuestasUsuario[String(p.id)]), 0);
      const puntaje = esperadas > 0 ? (creditos / esperadas) * 100 : 0;
      puntajePorRA[codigoRA] = parseFloat(puntaje.toFixed(2));
    }
  }
  const aprobado = puntajePorRA
    ? Object.values(puntajePorRA).every((p) => p >= PUNTAJE_MINIMO_RA)
    : puntajeBase100 >= scoreParaAprobar;

  const temasResult: Record<string, number> = {};
  Object.keys(puntajePorTema).forEach((t) => {
    const stats = puntajePorTema[t];
    temasResult[t] =
      stats.total > 0 ? (stats.creditos / stats.total) * 100 : 0;
  });

  const incorrectas = total - preguntasCompletas - preguntasParciales;

  return {
    puntajeTotal: parseFloat(puntajeBase100.toFixed(2)),
    preguntasCorrectas: preguntasCompletas,
    preguntasParciales,
    preguntasIncorrectas: incorrectas,
    totalPreguntas: total,
    aprobado,
    puntajePorTema: temasResult,
    puntajePorRA,
  };
}
