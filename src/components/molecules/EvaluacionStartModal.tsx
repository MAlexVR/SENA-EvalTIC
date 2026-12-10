"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { APP_CONFIG } from "@/lib/config";
import type { AprendizInfo, Reanudacion } from "@/stores/evaluacion-store";
import { BookOpen, Target, AlertTriangle, ShieldAlert } from "lucide-react";

interface EvaluacionStartModalProps {
  open: boolean;
  onStart: () => void;
  curriculo?: AprendizInfo["curriculo"];
  umbralAlto: number;
  hayRevision: boolean;
  reanudacion?: Reanudacion | null;
}

export function EvaluacionStartModal({
  open,
  onStart,
  curriculo,
  umbralAlto,
  hayRevision,
  reanudacion,
}: EvaluacionStartModalProps) {
  // Legacy (JSON) mode has no evaluation record: APP_CONFIG describes it
  const competencia = curriculo?.competencia ?? APP_CONFIG.competencia;
  const aprendizajes = curriculo?.aprendizajes ?? [APP_CONFIG.resultadoAprendizaje];
  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        className="fixed inset-0 top-0 left-0 translate-x-0 translate-y-0 w-full h-[100dvh] max-w-none border-none rounded-none sm:bottom-auto sm:top-[50%] sm:left-[50%] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-3xl sm:h-auto sm:max-h-[94dvh] sm:border-solid sm:border sm:rounded-lg sm:border-t-4 sm:border-t-sena-blue flex flex-col p-0 gap-0 overflow-hidden [&>button]:hidden z-50"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        aria-describedby="start-modal-description"
      >
        <DialogHeader className="px-5 py-3 border-b bg-muted/20 flex-none m-0">
          <DialogTitle className="text-sena-blue text-xl font-bold">
            Antes de responder
          </DialogTitle>
          <div id="start-modal-description" className="sr-only">
            Instrucciones antes de iniciar
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0 p-3 md:p-4 flex flex-col gap-2">
          {reanudacion?.reanudado && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Retomaste un intento que ya estaba en curso: el tiempo siguió corriendo, las respuestas
              marcadas antes no se guardaron y conservas {reanudacion.incidencias} incidencia(s).
            </p>
          )}
          {/* Competencia */}
          <div className="flex gap-3 items-start bg-sena-gray-light/50 rounded-lg p-3">
            <Target className="w-5 h-5 text-sena-green-dark shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-bold text-sena-blue">
                Competencia ({competencia.codigo})
              </p>
              <p className="text-sena-gray-dark/80 mt-1">{competencia.nombre}</p>
            </div>
          </div>

          {/* Resultados de Aprendizaje */}
          {aprendizajes.map((ra) => (
            <div key={ra.codigo} className="flex gap-3 items-start bg-sena-gray-light/50 rounded-lg p-3">
              <BookOpen className="w-5 h-5 text-sena-green-dark shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-bold text-sena-blue">
                  Resultado de Aprendizaje ({ra.codigo})
                </p>
                <p className="text-sena-gray-dark/80 mt-1">{ra.nombre}</p>
              </div>
            </div>
          ))}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
          {/* Integrity monitoring notice */}
          <div className="flex gap-3 items-start bg-blue-50 border border-blue-200 rounded-lg p-3">
            <ShieldAlert className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div className="text-sm text-blue-900">
              <p className="font-bold">Integridad de la prueba</p>
              <ul className="mt-1.5 space-y-1 text-xs list-disc list-outside pl-4">
                <li>Salir de la pestaña, de la ventana o de pantalla completa cuenta como incidencia.</li>
                {hayRevision && (
                  <li>Con {umbralAlto} incidencias el intento queda marcado para revisión: se califica normalmente y el instructor decide si lo anula.</li>
                )}
                <li>Copiar y pegar están bloqueados.</li>
                <li>La pantalla muestra tu nombre y los últimos 4 dígitos de tu documento; no impide tomar capturas.</li>
              </ul>
            </div>
          </div>

          {/* Warning */}
          <div className="flex gap-3 items-start bg-amber-50 border border-amber-200 rounded-lg p-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900">
              <p className="font-bold">Importante</p>
              <ul className="mt-1.5 space-y-1 text-xs list-disc list-outside pl-4">
                <li>El tiempo ya está corriendo.</li>
                <li>Cuando pasas a otra pregunta, no puedes volver a las que ya respondiste.</li>
                <li>Si el tiempo se acaba, se envía lo que hayas respondido.</li>
                <li>No recargues la página: perderías las respuestas marcadas.</li>
              </ul>
            </div>
          </div>
          </div>
        </div>

        <div className="flex-none p-3 border-t bg-muted/20">
          <Button
            onClick={onStart}
            className="w-full bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold"
          >
            Entendido, ir a las preguntas
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
