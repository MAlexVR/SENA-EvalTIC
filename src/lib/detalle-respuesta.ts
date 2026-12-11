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

export const AVISO_DETALLE_RA =
  "Se aprueba con 60% o más en cada resultado de aprendizaje; ese detalle se publica al cierre.";

/** When the answers appear, and how to get them. */
export function avisoClave(desde: string | null, sinDetalleRA = false) {
  const cuando = desde
    ? ` (no antes del ${new Date(desde).toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short" })})`
    : "";
  const porRA = sinDetalleRA ? ` ${AVISO_DETALLE_RA}` : "";
  return `Las respuestas correctas y la retroalimentación se publican cuando se cierre la evaluación para todas las fichas que la tienen asignada y nadie la esté presentando${cuando}. Después, descarga de nuevo tu informe en la portada, en «Descargar el informe de una evaluación», con el código actual de la sesión (pídeselo a tu instructor).${porRA}`;
}

/** What the learner answered, from a question that carries no answers. */
export function textoSinClave(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  q: any,
  r: RespuestaAprendiz | undefined,
): string {
  if (!r) return "No respondida";
  type Item = { id: string | number; texto?: string; etiqueta?: string };
  const items: Item[] = [...(q.opciones ?? []), ...(q.elementos ?? []), ...(q.categorias ?? [])];
  const nombres = new Map(items.map((i) => [String(i.id), i.texto ?? i.etiqueta ?? ""]));
  const nombre = (id: unknown) => nombres.get(String(id)) ?? String(id);
  const lista = (v: string[]) => v.map(nombre).join("; ");

  switch (q.tipo) {
    case "verdadero_falso":
      return r.respuestaIds?.[0] === "verdadero" ? "Verdadero" : r.respuestaIds?.[0] === "falso" ? "Falso" : "Sin respuesta";
    case "numerica":
      return r.valorNumerico == null ? "Sin respuesta" : `${textoDecimal(r.valorNumerico)}${q.unidad ? ` ${q.unidad}` : ""}`;
    case "ordenamiento":
      return (r.ordenamiento ?? []).map((id, i) => `${i + 1}. ${nombre(id)}`).join("; ") || "Sin respuesta";
    case "clasificacion":
      return (
        Object.entries(r.clasificacion ?? {})
          .map(([cat, ids]) => `${nombre(cat)}: ${ids.map(nombre).join(", ")}`)
          .join("; ") || "Sin respuesta"
      );
    case "emparejamiento":
      return Object.entries(r.emparejamientos ?? {}).map(([a, b]) => `${a} → ${b}`).join("; ") || "Sin respuesta";
    case "completar":
      return (
        espaciosCompletar(q, r)
          .map((e, i) => `Espacio ${i + 1}: ${e.respuesta || "—"}`)
          .join("; ") || "Sin respuesta"
      );
    case "hotspot":
      return textosHotspot({}, r).marcada;
    default:
      return lista(r.respuestaIds ?? []) || "Ninguna selección";
  }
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
