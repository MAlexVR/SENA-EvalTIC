import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import * as XLSX from "xlsx";

const db = vi.hoisted(() => ({ resultado: { findMany: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));

describe("xlsx", () => {
  it("is the patched vendor distribution", () => {
    expect(XLSX.version).toBe("0.20.3");
  });

  it("reads a roster and writes it back in the results export", async () => {
    const book = XLSX.utils.book_new();
    const roster = [
      ["Número de Documento", "Nombres", "Apellidos"],
      ["10000001", "María José", "Peña Núñez"],
    ];
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(roster), "Reporte");
    // Same calls as ExcelUploader
    const subido = XLSX.read(XLSX.write(book, { type: "array", bookType: "xlsx" }), { type: "array" });
    const [, [cedula, nombres, apellidos]] = XLSX.utils.sheet_to_json<string[]>(
      subido.Sheets[subido.SheetNames[0]],
      { header: 1, defval: "" },
    );
    expect([cedula, nombres, apellidos]).toEqual(roster[1]);

    db.resultado.findMany.mockResolvedValue([
      {
        cedula, nombres, apellidos, tipoDocumento: "CC", email: "", puntaje: 72.5, aprobado: true,
        preguntasCorrectas: 3, totalPreguntas: 4, tiempoUsado: 60, intento: 1, resultadosRA: null,
        presentadoEn: new Date(), evaluacionId: "e", fichaId: "f",
        ficha: { numero: "1", programa: "P" }, evaluacion: { nombre: "Ev" },
      },
    ]);
    const { GET } = await import("@/app/api/instructor/resultados/export-excel/route");
    const res = await GET(new NextRequest("http://test/api/instructor/resultados/export-excel"));
    const salida = XLSX.read(await res.arrayBuffer(), { type: "array" });
    const filas = XLSX.utils.sheet_to_json<unknown[]>(salida.Sheets.Resultados, { header: 1 });
    expect(filas[1].slice(0, 4)).toEqual([cedula, "CC", nombres, apellidos]);
    expect(filas[1][9]).toBe(72.5);
  });
});
