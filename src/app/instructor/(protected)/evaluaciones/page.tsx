import Link from "next/link";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { EvaluacionesTable } from "@/components/organisms/EvaluacionesTable";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/molecules/PageHeader";

export const dynamic = "force-dynamic";

export default async function EvaluacionesPage() {
  const session = await requireInstructor();

  const evaluaciones = await prisma.evaluacion.findMany({
    where: { instructorId: session.user.instructorId },
    include: {
      _count: { select: { asignaciones: true, resultados: true } },
    },
    orderBy: { creadoEn: "desc" },
  });

  // Serialize dates to strings for client components
  const serialized = evaluaciones.map((ev) => ({
    ...ev,
    preguntas: undefined,
    config: undefined,
    creadoEn: ev.creadoEn.toISOString(),
    actualizadoEn: ev.actualizadoEn.toISOString(),
    fechaInicio: ev.fechaInicio?.toISOString() ?? null,
    fechaFin: ev.fechaFin?.toISOString() ?? null,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluaciones"
        description="Crea, activa y prueba tus evaluaciones."
        actions={
          <Button asChild className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2">
            <Link href="/instructor/evaluaciones/nueva">
              <Plus size={16} /> Nueva evaluación
            </Link>
          </Button>
        }
      />

      <EvaluacionesTable evaluaciones={serialized} />
    </div>
  );
}
