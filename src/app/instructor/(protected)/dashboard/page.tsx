import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { indicadoresPorFicha } from "@/lib/dashboard";
import { Users2 } from "lucide-react";
import { PageHeader } from "@/components/molecules/PageHeader";
import { RevisionAntiplagio } from "@/components/molecules/RevisionAntiplagio";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";

export const dynamic = "force-dynamic";

function colorPorcentaje(valor: number, sinDatos: boolean) {
  if (sinDatos) return { dot: "bg-sena-gray-dark/20", text: "text-sena-gray-dark/70" };
  if (valor >= 65) return { dot: "bg-sena-green-dark", text: "text-sena-green-dark" };
  if (valor >= 40) return { dot: "bg-amber-500", text: "text-amber-600" };
  return { dot: "bg-red-500", text: "text-red-600" };
}

const fichaResumen = {
  numero: true,
  programa: true,
  _count: { select: { aprendices: true } },
} as const;

export default async function DashboardPage() {
  const session = await requireInstructor();
  const instructorId = session.user.instructorId;

  const pendientes = { esPrueba: false, paraRevision: true, revision: null, evaluacion: { instructorId } };

  const [evaluaciones, instructorConfig, porRevisar, totalPorRevisar] = await Promise.all([
    prisma.evaluacion.findMany({
      where: { instructorId },
      select: {
        id: true,
        nombre: true,
        activa: true,
        resultados: {
          where: { esPrueba: false },
          select: { fichaId: true, puntaje: true, aprobado: true, cedula: true, ficha: { select: fichaResumen } },
        },
        asignaciones: { select: { fichaId: true, ficha: { select: fichaResumen } } },
      },
      orderBy: { nombre: "asc" },
    }),
    prisma.instructor.findUnique({
      where: { id: instructorId },
      select: { emailNotificaciones: true, resendApiKey: true },
    }),
    prisma.resultado.findMany({
      where: pendientes,
      orderBy: { presentadoEn: "desc" },
      take: 5,
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        puntaje: true,
        incidenciasAntiplagio: true,
        anulada: true,
        paraRevision: true,
        revision: true,
        revisadaEn: true,
        eventosAntiplagio: true,
        evaluacion: { select: { nombre: true } },
        ficha: { select: { numero: true } },
      },
    }),
    prisma.resultado.count({ where: pendientes }),
  ]);

  // Indicators depend on the ficha: nothing is aggregated across fichas
  const fichas = indicadoresPorFicha(evaluaciones);

  const emailSinConfigurar = !instructorConfig?.emailNotificaciones || !instructorConfig?.resendApiKey;

  return (
    <div className="space-y-6">
      {/* Email config banner */}
      {emailSinConfigurar && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-900">
          <AlertDescription className="text-xs flex items-center justify-between gap-4">
            <span>
              {!instructorConfig?.emailNotificaciones
                ? "Las notificaciones de resultados por correo están desactivadas. Los resultados de tus aprendices no se te enviarán automáticamente."
                : "Tienes las notificaciones activadas pero no has configurado tu API Key de Resend. Los correos no se enviarán."}
            </span>
            <Link
              href="/instructor/perfil"
              className="shrink-0 font-semibold underline underline-offset-2 hover:text-amber-700"
            >
              Configurar
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <PageHeader
        title="Dashboard"
        description="Resultados por ficha y evaluación."
      />

      {totalPorRevisar > 0 && (
        <section className="rounded-lg border border-amber-300 bg-white" aria-label="Intentos para revisar">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5">
            <h2 className="text-base font-semibold text-amber-900">
              {totalPorRevisar} intento{totalPorRevisar !== 1 ? "s" : ""} para revisar
            </h2>
            <Link href="/instructor/resultados?revision=pendiente" className="text-sm font-semibold text-sena-blue underline underline-offset-2">
              Ver todos
            </Link>
          </div>
          <ul>
            {porRevisar.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-sena-gray-dark/10 px-4 py-2.5 last:border-b-0">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-sena-blue">{r.nombres} {r.apellidos}</p>
                  <p className="text-xs text-sena-gray-dark/70">
                    {r.evaluacion.nombre} · ficha {r.ficha.numero} · {r.incidenciasAntiplagio} incidencias
                  </p>
                </div>
                <RevisionAntiplagio resultado={r} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {fichas.length === 0 ? (
        <p className="text-sena-gray-dark/70 text-sm text-center py-12 border-2 border-dashed border-sena-gray-dark/10 rounded-xl">
          Aún no hay fichas con evaluaciones asignadas.
        </p>
      ) : (
        fichas.map((ficha) => (
          <section key={ficha.id}>
            <div className="flex items-center gap-2 mb-4">
              <Users2 size={18} className="text-sena-green-dark shrink-0" />
              <h2 className="text-base font-bold text-sena-blue">
                <Link href={`/instructor/fichas/${ficha.id}`} className="hover:underline">
                  Ficha {ficha.numero}
                </Link>
                <span className="font-normal text-sena-gray-dark/70"> — {ficha.programa}</span>
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
              {ficha.evaluaciones.map((ev) => {
                const sinDatos  = ev.presentaron === 0;
                const colorTasa = colorPorcentaje(ev.tasa, sinDatos);
                const colorProm = colorPorcentaje(ev.promedio, sinDatos);

                return (
                  <div
                    key={ev.id}
                    className="border border-sena-gray-dark/10 rounded-xl p-4 space-y-3 bg-white shadow-sm"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sena-blue text-sm leading-tight line-clamp-2">
                        {ev.nombre}
                      </p>
                      <span
                        className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          ev.activa
                            ? "bg-sena-green/10 text-sena-green-dark"
                            : "bg-sena-gray-dark/10 text-sena-gray-dark/70"
                        }`}
                      >
                        {ev.activa ? "Activa" : "Inactiva"}
                      </span>
                    </div>

                    {/* Métricas */}
                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-sena-gray-dark/5">
                      {/* Presentadores */}
                      <div className="text-center">
                        <p className="text-lg font-black text-sena-blue leading-none">
                          {ev.presentaron}
                          <span className="text-xs font-normal text-sena-gray-dark/70">
                            /{ev.inscritos}
                          </span>
                        </p>
                        <p className="text-[10px] text-sena-gray-dark/70 mt-1">Presentaron</p>
                      </div>

                      {/* Tasa aprobación */}
                      <div className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${colorTasa.dot}`} />
                          <p className={`text-lg font-black leading-none ${colorTasa.text}`}>
                            {sinDatos ? "—" : `${ev.tasa}%`}
                          </p>
                        </div>
                        <p className="text-[10px] text-sena-gray-dark/70 mt-1">Aprobación</p>
                      </div>

                      {/* Promedio */}
                      <div className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${colorProm.dot}`} />
                          <p className={`text-lg font-black leading-none ${colorProm.text}`}>
                            {sinDatos ? "—" : `${ev.promedio}%`}
                          </p>
                        </div>
                        <p className="text-[10px] text-sena-gray-dark/70 mt-1">Promedio</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
