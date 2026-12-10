/** Banco de preguntas: validación, importación, búsqueda y cobertura. */
import { prepareQuestionsForClient } from "@/lib/question-preparation";
import { normalizarCodigosRA, raSinCobertura } from "@/lib/resultados-aprendizaje";
import { TIPO_LABELS, type TipoPregunta } from "@/types/preguntas";

// Banks are hand written JSON: every field is checked before it is trusted
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PreguntaBanco = Record<string, any>;

export const TIPOS = Object.keys(TIPO_LABELS) as TipoPregunta[];

export function textoPregunta(p: PreguntaBanco): string {
  return String(p.enunciado || p.texto || p.instruccion || "");
}

const lleno = (v: unknown) => typeof v === "string" && v.trim() !== "";
const lista = (v: unknown): PreguntaBanco[] => (Array.isArray(v) ? v : []);
const ids = (v: PreguntaBanco[]) => v.map((x) => String(x?.id ?? ""));
const repetidos = (v: string[]) => new Set(v).size !== v.length;

function validarElementos(v: PreguntaBanco[], nombre: string, campo: string): string | null {
  if (v.length < 2) return `Se requieren al menos 2 ${nombre}.`;
  if (v.some((x) => !lleno(x?.[campo]) || !lleno(String(x?.id ?? ""))))
    return `Todos los ${nombre} necesitan id y texto.`;
  if (repetidos(ids(v))) return `Hay ${nombre} con el mismo id.`;
  return null;
}

/** Motivo por el que una pregunta no se puede presentar o calificar, o null. */
export function validarPregunta(p: PreguntaBanco, codigosRA: string[] = []): string | null {
  if (!TIPOS.includes(p.tipo)) return `El tipo "${p.tipo ?? ""}" no existe.`;
  const mal = ["enunciado", "texto", "instruccion", "retroalimentacion"].find(
    (campo) => p[campo] !== undefined && p[campo] !== null && typeof p[campo] !== "string",
  );
  if (mal) return `El campo "${mal}" debe ser texto (entre comillas).`;
  if (!lleno(textoPregunta(p))) return "Falta el texto de la pregunta.";
  if (codigosRA.length > 1 && p.codigoRA && !codigosRA.includes(String(p.codigoRA)))
    return `El codigoRA "${p.codigoRA}" no pertenece a esta evaluación (${codigosRA.join(", ")}).`;

  const correcta = p.respuestaCorrecta;
  switch (p.tipo as TipoPregunta) {
    case "seleccion_unica":
    case "seleccion_multiple": {
      const opciones = lista(p.opciones);
      const error = validarElementos(opciones, "opciones", "texto");
      if (error) return error;
      const marcadas = (Array.isArray(correcta) ? correcta : [correcta]).filter(lleno) as string[];
      if (marcadas.length === 0) return "Falta marcar la respuesta correcta.";
      if (p.tipo === "seleccion_unica" && marcadas.length > 1)
        return "La selección única admite una sola respuesta correcta.";
      const perdida = marcadas.find((m) => !ids(opciones).includes(m));
      return perdida ? `La respuesta correcta "${perdida}" no existe entre las opciones.` : null;
    }
    case "verdadero_falso": {
      const valor = Array.isArray(correcta) ? correcta[0] : correcta;
      return valor === "verdadero" || valor === "falso"
        ? null
        : 'La respuesta correcta debe ser "verdadero" o "falso".';
    }
    case "emparejamiento": {
      const pares = lista(p.pares);
      if (pares.length < 2) return "Se requieren al menos 2 pares.";
      if (pares.some((x) => !lleno(x?.izquierda) || !lleno(x?.derecha)))
        return "Todos los pares deben tener texto en ambos lados.";
      return repetidos(pares.map((x) => x.izquierda))
        ? "Dos pares tienen el mismo concepto a la izquierda."
        : null;
    }
    case "numerica": {
      if (typeof correcta !== "number" || !Number.isFinite(correcta))
        return "La respuesta correcta debe ser un número.";
      const t = p.tolerancia ?? 0;
      return typeof t === "number" && t >= 0 ? null : "La tolerancia debe ser un número desde 0.";
    }
    case "ordenamiento": {
      const elementos = lista(p.elementos);
      const error = validarElementos(elementos, "elementos", "texto");
      if (error) return error;
      const orden = Array.isArray(correcta) ? correcta.map(String) : [];
      return orden.length === elementos.length &&
        !repetidos(orden) &&
        ids(elementos).every((id) => orden.includes(id))
        ? null
        : "El orden correcto debe incluir cada elemento una vez.";
    }
    case "completar": {
      const espacios = lista(p.segmentos).filter((s) => s?.tipo === "espacio");
      if (espacios.length === 0) return "Debe incluir al menos un espacio [[id]] en la oración.";
      if (repetidos(ids(espacios))) return "Hay espacios con el mismo id.";
      for (const e of espacios) {
        if (!lleno(e.respuestaCorrecta)) return `El espacio [[${e.id}]] no tiene respuesta correcta.`;
        const opciones = lista(e.opciones).map((o) => String(o).trim().toLowerCase());
        if (opciones.length && !opciones.includes(e.respuestaCorrecta.trim().toLowerCase()))
          return `La respuesta del espacio [[${e.id}]] no está entre sus opciones.`;
      }
      return null;
    }
    case "clasificacion": {
      const categorias = lista(p.categorias);
      const elementos = lista(p.elementos);
      const error =
        validarElementos(categorias, "categorías", "etiqueta") ??
        validarElementos(elementos, "elementos", "texto");
      if (error) return error;
      const grupos = (correcta ?? {}) as Record<string, string[]>;
      if (Object.keys(grupos).some((c) => !ids(categorias).includes(c)))
        return "La respuesta correcta usa una categoría que no existe.";
      const asignados = Object.values(grupos).flat();
      return !repetidos(asignados) && ids(elementos).every((id) => asignados.includes(id))
        ? null
        : "Cada elemento debe estar en una categoría de la respuesta correcta.";
    }
    case "hotspot": {
      if (!lleno(p.imagen)) return "Falta la imagen.";
      const z = p.zonaCorrecta;
      return z && [z.cx, z.cy, z.radio].every((n) => typeof n === "number")
        ? null
        : "Falta la zona correcta de la imagen.";
    }
  }
}

