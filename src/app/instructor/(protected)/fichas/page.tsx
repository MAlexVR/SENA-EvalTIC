import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { FichasTable } from "@/components/organisms/FichasTable";
import { FichaFormInline } from "@/components/molecules/FichaFormInline";
import { Layers } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Fichas — EvalTIC Instructor",
};

export default async function FichasPage() {
  const session = await requireInstructor();

  const fichas = await prisma.ficha.findMany({
    where: { instructorId: session.user.instructorId },
    include: {
      asignaciones: {
        orderBy: { creadoEn: "asc" },
        include: {
          evaluacion: {
            select: { id: true, nombre: true, activa: true, fechaInicio: true, fechaFin: true },
          },
        },
      },
      _count: { select: { resultados: true, aprendices: true } },
    },
    orderBy: { creadoEn: "desc" },
  });

  // Get evaluaciones for the select in the form
  const evaluaciones = await prisma.evaluacion.findMany({
    where: { instructorId: session.user.instructorId },
    select: { id: true, nombre: true },
    orderBy: { nombre: "asc" },
  });

  const serializedFichas = fichas.map((f) => ({
    id: f.id,
    numero: f.numero,
    programa: f.programa,
    descripcion: f.descripcion,
    _count: f._count,
    asignaciones: f.asignaciones.map((a) => ({
      activa: a.activa,
      fechaInicio: a.fechaInicio?.toISOString() ?? null,
      fechaFin: a.fechaFin?.toISOString() ?? null,
      evaluacion: {
        ...a.evaluacion,
        fechaInicio: a.evaluacion.fechaInicio?.toISOString() ?? null,
        fechaFin: a.evaluacion.fechaFin?.toISOString() ?? null,
      },
    })),
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Layers size={24} className="text-sena-green" />
        <div>
          <h1 className="text-2xl font-black text-sena-blue">Fichas</h1>
          <p className="text-sm text-sena-gray-dark/60 mt-0.5">
            Registra cada ficha una sola vez y asígnala a las evaluaciones que necesites.
          </p>
        </div>
      </div>

      {/* Inline form to create a ficha */}
      <FichaFormInline evaluaciones={evaluaciones} />

      {/* Table */}
      <FichasTable fichas={serializedFichas} evaluaciones={evaluaciones} />
    </div>
  );
}
