/** Reglas de integridad compartidas por las rutas y la pantalla de evaluación. */

export const MARGEN_SEGUNDOS = 30;
// Submitting: each try is given up early enough to send again inside the margin
export const ESPERA_ENVIO_MS = 10_000;
export const INTENTOS_ENVIO = 2;
/** blur, visibilitychange y fullscreenchange de una misma salida llegan casi juntos. */
export const VENTANA_INTERRUPCION_MS = 1000;

export const EVENTOS_ANTIPLAGIO = [
  "blur",
  "visibilitychange",
  "fullscreen_exit",
  "printscreen",
  "copy",
  "print",
] as const;

export type EventoAntiplagio = (typeof EVENTOS_ANTIPLAGIO)[number];

export const ETIQUETA_EVENTO: Record<string, string> = {
  blur: "Salió de la ventana",
  visibilitychange: "Cambió de pestaña o minimizó",
  fullscreen_exit: "Salió de pantalla completa",
  printscreen: "Presionó Impr Pant",
  copy: "Intentó copiar",
  print: "Intentó imprimir",
};

export function intentoActivo<T extends { expiradoEn: Date }>(
  sesion: T | null | undefined,
  ahora: Date = new Date(),
): sesion is T {
  return !!sesion && sesion.expiradoEn > ahora;
}

export function segundosRestantes(expiradoEn: Date, ahora: Date = new Date()): number {
  const ms = expiradoEn.getTime() - ahora.getTime();
  return Math.max(1, Math.round(ms / 1000) - MARGEN_SEGUNDOS);
}

export function enmascararDocumento(tipo: string, numero: string): string {
  return `${tipo} ••••${numero.slice(Math.max(numero.length - 4, 1))}`;
}

/** An incident report the browser could not deliver, sent with the submission. */
export interface ReportePendiente {
  id: string;
  evento: EventoAntiplagio;
  /** Milliseconds between the exit and the submission: no client clock involved */
  hace: number;
}

export const MAX_PENDIENTES = 50;
export const idDeReporte = (id: string) => `c_${id}`;

/** A UUID v4. crypto.randomUUID is missing on plain-http origins. */
export function nuevoIdReporte(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Adds the pending reports to the stored ones: not the ones already delivered
 * and none from before the attempt. Each id is a different exit (the browser
 * groups the events of one exit), so arrival times never merge two of them.
 */
export function sumarPendientes(
  guardados: { id?: string; evento: string; registradoEn: Date }[],
  pendientes: ReportePendiente[],
  iniciadoEn: Date,
  ahora: Date = new Date(),
) {
  const todos = [...guardados];
  const ids = new Set(guardados.map((g) => g.id));
  for (const p of [...pendientes].sort((a, b) => b.hace - a.hace)) {
    const registradoEn = new Date(ahora.getTime() - p.hace);
    if (ids.has(idDeReporte(p.id)) || registradoEn < iniciadoEn) continue;
    ids.add(idDeReporte(p.id));
    todos.push({ id: idDeReporte(p.id), evento: p.evento, registradoEn });
  }
  return todos.sort((a, b) => a.registradoEn.getTime() - b.registradoEn.getTime());
}
