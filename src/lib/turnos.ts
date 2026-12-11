/**
 * Bounds how many expensive tasks run at once. Returns null instead of queuing
 * without limit, so a flood cannot take the processor away from everyone else.
 */
export function crearTurnos(simultaneos: number, enEspera: number) {
  let activos = 0;
  const cola: (() => void)[] = [];

  return <T>(tarea: () => Promise<T>): Promise<T> | null => {
    if (activos >= simultaneos && cola.length >= enEspera) return null;
    const turno =
      activos < simultaneos ? (activos++, Promise.resolve()) : new Promise<void>((r) => cola.push(r));
    return turno.then(tarea).finally(() => {
      const siguiente = cola.shift();
      if (siguiente) siguiente();
      else activos--;
    });
  };
}
