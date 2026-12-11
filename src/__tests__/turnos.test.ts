import { describe, it, expect } from "vitest";
import { crearTurnos } from "@/lib/turnos";

const pendiente = () => {
  let soltar!: () => void;
  const tarea = new Promise<void>((r) => (soltar = r));
  return { soltar, tarea: () => tarea };
};

describe("crearTurnos", () => {
  it("runs one at a time, queues a few and refuses the rest", async () => {
    const turnos = crearTurnos(1, 1);
    const primera = pendiente();
    let segundaEmpezo = false;
    const a = turnos(primera.tarea);
    const b = turnos(async () => void (segundaEmpezo = true));
    expect(turnos(async () => {})).toBeNull();
    expect(segundaEmpezo).toBe(false);
    primera.soltar();
    await Promise.all([a, b]);
    expect(segundaEmpezo).toBe(true);
    expect(turnos(async () => 1)).not.toBeNull();
  });

  it("frees the turn when a task fails", async () => {
    const turnos = crearTurnos(1, 0);
    await expect(turnos(async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    await expect(turnos(async () => 2)).resolves.toBe(2);
  });
});
