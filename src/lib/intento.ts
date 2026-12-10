/** Questions of one attempt, frozen when it starts. */

// The bank is hand written JSON
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Pregunta = Record<string, any>;

export interface Presentada {
  id: string;
  codigoRA?: string | null;
  /** Full question with its answers: server only */
  pregunta?: Pregunta;
}

const unica = (banco: Pregunta[], v: Presentada) => {
  const iguales = banco.filter(
    (p) => String(p.id) === v.id && (p.codigoRA ?? null) === (v.codigoRA ?? null),
  );
  return iguales.length === 1 ? iguales[0] : null;
};

export function conInstantanea(
  presentadas: { id: string; codigoRA?: string | null }[],
  banco: Pregunta[],
): Presentada[] {
  return presentadas.map((p) => {
    const v = { id: p.id, codigoRA: p.codigoRA ?? null };
    const pregunta = unica(banco, v);
    return pregunta ? { ...v, pregunta } : v;
  });
}

/**
 * The questions as the learner saw them. Attempts stored without a copy fall
 * back to the bank; null when one of them can no longer be rebuilt.
 */
export function preguntasDelIntento(
  presentadas: Presentada[],
  banco: Pregunta[],
): Pregunta[] | null {
  const preguntas = presentadas.map((v) => v.pregunta ?? unica(banco, v));
  return preguntas.includes(null) ? null : (preguntas as Pregunta[]);
}

export const tieneCopia = (presentadas: Presentada[] | null | undefined) =>
  !!presentadas?.length && presentadas.every((p) => p.pregunta);
