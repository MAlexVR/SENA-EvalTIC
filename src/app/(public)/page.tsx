import { FormularioRegistro } from "@/components/templates/FormularioRegistro";
import { APP_CONFIG } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { fichasDisponibles } from "@/lib/asignaciones";

export const dynamic = "force-dynamic";

// Short, factual copy: only what the learner needs, as the platform behaves
const conBaseDeDatos = APP_CONFIG.useDatabaseBackend;

const REGLAS = [
  "El tiempo empieza al iniciar. Al acabarse se envía lo respondido.",
  "No puedes regresar a una pregunta anterior.",
  ...(conBaseDeDatos
    ? ["Con varios resultados de aprendizaje, apruebas con 60% o más en cada uno."]
    : []),
  "Al terminar ves tu nota y descargas el informe en PDF, que se abre con tu documento.",
];

const ANTIPLAGIO: { titulo: string; detalle: string }[] = [
  {
    titulo: "Qué queda registrado",
    detalle: "Cambiar de pestaña o de aplicación, salir de pantalla completa y oprimir Impr Pant.",
  },
  {
    titulo: "Qué está bloqueado",
    detalle: "Copiar, pegar, imprimir y el clic derecho.",
  },
  {
    titulo: "Qué se ve en pantalla",
    detalle: "Una marca de agua con tu nombre y los últimos 4 dígitos de tu documento.",
  },
  ...(conBaseDeDatos
    ? [
        {
          titulo: "Qué pasa después",
          detalle:
            "Al llegar al límite de salidas que fije tu instructor (3, si no lo cambia), tu intento queda para revisión. Tu instructor decide si lo anula.",
        },
      ]
    : []),
];

export default async function LandingPage() {
  let fichas: { numero: string; programa: string }[] = [];

  if (APP_CONFIG.useDatabaseBackend) {
    // Fechas efectivas (asignación sobre evaluación) se filtran en JS
    const asignaciones = await prisma.asignacion.findMany({
      where: { activa: true, evaluacion: { activa: true } },
      select: {
        fechaInicio: true,
        fechaFin: true,
        ficha: { select: { numero: true, programa: true } },
        evaluacion: { select: { fechaInicio: true, fechaFin: true } },
      },
      orderBy: { creadoEn: "asc" },
    });
    fichas = fichasDisponibles(asignaciones, new Date());
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-5 lg:py-8 grid grid-cols-[minmax(0,1fr)] content-start gap-y-5 lg:gap-y-6 lg:grid-cols-[minmax(0,1fr)_28rem] lg:grid-rows-[auto_1fr] lg:gap-x-14">
      <div className="lg:col-start-1 lg:row-start-1">
        <h2 className="text-2xl lg:text-3xl font-bold text-sena-blue tracking-tight text-balance">
          Presenta tu evaluación de conocimientos
        </h2>
      </div>

      <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2">
        <FormularioRegistro fichas={fichas} />
      </div>

      <div className="lg:col-start-1 lg:row-start-2 space-y-6">
        <ul className="space-y-1.5 text-sm text-sena-gray-dark list-disc pl-5 marker:text-sena-green-dark">
          {REGLAS.map((regla) => (
            <li key={regla}>{regla}</li>
          ))}
        </ul>

        <section aria-labelledby="antiplagio" className="rounded-lg border border-sena-gray-dark/15 bg-white overflow-hidden">
          <h3 id="antiplagio" className="bg-sena-blue px-4 py-2.5 text-sm font-bold text-white">
            Sistema antiplagio
          </h3>
          <dl className="divide-y divide-sena-gray-dark/10 text-sm">
            {ANTIPLAGIO.map(({ titulo, detalle }) => (
              <div key={titulo} className="grid gap-x-6 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="font-semibold text-sena-blue">{titulo}</dt>
                <dd className="text-sena-gray-dark">{detalle}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
