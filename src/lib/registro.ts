/**
 * Logs what is needed to find a failure. Messages are left out: database and
 * mail errors quote the values they were given, which are people's data.
 */
export function registrarError(contexto: string, error: unknown) {
  const e = (error ?? {}) as { name?: unknown; code?: unknown; stack?: unknown; message?: unknown };
  // Only stack frames: the first lines of a stack repeat the message
  const pila =
    typeof e.stack === "string"
      ? e.stack
          .slice(typeof e.message === "string" ? e.stack.indexOf(e.message) + e.message.length : 0)
          .split("\n")
          .filter((l) => /^\s+at /.test(l))
          .slice(0, 8)
          .join("\n")
      : "";
  const tipo = typeof e.name === "string" ? e.name : typeof error;
  const codigo = typeof e.code === "string" ? ` ${e.code}` : "";
  console.error(`${contexto}: ${tipo}${codigo}${pila && `\n${pila}`}`);
}
