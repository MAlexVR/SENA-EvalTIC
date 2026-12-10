"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ETIQUETA_EVENTO } from "@/lib/integridad";
import { ETIQUETA_REVISION, estadoRevision, type AccionRevision, type EstadoRevision } from "@/lib/revision";
import { cn, fmtScore } from "@/lib/utils";

export interface ResultadoMarcado {
  id: string;
  nombres: string;
  apellidos: string;
  puntaje: number;
  incidenciasAntiplagio: number;
  anulada: boolean;
  paraRevision: boolean;
  revision: string | null;
  revisadaEn?: Date | string | null;
  eventosAntiplagio?: unknown;
  antesDeAnular?: unknown;
}

const COLOR: Record<EstadoRevision, string> = {
  pendiente: "border-amber-300 bg-amber-50 text-amber-900",
  anulada: "border-red-300 bg-red-50 text-red-800",
  anulada_automatica: "border-red-300 bg-red-50 text-red-800",
  descartada: "border-sena-gray-dark/20 bg-sena-gray-light text-sena-gray-dark",
};

export function EstadoRevisionBadge({ estado }: { estado: EstadoRevision }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-semibold", COLOR[estado])}>
      <ShieldAlert size={11} />
      {ETIQUETA_REVISION[estado]}
    </span>
  );
}

/** Badge of the review state and, for flagged attempts, the decision dialog. */
export function RevisionAntiplagio({ resultado }: { resultado: ResultadoMarcado }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const estado = estadoRevision(resultado);
  if (!estado) return null;

  const eventos = (resultado.eventosAntiplagio ?? []) as { evento: string; registradoEn: string }[];
  const antes = resultado.antesDeAnular as { puntaje: number } | null | undefined;
  const nombre = `${resultado.nombres} ${resultado.apellidos}`;

  const decidir = async (accion: AccionRevision) => {
    if (accion === "anular" && !window.confirm(`¿Anular el intento de ${nombre}? Quedará con 0 y no aprobado. Puedes deshacerlo.`)) return;
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/instructor/resultados/${resultado.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion,
          revisadaEn: resultado.revisadaEn ? new Date(resultado.revisadaEn).toISOString() : null,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "No se pudo guardar la decisión.");
        router.refresh();
        return;
      }
      setAbierto(false);
      router.refresh();
    } catch {
      setError("Sin conexión con el servidor.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <EstadoRevisionBadge estado={estado} />
      {resultado.paraRevision && (
        <button type="button" onClick={() => setAbierto(true)} className="min-h-10 px-2 text-xs font-semibold text-sena-blue underline underline-offset-2 sm:min-h-0">
          {estado === "pendiente" ? "Revisar" : "Cambiar decisión"}
        </button>
      )}
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto text-left sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sena-blue">Revisión de {nombre}</DialogTitle>
            <DialogDescription>
              {resultado.incidenciasAntiplagio} incidencias (salidas de la evaluación). Una incidencia no
              prueba una trampa: puede ser una llamada o una notificación.
            </DialogDescription>
          </DialogHeader>

          <p className="text-sm">
            Nota actual: <strong>{fmtScore(resultado.puntaje)}%</strong>
            {antes && ` (antes de anular: ${fmtScore(antes.puntaje)}%)`}. Estado: {ETIQUETA_REVISION[estado]}.
          </p>

          {eventos.length > 0 && (
            <ol className="max-h-56 overflow-y-auto rounded-md border border-sena-gray-dark/10 text-sm">
              {eventos.map((e, i) => (
                <li key={i} className="flex justify-between gap-3 border-b border-sena-gray-dark/10 px-3 py-1.5 last:border-b-0">
                  <span>{ETIQUETA_EVENTO[e.evento] ?? e.evento}</span>
                  <span className="tabular-nums text-sena-gray-dark/70">
                    {new Date(e.registradoEn).toLocaleTimeString("es-CO")}
                  </span>
                </li>
              ))}
            </ol>
          )}

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

          <div className="flex flex-wrap justify-end gap-2">
            {estado !== "pendiente" && (
              <Button variant="ghost" disabled={enviando} onClick={() => decidir("reabrir")}>
                Volver a pendiente
              </Button>
            )}
            {estado !== "descartada" && (
              <Button variant="outline" disabled={enviando} onClick={() => decidir("descartar")}>
                Descartar alerta (mantiene la nota)
              </Button>
            )}
            {estado !== "anulada" && (
              <Button disabled={enviando} onClick={() => decidir("anular")} className="bg-red-700 text-white hover:bg-red-800">
                Anular intento
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
