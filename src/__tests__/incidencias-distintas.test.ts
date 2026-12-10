import { describe, it, expect } from "vitest";
import { sumarPendientes, idDeReporte } from "@/lib/integridad";

const inicio = new Date("2026-12-10T10:00:00Z");
const ahora = new Date("2026-12-10T10:10:00Z");

describe("distinct exits are never merged by time", () => {
  it("keeps a pending report that lands next to a delayed delivered one", () => {
    const guardados = [{ id: idDeReporte("a"), evento: "blur", registradoEn: new Date(ahora.getTime() - 5000) }];
    const total = sumarPendientes(guardados, [{ id: "b", evento: "blur", hace: 5200 }], inicio, ahora);
    expect(total).toHaveLength(2);
  });

  it("counts a repeated pending id once", () => {
    const p = { id: "b", evento: "blur" as const, hace: 5000 };
    expect(sumarPendientes([], [p, p], inicio, ahora)).toHaveLength(1);
  });
});
