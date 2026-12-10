import { notFound } from "next/navigation";
import Link from "next/link";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { resumenAprobacion } from "@/lib/aprobacion";
import { InstructorStatCard } from "@/components/molecules/InstructorStatCard";
import { FichaDetailClient } from "@/components/organisms/FichaDetailClient";
import { Button } from "@/components/ui/button";
import { Layers, Users, ClipboardList, TrendingUp, BarChart2, ChevronLeft } from "lucide-react";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ evaluacionId?: string }>;
}

export default async function FichaDetailPage({ params, searchParams }: Props) {
  const session = await requireInstructor();
  const { id } = await params;
  const { evaluacionId: solicitada } = await searchParams;
  const { instructorId } = session.user;

  // Fetch ficha with ownership check
  const ficha = await prisma.ficha.findFirst({
    where: { id, instructorId },
    include: {
      asignaciones: { orderBy: { creadoEn: "asc" }, select: { evaluacionId: true } },
    },
  });

  if (!ficha) notFound();

  // Assigned evaluations, plus unassigned ones that still hold results
  const evaluaciones = await prisma.evaluacion.findMany({
    where: {
      instructorId,
      OR: [
        { asignaciones: { some: { fichaId: id } } },
        { resultados: { some: { fichaId: id } } },
      ],
    },
    select: { id: true, nombre: true, maxIntentos: true, config: true },
    orderBy: { creadoEn: "asc" },
  });
  const asignadas = new Set(ficha.asignaciones.map((a) => a.evaluacionId));
  const evaluacion =
    evaluaciones.find((e) => e.id === solicitada) ??
    evaluaciones.find((e) => asignadas.has(e.id)) ??
    evaluaciones[0] ??
    null;
  // Every metric below is scoped to one evaluation ("" matches nothing)
  const evaluacionId = evaluacion?.id ?? "";
  const maxIntentos = evaluacion?.maxIntentos ?? 0;

  const evalConfig = (evaluacion?.config ?? null) as { umbralAntiplagio?: { medio: number; alto: number } } | null;
  const umbralAntiplagio = {
    medio: evalConfig?.umbralAntiplagio?.medio ?? 2,
    alto: evalConfig?.umbralAntiplagio?.alto ?? 3,
  };

  // Fetch aprendices with their result stats
  const aprendicesRaw = await prisma.aprendiz.findMany({
    where: { fichaId: id },
    include: { intentosExtra: { where: { evaluacionId } } },
    orderBy: [{ apellidos: "asc" }, { nombres: "asc" }],
  });

  const resultadosPorCedula = await prisma.resultado.groupBy({
    by: ["cedula"],
    where: { fichaId: id, evaluacionId, esPrueba: false },
    _count: { id: true },
    _max: { presentadoEn: true },
  });

  // Use client-side dedup instead of `distinct` — more reliable with NeonHTTP adapter.
  // Fetch all results ordered newest-first, then keep only the first per cedula.
  const todosUltimosResultados = await prisma.resultado.findMany({
    where: {
      fichaId: id,
      evaluacionId,
      esPrueba: false,
      cedula: { in: aprendicesRaw.map((a) => a.cedula) },
    },
    orderBy: { presentadoEn: "desc" },
    select: {
      id: true,
      cedula: true,
      intento: true,
      puntaje: true,
      aprobado: true,
      presentadoEn: true,
      incidenciasAntiplagio: true,
    },
  });
  const ultimoMap = new Map<string, typeof todosUltimosResultados[0]>();
  for (const r of todosUltimosResultados) {
    if (!ultimoMap.has(r.cedula)) ultimoMap.set(r.cedula, r);
  }
  const intentosUsadosMap = new Map(
    resultadosPorCedula.map((g) => [g.cedula, g._count.id])
  );

  const aprendices = aprendicesRaw.map((a) => {
    const ultimo = ultimoMap.get(a.cedula) ?? null;
    return {
      id: a.id,
      cedula: a.cedula,
      tipoDocumento: a.tipoDocumento,
      nombres: a.nombres,
      apellidos: a.apellidos,
      email: a.email,
      emailPersonal: a.emailPersonal,
      intentosExtra: a.intentosExtra[0]?.cantidad ?? 0,
      intentosUsados: intentosUsadosMap.get(a.cedula) ?? 0,
      intentosPermitidos: maxIntentos + (a.intentosExtra[0]?.cantidad ?? 0),
      ultimoResultado: ultimo
        ? {
            id: ultimo.id,
            intento: ultimo.intento,
            puntaje: ultimo.puntaje,
            aprobado: ultimo.aprobado,
            presentadoEn: ultimo.presentadoEn.toISOString(),
            incidenciasAntiplagio: ultimo.incidenciasAntiplagio,
          }
        : null,
    };
  });

  // Fetch resultados for this ficha
  const resultadosRaw = await prisma.resultado.findMany({
    where: { fichaId: id, evaluacionId },
    orderBy: { presentadoEn: "desc" },
    take: 200,
  });

  const resultados = resultadosRaw.map((r) => ({
    id: r.id,
    nombres: r.nombres,
    apellidos: r.apellidos,
    cedula: r.cedula,
    tipoDocumento: r.tipoDocumento,
    email: r.email,
    puntaje: r.puntaje,
    aprobado: r.aprobado,
    preguntasCorrectas: r.preguntasCorrectas,
    totalPreguntas: r.totalPreguntas,
    tiempoUsado: r.tiempoUsado,
    intento: r.intento,
    esPrueba: r.esPrueba,
    presentadoEn: r.presentadoEn.toISOString(),
    incidenciasAntiplagio: r.incidenciasAntiplagio,
    resultadosRA: r.resultadosRA,
  }));

  // Stats: every real attempt, not only the rows listed below
  const intentos = await prisma.resultado.findMany({
    where: { fichaId: id, evaluacionId, esPrueba: false },
    select: { cedula: true, puntaje: true, aprobado: true },
  });
  const totalPresentaciones = intentos.length;
  const aprobacion = resumenAprobacion(intentos);
  const sinDatos = aprobacion.presentaron === 0;
  const promedioPuntaje =
    totalPresentaciones > 0
      ? Math.round(intentos.reduce((sum, r) => sum + r.puntaje, 0) / totalPresentaciones)
      : 0;

  const exportExcelUrl = `/api/instructor/resultados/export-excel?fichaId=${id}&evaluacionId=${evaluacionId}`;

  return (
    <div className="space-y-6">
      {/* Breadcrumb + header */}
      <div className="flex items-start gap-3">
        <Layers size={24} className="text-sena-green mt-1 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-sena-gray-dark/50 mb-1">
            <Link href="/instructor/fichas" className="hover:text-sena-blue">
              Fichas
            </Link>
            <span>/</span>
            <span className="font-semibold text-sena-blue">{ficha.numero}</span>
          </div>
          <h1 className="text-2xl font-black text-sena-blue truncate">
            Ficha {ficha.numero}
          </h1>
          <p className="text-sm text-sena-gray-dark/60 mt-0.5 truncate">{ficha.programa}</p>
          <p className="text-xs text-sena-gray-dark/40 mt-0.5 truncate">
            {evaluacion ? `Evaluación: ${evaluacion.nombre}` : "Sin evaluaciones asignadas"}
          </p>
        </div>
        <Link href="/instructor/fichas">
          <Button variant="outline" size="sm" className="gap-1.5 shrink-0">
            <ChevronLeft size={14} />
            <span className="hidden sm:inline">Fichas</span>
          </Button>
        </Link>
      </div>

      {/* Evaluation selector: metrics are never mixed between evaluations */}
      {evaluaciones.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {evaluaciones.map((e) => (
            <Link key={e.id} href={`/instructor/fichas/${id}?evaluacionId=${e.id}`}>
              <Button
                variant={e.id === evaluacionId ? "default" : "outline"}
                size="sm"
                className="h-auto min-h-8 max-w-full whitespace-normal text-left py-1.5"
              >
                {e.nombre}
                {!asignadas.has(e.id) && " (sin asignar)"}
              </Button>
            </Link>
          ))}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <InstructorStatCard
          title="Aprendices"
          value={aprendices.length}
          icon={Users}
          color="blue"
          description="En el roster de esta ficha"
        />
        <InstructorStatCard
          title="Presentaciones"
          value={totalPresentaciones}
          icon={ClipboardList}
          color="green"
          description="Evaluaciones presentadas"
        />
        <InstructorStatCard
          title="Tasa aprobación"
          value={sinDatos ? "—" : `${aprobacion.tasa}%`}
          icon={TrendingUp}
          color={sinDatos ? "blue" : aprobacion.tasa >= 65 ? "green" : aprobacion.tasa >= 40 ? "amber" : "red"}
          description={`${aprobacion.aprobados} de ${aprobacion.presentaron} que presentaron`}
        />
        <InstructorStatCard
          title="Promedio"
          value={sinDatos ? "—" : `${promedioPuntaje}%`}
          icon={BarChart2}
          color={sinDatos ? "blue" : promedioPuntaje >= 65 ? "green" : promedioPuntaje >= 40 ? "amber" : "red"}
          description="Puntaje promedio obtenido"
        />
      </div>

      {/* Tabs: Aprendices / Resultados */}
      <FichaDetailClient
        key={evaluacionId}
        fichaId={id}
        evaluacionId={asignadas.has(evaluacionId) ? evaluacionId : null}
        fichaNumero={ficha.numero}
        fichaPrograma={ficha.programa}
        aprendices={aprendices}
        evaluacionMaxIntentos={maxIntentos}
        resultados={resultados}
        exportExcelUrl={exportExcelUrl}
        umbralAntiplagio={umbralAntiplagio}
      />
    </div>
  );
}
