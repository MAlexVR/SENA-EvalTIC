/** Textos de revisión compartidos por la pantalla de resultados y el PDF. */
import type { RespuestaAprendiz } from "@/stores/evaluacion-store";

/** Accepts "3,5" or "3.5". No thousands separators: "1.000,5" is rejected. */
export function leerDecimal(texto: string): number | undefined {
  const t = texto.trim().replace(",", ".");
  return /^-?(\d+(\.\d+)?|\.\d+)$/.test(t) ? Number(t) : undefined;
}

export function textoDecimal(n: number): string {
  // Rounding hides binary noise such as 3.1000000000000005
  return String(Number(n.toFixed(10))).replace(".", ",");
}

export function rangoAceptado(valor: number, tolerancia = 0, unidad = ""): string {
  const u = unidad ? ` ${unidad}` : "";
  if (!tolerancia) return `${textoDecimal(valor)}${u} (valor exacto)`;
  return `${textoDecimal(valor)}${u} (se acepta de ${textoDecimal(valor - tolerancia)} a ${textoDecimal(valor + tolerancia)}${u})`;
}

const normal = (s: unknown) => String(s ?? "").trim().toLowerCase();

export interface Espacio {
  id: string;
  respuestaCorrecta?: string;
  respuestasAlternativas?: string[];
}

/** Whether a blank is right: same rule for grading and for the review. */
export function aciertaEspacio(espacio: Espacio, respuesta: string): boolean {
  const dada = normal(respuesta);
  if (!dada) return false;
  return [espacio.respuestaCorrecta, ...(espacio.respuestasAlternativas ?? [])]
    .map(normal)
    .includes(dada);
}

export function espaciosCompletar(
  pregunta: { segmentos?: unknown },
  respuesta: RespuestaAprendiz | undefined,
) {
  const segmentos = (pregunta.segmentos ?? []) as (Espacio & { tipo: string })[];
  return segmentos
    .filter((s) => s.tipo === "espacio")
    .map((s) => {
      const dada = respuesta?.espacios?.[s.id] ?? "";
      return {
        id: s.id,
        respuesta: dada,
        correcta: s.respuestaCorrecta ?? "",
        ok: aciertaEspacio(s, dada),
      };
    });
}

export function textosHotspot(
  pregunta: { zonaCorrecta?: { cx: number; cy: number; radio: number } },
  respuesta: RespuestaAprendiz | undefined,
) {
  const clic = respuesta?.hotspotClick;
  const z = pregunta.zonaCorrecta;
  return {
    marcada: clic
      ? `Punto marcado en (${textoDecimal(clic.x)} %, ${textoDecimal(clic.y)} %)`
      : "Sin respuesta",
    esperada: z
      ? `Zona con centro en (${textoDecimal(z.cx)} %, ${textoDecimal(z.cy)} %) y radio ${textoDecimal(z.radio)} %`
      : "",
  };
}
