import { shuffleArray } from "@/lib/shuffle";
import type { TipoPregunta } from "@/types/preguntas";

export function prepareQuestionsForClient(
  banco: any[],
  dist: Record<string, number>,
  aleatorizarOpciones: boolean,
  codigosRA: string[] = [],
): any[] {
  const tiposValidos = Object.keys(dist);
  const porTipo: Record<string, any[]> = {};
  for (const p of banco) {
    const t = p.tipo as string;
    if (tiposValidos.includes(t)) {
      if (!porTipo[t]) porTipo[t] = [];
      porTipo[t].push(p);
    }
  }

  const seleccionadas: any[] = [];
  const reservas = codigosRA.length > 1 ? reservarPorRA(porTipo, dist, codigosRA) : [];
  seleccionadas.push(...reservas);
  for (const [tipo, cantidad] of Object.entries(dist)) {
    if (!cantidad || cantidad <= 0) continue;
    const disponibles = (porTipo[tipo] ?? []).filter((p) => !reservas.includes(p));
    const shuffled = shuffleArray([...disponibles]);
    if (codigosRA.length < 2) {
      seleccionadas.push(...shuffled.slice(0, cantidad));
      continue;
    }
    // Each pick goes to the RA with the fewest questions so far, across types.
    const reservadas = reservas.filter((p) => p.tipo === tipo).length;
    for (let i = reservadas; i < cantidad && shuffled.length > 0; i++) {
      const conteo = (ra: string) => seleccionadas.filter((p) => p.codigoRA === ra).length;
      const porMenor = shuffleArray(codigosRA).sort((a, b) => conteo(a) - conteo(b));
      const ra = porMenor.find((c) => shuffled.some((p) => p.codigoRA === c));
      const indice = shuffled.findIndex((p) => p.codigoRA === ra);
      if (indice < 0) break;
      seleccionadas.push(...shuffled.splice(indice, 1));
    }
  }

  return shuffleArray(seleccionadas).map((p) => paraCliente(p, aleatorizarOpciones));
}

/**
 * The questions an attempt already presented, in the same order. Null when the
 * bank no longer matches them and a new sample is needed.
 */
export function prepararPreguntasPresentadas(
  banco: any[],
  presentadas: { id: string; codigoRA?: string | null }[],
  aleatorizarOpciones: boolean,
): any[] | null {
  const preguntas = presentadas.map((v) => {
    const iguales = banco.filter(
      (p) => String(p.id) === v.id && (p.codigoRA ?? null) === (v.codigoRA ?? null),
    );
    return iguales.length === 1 ? iguales[0] : null;
  });
  if (preguntas.length === 0 || preguntas.includes(null)) return null;
  return preguntas.map((p) => paraCliente(p, aleatorizarOpciones));
}

function paraCliente(p: any, aleatorizarOpciones: boolean): any {
  const pregunta = JSON.parse(JSON.stringify(p));
  if (!pregunta.enunciado && pregunta.texto) {
    pregunta.enunciado = pregunta.texto;
  }
  if (!pregunta.enunciado && pregunta.instruccion) {
    pregunta.enunciado = pregunta.instruccion;
  }
  pregunta.id = String(pregunta.id);
  if (aleatorizarOpciones && pregunta.opciones) {
    pregunta.opciones = shuffleArray([...pregunta.opciones]);
  }
  return sanitizarParaCliente(pregunta, p.tipo as TipoPregunta);
}

/**
 * One question per RA, assigning each RA to a type slot (augmenting paths), so
 * a random pick in one type never leaves an RA that only fits elsewhere uncovered.
 */
function reservarPorRA(
  porTipo: Record<string, any[]>,
  dist: Record<string, number>,
  codigosRA: string[],
): any[] {
  const asignadas: Record<string, string[]> = {};
  const ubicar = (ra: string, visitados: Set<string>): boolean => {
    for (const tipo of shuffleArray(Object.keys(dist))) {
      if (visitados.has(tipo) || !(dist[tipo] > 0)) continue;
      if (!porTipo[tipo]?.some((p) => p.codigoRA === ra)) continue;
      visitados.add(tipo);
      const ocupantes = (asignadas[tipo] ??= []);
      if (ocupantes.length < dist[tipo]) {
        ocupantes.push(ra);
        return true;
      }
      const i = ocupantes.findIndex((otra) => ubicar(otra, visitados));
      if (i >= 0) {
        ocupantes[i] = ra;
        return true;
      }
    }
    return false;
  };
  for (const ra of shuffleArray([...codigosRA])) ubicar(ra, new Set());

  return Object.entries(asignadas).flatMap(([tipo, ras]) =>
    ras.map((ra) => shuffleArray(porTipo[tipo].filter((p) => p.codigoRA === ra))[0]),
  );
}

export function sanitizarParaCliente(pregunta: any, tipo: TipoPregunta): any {
  const q = { ...pregunta };
  delete q.respuestaCorrecta;
  delete q.retroalimentacion;
  delete q.tolerancia;

  switch (tipo) {
    case "hotspot":
      delete q.zonaCorrecta;
      break;
    case "completar":
      if (Array.isArray(q.segmentos)) {
        q.segmentos = q.segmentos.map((s: any) => {
          if (s.tipo === "espacio") {
            const seg = { ...s };
            delete seg.respuestaCorrecta;
            delete seg.respuestasAlternativas;
            return seg;
          }
          return s;
        });
      }
      break;
    case "emparejamiento":
      if (Array.isArray(q.pares)) {
        const izquierdas = q.pares.map((p: any) => p.izquierda);
        const derechas = q.pares.map((p: any) => p.derecha);
        q.izquierdas = izquierdas;
        q.derechas = shuffleArray([...derechas]);
        delete q.pares;
      }
      break;
    case "ordenamiento":
      if (Array.isArray(q.elementos)) {
        q.elementos = shuffleArray([...q.elementos]);
      }
      break;
    case "clasificacion":
      if (Array.isArray(q.elementos)) {
        q.elementos = shuffleArray([...q.elementos]);
      }
      break;
  }
  return soloVisible(q);
}

// An allow list: a hand written bank may carry the answer under any other name
const CAMPOS = [
  "id", "tipo", "tema", "codigoRA", "enunciado", "texto", "instruccion", "unidad",
  "imagen", "imagenAlt", "opciones", "izquierdas", "derechas", "elementos",
  "categorias", "segmentos",
];
const SUBCAMPOS: Record<string, string[]> = {
  opciones: ["id", "texto"],
  elementos: ["id", "texto"],
  categorias: ["id", "etiqueta"],
  segmentos: ["tipo", "contenido", "id", "opciones"],
};

const elegir = (valor: any, campos: string[]) =>
  Object.fromEntries(Object.entries(valor).filter(([k]) => campos.includes(k)));

function soloVisible(pregunta: any): any {
  const q: any = elegir(pregunta, CAMPOS);
  for (const [campo, campos] of Object.entries(SUBCAMPOS)) {
    if (Array.isArray(q[campo])) {
      q[campo] = q[campo].map((v: any) =>
        v && typeof v === "object" ? elegir(v, campos) : v,
      );
    }
  }
  return q;
}
