import { NextRequest, NextResponse } from "next/server";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { resumenAprobacion } from "@/lib/aprobacion";
import { textoResultadosRA } from "@/lib/resultados-aprendizaje";
import { ETIQUETA_REVISION, estadoRevision, filtroRevision } from "@/lib/revision";
import { registrarError } from "@/lib/registro";

function textoRevision(r: Parameters<typeof estadoRevision>[0]) {
  const estado = estadoRevision(r);
  return estado ? ETIQUETA_REVISION[estado] : "";
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireInstructor();
  const { searchParams } = new URL(req.url);

  const evaluacionId = searchParams.get("evaluacionId") ?? undefined;
  const fichaId = searchParams.get("fichaId") ?? undefined;
  const aprobadoParam = searchParams.get("aprobado");
  const aprobado =
    aprobadoParam === "true" ? true : aprobadoParam === "false" ? false : undefined;

  const todos = await prisma.resultado.findMany({
    where: {
      esPrueba: false,
      ...(evaluacionId ? { evaluacionId } : {}),
      ...(fichaId ? { fichaId } : {}),
      evaluacion: { instructorId: session.user.instructorId },
    },
    include: {
      ficha: { select: { numero: true, programa: true } },
      evaluacion: { select: { nombre: true } },
    },
    orderBy: { presentadoEn: "desc" },
  });

  // The state filter applies to the rows; the approval rate needs every attempt
  const revision = Object.entries(filtroRevision(searchParams.get("revision")));
  const resultados = todos.filter(
    (r) =>
      (aprobado === undefined || r.aprobado === aprobado) &&
      revision.every(([campo, valor]) => r[campo as keyof typeof r] === valor),
  );

  const totalPresentaciones = resultados.length;
  const aprobacion = resumenAprobacion(todos);
  const promedioPuntaje =
    totalPresentaciones > 0
      ? Math.round(resultados.reduce((acc, r) => acc + r.puntaje, 0) / totalPresentaciones)
      : 0;

  const XLSX = await import("xlsx");

  // ── Hoja 1: Resultados ────────────────────────────────────────────────────
  const headers = [
    "Cédula",
    "Tipo Doc",
    "Nombres",
    "Apellidos",
    "Email",
    "Ficha",
    "Programa",
    "Evaluación",
    "Intento",
    "Puntaje (%)",
    "Aprobado",
    "Correctas",
    "Total Preg.",
    "Tiempo (min)",
    "Fecha",
    "Resultados por RA",
    "Incidencias",
    "Revisión antiplagio",
  ];

  const rows = resultados.map((r) => [
    r.cedula,
    r.tipoDocumento,
    r.nombres,
    r.apellidos,
    r.email,
    r.ficha.numero,
    r.ficha.programa,
    r.evaluacion.nombre,
    r.intento,
    r.puntaje,
    r.aprobado ? "SI" : "NO",
    r.preguntasCorrectas,
    r.totalPreguntas,
    (r.tiempoUsado / 60).toFixed(1),
    new Date(r.presentadoEn).toLocaleString("es-CO"),
    textoResultadosRA(r.resultadosRA),
    r.incidenciasAntiplagio,
    textoRevision(r),
  ]);

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws["!cols"] = [
    { wch: 14 }, { wch: 10 }, { wch: 20 }, { wch: 20 }, { wch: 28 },
    { wch: 10 }, { wch: 40 }, { wch: 40 }, { wch: 8 },  { wch: 10 },
    { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 22 },
    { wch: 60 }, { wch: 12 }, { wch: 26 },
  ];

  // ── Hoja 2: Resumen ───────────────────────────────────────────────────────
  const summaryData = [
    ["Métrica", "Valor"],
    ["Total presentaciones", totalPresentaciones],
    ["Aprendices que presentaron", aprobacion.presentaron],
    ["Aprendices aprobados", aprobacion.aprobados],
    ["Aprendices no aprobados", aprobacion.presentaron - aprobacion.aprobados],
    ["Tasa aprobación", `${aprobacion.tasa}%`],
    ["Promedio puntaje", `${promedioPuntaje}%`],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary["!cols"] = [{ wch: 28 }, { wch: 14 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Resultados");
  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumen");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = (XLSX as any).write(wb, { type: "buffer", bookType: "xlsx" }) as Uint8Array;
  // Convert to ArrayBuffer for NextResponse compatibility
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;

  return new NextResponse(arrayBuffer, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="resultados-${Date.now()}.xlsx"`,
    },
  });
  } catch (error) {
    registrarError("Error al exportar Excel", error);
    return NextResponse.json({ error: "Error al generar el archivo Excel" }, { status: 500 });
  }
}
