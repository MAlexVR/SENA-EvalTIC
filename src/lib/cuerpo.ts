import { NextResponse } from "next/server";

export const demasiadoGrande = () =>
  NextResponse.json({ error: "La solicitud es demasiado grande." }, { status: 413 });

/**
 * Reads at most `maximo` bytes, whatever Content-Length says or if it is
 * missing. Null when the body is larger.
 */
export async function leerCuerpo(req: Request, maximo: number) {
  if (Number(req.headers.get("content-length")) > maximo) return null;
  const partes: Uint8Array[] = [];
  let total = 0;
  const lector = req.body?.getReader();
  while (lector) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > maximo) {
      void lector.cancel().catch(() => {});
      return null;
    }
    partes.push(value);
  }
  const todo = new Uint8Array(total);
  let posicion = 0;
  for (const parte of partes) {
    todo.set(parte, posicion);
    posicion += parte.length;
  }
  return todo;
}

/** Null when too large; `datos` is undefined when the body is not JSON. */
export async function leerJson(
  req: Request,
  maximo: number,
): Promise<{ datos: unknown } | null> {
  const cuerpo = await leerCuerpo(req, maximo);
  if (!cuerpo) return null;
  try {
    return { datos: JSON.parse(new TextDecoder().decode(cuerpo)) };
  } catch {
    return { datos: undefined };
  }
}
