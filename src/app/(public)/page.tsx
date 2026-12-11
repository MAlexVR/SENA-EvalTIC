import { FormularioRegistro } from "@/components/templates/FormularioRegistro";
import { MisInformes } from "@/components/molecules/MisInformes";
import { APP_CONFIG } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { fichasDisponibles } from "@/lib/asignaciones";

export const dynamic = "force-dynamic";

// Short, factual copy: only what the learner needs, as the platform behaves
const conBaseDeDatos = APP_CONFIG.useDatabaseBackend;

const REGLAS = [
  ...(conBaseDeDatos
    ? ["Para entrar necesitas el código de la sesión que te da tu instructor."]
    : []),
  "El tiempo empieza al iniciar. Al acabarse se envía lo respondido.",
  "No puedes regresar a una pregunta anterior.",
  ...(conBaseDeDatos
    ? ["Con varios resultados de aprendizaje, apruebas con 60% o más en cada uno."]
    : []),
  "Al terminar ves tu nota y puedes descargar el informe en PDF. Para abrirlo, escribe tu número de documento de identidad.",
  ...(conBaseDeDatos
    ? ["Las respuestas correctas aparecen cuando la evaluación se cierre para todas las fichas: descarga el informe de nuevo."]
    : []),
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
            "Al llegar al límite de salidas que fije tu instructor (3, si no lo cambia), tu evaluación se envía automáticamente y queda anulada con nota 0.",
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
    // my-auto centres the whole block in the space between header and footer
    <div className="w-full max-w-6xl mx-auto my-auto px-4 md:px-8 py-6 space-y-6 lg:space-y-8">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_28rem] lg:gap-x-12 lg:items-center">
        <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
          <h2 className="text-2xl lg:text-4xl font-bold text-sena-blue tracking-tight text-balance">
            Presenta tu evaluación de conocimientos
          </h2>
          <p className="mt-3 text-sm lg:text-base leading-relaxed text-sena-gray-dark max-w-prose">
            EvalTIC es la plataforma de evaluación en línea del Centro de
            Electricidad, Electrónica y Telecomunicaciones (CEET) del SENA. Los
            instructores crean evaluaciones sobre los resultados de aprendizaje
            de cada competencia; los aprendices las presentan desde un
            computador o un celular y conocen su nota al terminar.
          </p>
        </div>

        <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <FormularioRegistro fichas={fichas} />
          {conBaseDeDatos && (
            <div className="mt-3">
              <MisInformes />
            </div>
          )}
        </div>

        <ul className="lg:col-start-1 lg:row-start-2 lg:self-start space-y-2 text-sm lg:text-base text-sena-gray-dark list-disc pl-5 marker:text-sena-green-dark">
          {REGLAS.map((regla) => (
            <li key={regla}>{regla}</li>
          ))}
        </ul>
      </div>

      <section aria-labelledby="antiplagio" className="rounded-lg border border-sena-gray-dark/15 bg-white overflow-hidden">
        <h3 id="antiplagio" className="bg-sena-blue px-5 py-2.5 text-sm font-bold text-white">
          Sistema antiplagio
        </h3>
        <dl className="grid divide-y divide-sena-gray-dark/10 text-sm sm:grid-cols-2 lg:grid-cols-4 lg:divide-y-0 lg:divide-x">
          {ANTIPLAGIO.map(({ titulo, detalle }) => (
            <div key={titulo} className="px-5 py-3.5">
              <dt className="font-semibold text-sena-blue">{titulo}</dt>
              <dd className="mt-1 text-sena-gray-dark leading-relaxed">{detalle}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