export interface ErrorImportacion {
  /** Posición en el archivo, desde 1 */
  numero: number;
  id: string | null;
  mensaje: string;
}

function idLibre(usados: Set<string>) {
  let n = usados.size + 1;
  while (usados.has(`q${n}`)) n++;
  return `q${n}`;
}

export function validarImportacion(entrada: unknown[], codigosRA: string[] = []) {
  const errores: ErrorImportacion[] = [];
  const usados = new Set<string>();
  const preguntas = normalizarCodigosRA(entrada).map((valor, i) => {
    if (!valor || typeof valor !== "object") {
      errores.push({ numero: i + 1, id: null, mensaje: "No es una pregunta (se esperaba un objeto)." });
      return {} as PreguntaBanco;
    }
    const p = valor as PreguntaBanco;
    const propio = p.id === undefined || p.id === null || p.id === "" ? null : String(p.id);
    const id = propio ?? idLibre(usados);
    const mensaje =
      propio && usados.has(propio)
        ? `El id "${propio}" está repetido en el archivo.`
        : validarPregunta(p, codigosRA);
    if (mensaje) errores.push({ numero: i + 1, id: propio, mensaje });
    usados.add(id);
    return propio ? p : { ...p, id };
  });
  return { preguntas, errores };
}

export type ModoImportacion = "agregar" | "reemplazar";

export function combinarBancos(
  actual: PreguntaBanco[],
  nuevas: PreguntaBanco[],
  modo: ModoImportacion,
): PreguntaBanco[] {
  if (modo === "reemplazar") return nuevas;
  const usados = new Set([...actual, ...nuevas].map((p) => String(p.id)));
  const delActual = new Set(actual.map((p) => String(p.id)));
  return [
    ...actual,
    ...nuevas.map((p) => {
      if (!delActual.has(String(p.id))) return p;
      const id = idLibre(usados);
      usados.add(id);
      return { ...p, id };
    }),
  ];
}

export interface FiltrosBanco {
  texto?: string;
  tipo?: string;
  tema?: string;
  /** codigoRA, o "sin" para las preguntas sin resultado de aprendizaje */
  ra?: string;
}

