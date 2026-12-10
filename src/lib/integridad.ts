/** Reglas de integridad compartidas por las rutas y la pantalla de evaluación. */

export const MARGEN_SEGUNDOS = 30;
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
