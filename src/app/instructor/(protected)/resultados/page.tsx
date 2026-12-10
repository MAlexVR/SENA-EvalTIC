import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { ResultadosTable } from "@/components/organisms/ResultadosTable";
import { ResultadosFilters } from "@/components/molecules/ResultadosFilters";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/molecules/PageHeader";
import { filtroRevision } from "@/lib/revision";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Resultados — EvalTIC Instructor",
};

interface SearchParams {
  evaluacionId?: string;
  fichaId?: string;
  aprobado?: string;
  revision?: string;
  page?: string;
}

interface Props {
  searchParams: Promise<SearchParams>;
}

const PAGE_SIZE = 20;

export default async function ResultadosPage({ searchParams }: Props) {
  const session = await requireInstructor();
  const sp = await searchParams;

  const page = Math.max(1, parseInt(sp.page ?? "1", 10));
  const aprobadoFilter =
    sp.aprobado === "true" ? true : sp.aprobado === "false" ? false : undefined;

  const where = {
    esPrueba: false,
    evaluacion: { instructorId: session.user.instructorId },
    ...(sp.evaluacionId ? { evaluacionId: sp.evaluacionId } : {}),
    ...(sp.fichaId ? { fichaId: sp.fichaId } : {}),
    ...(aprobadoFilter !== undefined ? { aprobado: aprobadoFilter } : {}),
    ...filtroRevision(sp.revision),
  };

  const [resultados, total, evaluaciones, fichas] = await Promise.all([
    prisma.resultado.findMany({
      where,
      include: {
        evaluacion: { select: { nombre: true } },
        ficha: { select: { numero: true, programa: true } },
      },
      orderBy: { presentadoEn: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.resultado.count({ where }),
    prisma.evaluacion.findMany({
      where: { instructorId: session.user.instructorId },
      select: { id: true, nombre: true },
      orderBy: { nombre: "asc" },
    }),
    prisma.ficha.findMany({
      where: {
        instructorId: session.user.instructorId,
        // Unassigned fichas keep their results, so match both
        ...(sp.evaluacionId
          ? {
              OR: [
                { asignaciones: { some: { evaluacionId: sp.evaluacionId } } },
                { resultados: { some: { evaluacionId: sp.evaluacionId } } },
              ],
            }
          : {}),
      },
      select: { id: true, numero: true, programa: true },
      orderBy: { numero: "asc" },
    }),
  ]);

  const serialized = resultados.map((r) => ({
    ...r,
    respuestas: undefined,
    preguntasPresentadas: undefined,
    presentadoEn: r.presentadoEn.toISOString(),
  }));

  const totalPages = Math.ceil(total / PAGE_SIZE);

  // Build export URLs preserving filters
  const exportParams = new URLSearchParams();
  if (sp.evaluacionId) exportParams.set("evaluacionId", sp.evaluacionId);
  if (sp.fichaId) exportParams.set("fichaId", sp.fichaId);
  if (sp.aprobado) exportParams.set("aprobado", sp.aprobado);
  if (sp.revision) exportParams.set("revision", sp.revision);
  const exportCsvUrl = `/api/instructor/resultados/export?${exportParams.toString()}`;
  const exportExcelUrl = `/api/instructor/resultados/export-excel?${exportParams.toString()}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resultados"
        description={`${total} resultado${total !== 1 ? "s" : ""}`}
        actions={
          <>
            <Button variant="outline" asChild className="gap-2 font-semibold">
              <a href={exportExcelUrl} download>
                <Download size={16} /> Excel
              </a>
            </Button>
            <Button variant="ghost" size="sm" asChild className="gap-1.5 text-xs">
              <a href={exportCsvUrl} download>
                <Download size={12} /> CSV
              </a>
            </Button>
          </>
        }
      />

      <ResultadosFilters evaluaciones={evaluaciones} fichas={fichas} />

      <ResultadosTable
        resultados={serialized}
        page={page}
        totalPages={totalPages}
        total={total}
      />
    </div>
  );
}