const plano = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function textoBuscable(p: PreguntaBanco): string {
  return plano(
    [
      textoPregunta(p),
      p.instruccion,
      ...lista(p.opciones).map((o) => o.texto),
      ...lista(p.pares).flatMap((o) => [o.izquierda, o.derecha]),
      ...lista(p.elementos).map((o) => o.texto),
      ...lista(p.categorias).map((o) => o.etiqueta),
      ...lista(p.segmentos).map((o) => o.contenido ?? o.respuestaCorrecta),
    ]
      .filter(Boolean)
      .join(" "),
  );
}

export function filtrarPreguntas<T extends PreguntaBanco>(preguntas: T[], f: FiltrosBanco): T[] {
  const buscado = plano(f.texto?.trim() ?? "");
  return preguntas.filter(
    (p) =>
      (!f.tipo || p.tipo === f.tipo) &&
      (!f.tema || p.tema === f.tema) &&
      (!f.ra || (f.ra === "sin" ? !p.codigoRA : p.codigoRA === f.ra)) &&
      (!buscado || textoBuscable(p).includes(buscado)),
  );
}

/**
 * Compares the bank with the distribution using the same selection the exam
 * uses, so "no se puede iniciar" here means exactly that for a learner.
 */
export function coberturaBanco(
  banco: PreguntaBanco[],
  distribucion: Record<string, number>,
  codigosRA: string[],
) {
  const multi = codigosRA.length > 1;
  const sirve = (p: PreguntaBanco) => !multi || codigosRA.includes(p.codigoRA);
  const pedidasDe = (tipo: string) => Math.max(0, Number(distribucion[tipo]) || 0);

  const tipos = TIPOS.map((tipo) => ({
    tipo,
    pedidas: pedidasDe(tipo),
    enBanco: banco.filter((p) => p.tipo === tipo).length,
    disponibles: banco.filter((p) => p.tipo === tipo && sirve(p)).length,
  }));
  const entregadas = tipos.reduce((s, t) => s + Math.min(t.pedidas, t.disponibles), 0);

  const ras = codigosRA.map((codigo) => {
    const propias = banco.filter((p) => p.codigoRA === codigo);
    return {
      codigo,
      enBanco: propias.length,
      utilizables: propias.filter((p) => pedidasDe(p.tipo) > 0).length,
    };
  });

  const avisos = tipos
    .filter((t) => t.pedidas > t.disponibles)
    .map(
      (t) =>
        `${TIPO_LABELS[t.tipo]}: pides ${t.pedidas} y el banco tiene ${t.disponibles}${multi ? " con resultado de aprendizaje" : ""}; cada aprendiz recibirá ${t.disponibles}.`,
    );

  const bloqueos: string[] = [];
  if (entregadas === 0) {
    bloqueos.push("La evaluación no entregaría ninguna pregunta: revisa el banco y las preguntas por tipo.");
  } else if (multi) {
    const elegidas = prepareQuestionsForClient(banco, distribucion, false, codigosRA);
    const faltan = raSinCobertura(elegidas, codigosRA);
    if (faltan.length > 0) {
      bloqueos.push(
        `Los aprendices no podrán iniciar: falta cubrir el resultado de aprendizaje ${faltan.join(", ")}. Agrega preguntas de ese resultado o pide más preguntas de los tipos donde las tiene.`,
      );
    }
  }

  return { tipos, ras, entregadas, avisos, bloqueos };
}

/** Stored question to editor shape: string id, `enunciado`, single answer as text. */
export function paraEditor(p: PreguntaBanco, indice: number): PreguntaBanco {
  const { texto, ...resto } = p;
  const editable: PreguntaBanco = {
    ...resto,
    id: p.id != null && p.id !== "" ? String(p.id) : `q${indice + 1}`,
    enunciado: p.enunciado ?? texto ?? "",
  };
  const rc = p.respuestaCorrecta;
  if (p.tipo === "seleccion_unica") editable.respuestaCorrecta = Array.isArray(rc) ? (rc[0] ?? "") : (rc ?? "");
  if (p.tipo === "seleccion_multiple" || p.tipo === "verdadero_falso")
    editable.respuestaCorrecta = Array.isArray(rc) ? rc : [rc].filter(Boolean);
  return editable;
}

/** The grader and the bank format expect the single answer as a list. */
export function paraGuardar(p: PreguntaBanco): PreguntaBanco {
  return p.tipo === "seleccion_unica" && !Array.isArray(p.respuestaCorrecta)
    ? { ...p, respuestaCorrecta: [p.respuestaCorrecta] }
    : p;
}
