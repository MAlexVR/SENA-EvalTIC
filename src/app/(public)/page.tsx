import { FormularioRegistro } from "@/components/templates/FormularioRegistro";
import { APP_CONFIG } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { fichasDisponibles } from "@/lib/asignaciones";

export const dynamic = "force-dynamic";

// What the platform does today, in the order the learner lives it
const conBaseDeDatos = APP_CONFIG.useDatabaseBackend;
const MOMENTOS: { titulo: string; puntos: string[] }[] = [
  {
    titulo: "Antes de empezar",
    puntos: [
      ...(conBaseDeDatos
        ? [
            "Tu instructor te inscribe en la ficha. Si tienes varias evaluaciones disponibles, eliges cuál presentar.",
            "Cada evaluación tiene su tiempo y sus intentos: si tu instructor no los cambia, son 30 minutos y 1 intento.",
            "Antes de iniciar ves el tiempo, el número de preguntas y el intento en el que vas.",
          ]
        : []),
    ],
  },
  {
    titulo: "Mientras presentas",
    puntos: [
      "El tiempo corre desde que inicias. Si se acaba, se envía lo que hayas respondido.",
      "Cuando pasas a otra pregunta, no puedes volver a las que ya respondiste.",
      ...(conBaseDeDatos
        ? [
            "Tus preguntas quedan fijas al iniciar. Si se cierra la página y vuelves a entrar a tiempo, retomas el mismo intento, sin las respuestas que habías marcado.",
          ]
        : []),
      `Cambiar de pestaña o de aplicación, o salir de pantalla completa, queda registrado.${
        conBaseDeDatos
          ? " Con varias salidas, el intento puede quedar marcado para que tu instructor lo revise; no se anula solo."
          : ""
      }`,
    ],
  },
  {
    titulo: "Al terminar",
    puntos: [
      "Ves tu nota y puedes descargar el informe en PDF, que se abre con tu número de documento.",
      ...(conBaseDeDatos
        ? [
            "Cuando ya no te quedan intentos, puedes volver a descargar aquí el informe del último.",
            "Si la evaluación cubre varios resultados de aprendizaje, necesitas mínimo 60% en cada uno.",
          ]
        : []),
      "No te enviamos correos.",
    ],
  },
].filter((m) => m.puntos.length > 0);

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
        <p className="mt-1.5 text-sm sm:text-base text-sena-gray-dark/80 max-w-prose">
          Busca tu ficha y tu documento. Las preguntas salen de los resultados de
          aprendizaje de tu programa de formación.
        </p>
      </div>

      <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2">
        <FormularioRegistro fichas={fichas} />
      </div>

      <div className="lg:col-start-1 lg:row-start-2 border-b border-sena-gray-dark/15">
        {MOMENTOS.map((momento) => (
          <section
            key={momento.titulo}
            className="grid gap-x-6 gap-y-1.5 border-t border-sena-gray-dark/15 py-4 xl:grid-cols-[10rem_minmax(0,1fr)]"
          >
            <h3 className="text-sm font-bold text-sena-green-dark">{momento.titulo}</h3>
            <ul className="space-y-1.5 text-sm leading-relaxed text-sena-gray-dark">
              {momento.puntos.map((punto) => (
                <li key={punto}>{punto}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
