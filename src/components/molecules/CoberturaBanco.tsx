import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { coberturaBanco } from "@/lib/banco-preguntas";
import { TIPO_LABELS } from "@/types/preguntas";
import { cn } from "@/lib/utils";

type Cobertura = ReturnType<typeof coberturaBanco>;

export function AvisosCobertura({ cobertura }: { cobertura: Cobertura }) {
  const { bloqueos, avisos, entregadas } = cobertura;
  if (bloqueos.length === 0 && avisos.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-sena-green-dark">
        <CheckCircle2 size={15} className="shrink-0" />
        El banco cubre lo pedido: cada aprendiz recibe {entregadas} preguntas.
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 text-sm" role="status">
      {bloqueos.map((m) => (
        <li key={m} className="flex gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800">
          <XCircle size={15} className="shrink-0 mt-0.5" /> {m}
        </li>
      ))}
      {avisos.map((m) => (
        <li key={m} className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {m}
        </li>
      ))}
    </ul>
  );
}

export function TablaCobertura({ cobertura }: { cobertura: Cobertura }) {
  const tipos = cobertura.tipos.filter((t) => t.pedidas > 0 || t.enBanco > 0);
  const multi = cobertura.ras.length > 1;
  return (
    <div className="space-y-4 text-sm">
      <table className="w-full">
        <thead className="text-xs text-sena-gray-dark/70">
          <tr>
            <th className="py-1.5 text-left font-normal">Tipo de pregunta</th>
            <th className="py-1.5 text-right font-normal">En el banco</th>
            <th className="py-1.5 text-right font-normal">Por aprendiz</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {tipos.map((t) => (
            <tr key={t.tipo} className="border-t border-sena-gray-dark/10">
              <td className="py-1.5">{TIPO_LABELS[t.tipo]}</td>
              <td className="py-1.5 text-right">{t.enBanco}</td>
              <td className={cn("py-1.5 text-right", t.pedidas > t.disponibles && "font-bold text-amber-800")}>
                {t.pedidas}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {multi && (
        <table className="w-full">
          <thead className="text-xs text-sena-gray-dark/70">
            <tr>
              <th className="py-1.5 text-left font-normal">Resultado de aprendizaje</th>
              <th className="py-1.5 text-right font-normal">En el banco</th>
              <th className="py-1.5 text-right font-normal" title="De un tipo que la evaluación pide">
                Utilizables
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {cobertura.ras.map((r) => (
              <tr key={r.codigo} className="border-t border-sena-gray-dark/10">
                <td className="py-1.5 font-mono">{r.codigo}</td>
                <td className="py-1.5 text-right">{r.enBanco}</td>
                <td className={cn("py-1.5 text-right", r.utilizables === 0 && "font-bold text-red-700")}>
                  {r.utilizables}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
