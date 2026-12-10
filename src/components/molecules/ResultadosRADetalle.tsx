import { leerResultadosRA, textoResultadoRA } from "@/lib/resultados-aprendizaje";
import { cn } from "@/lib/utils";

/** Per-RA scores under the global score; renders nothing for single-RA results. */
export function ResultadosRADetalle({ valor }: { valor: unknown }) {
  const resultados = leerResultadosRA(valor);
  if (resultados.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5">
      {resultados.map((ra) => (
        <li
          key={ra.codigo}
          title={ra.nombre}
          className={cn(
            "text-[10px] font-semibold whitespace-nowrap",
            ra.aprobado ? "text-sena-green-dark" : "text-red-500",
          )}
        >
          {ra.codigo}: {textoResultadoRA(ra)}
        </li>
      ))}
    </ul>
  );
}
