"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Upload, CheckCircle2, AlertCircle, FileDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  TIPOS,
  combinarBancos,
  validarImportacion,
  type ErrorImportacion,
  type PreguntaBanco,
} from "@/lib/banco-preguntas";
import { TIPO_LABELS } from "@/types/preguntas";

interface JsonUploaderProps {
  /** Receives the whole bank as it must stay after the import */
  onPreguntasLoad: (preguntas: PreguntaBanco[]) => void;
  /** Questions already in the bank: the user then chooses to append or replace */
  existentes?: PreguntaBanco[];
  codigosRA?: string[];
  className?: string;
}

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ERRORES = 50;

function leerArreglo(json: unknown): unknown[] {
  const preguntas = Array.isArray(json) ? json : (json as { preguntas?: unknown } | null)?.preguntas;
  if (Array.isArray(preguntas) && preguntas.length > 0) return preguntas;
  throw new Error('El archivo debe ser una lista de preguntas o tener la propiedad "preguntas" con al menos una.');
}

interface Lectura {
  nombre: string;
  preguntas: PreguntaBanco[];
  errores: ErrorImportacion[];
  aplicada: boolean;
}

export function JsonUploader({
  onPreguntasLoad,
  existentes = [],
  codigosRA = [],
  className,
}: JsonUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const aplicar = (leida: Lectura, bancoNuevo: PreguntaBanco[]) => {
    onPreguntasLoad(bancoNuevo);
    setLectura({ ...leida, aplicada: true });
  };

  const handleFile = async (file: File) => {
    setLectura(null);
    setError(null);
    if (!file.name.endsWith(".json") && file.type !== "application/json") {
      setError("El archivo debe ser de tipo JSON (.json).");
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setError("El archivo no puede superar los 5 MB.");
      return;
    }
    try {
      let json: unknown;
      try {
        json = JSON.parse(await file.text());
      } catch (e) {
        throw new Error(`El archivo no es JSON válido: ${(e as Error).message}`);
      }
      const { preguntas, errores } = validarImportacion(leerArreglo(json), codigosRA);
      const leida = { nombre: file.name, preguntas, errores, aplicada: false };
      if (errores.length === 0 && existentes.length === 0) aplicar(leida, preguntas);
      else setLectura(leida);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo leer el archivo.");
    }
  };

  const resumen = lectura
    ? TIPOS.map((tipo) => ({ tipo, n: lectura.preguntas.filter((p) => p.tipo === tipo).length }))
        .filter((t) => t.n > 0)
    : [];

  return (
    <div className={cn("space-y-3", className)}>
      <button
        type="button"
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const file = e.dataTransfer.files[0];
          if (file) handleFile(file);
        }}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex w-full flex-col items-center gap-1.5 rounded-lg border border-dashed p-5 text-center transition-colors",
          isDragOver
            ? "border-sena-green-dark bg-sena-green/5"
            : "border-sena-gray-dark/30 hover:border-sena-green-dark hover:bg-sena-green/5",
        )}
      >
        <Upload size={22} className="text-sena-gray-dark/70" />
        <span className="text-sm font-semibold text-sena-blue">
          {lectura ? "Elegir otro archivo JSON" : "Arrastra un archivo JSON o haz clic para elegirlo"}
        </span>
        <span className="text-xs text-sena-gray-dark/70">Máximo 5 MB</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />

      <p className="text-xs text-sena-gray-dark/70">
        ¿No tienes un archivo?{" "}
        <a
          href="/api/instructor/templates/preguntas"
          download="plantilla-preguntas.json"
          className="text-sena-blue underline underline-offset-2"
        >
          <FileDown size={11} className="inline mr-0.5 mb-0.5" />
          Descarga una plantilla de ejemplo
        </a>
      </p>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {lectura && lectura.errores.length > 0 && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 space-y-2">
          <p className="font-semibold">
            No se importó nada: {lectura.errores.length} de {lectura.preguntas.length} preguntas de {lectura.nombre} tienen errores.
          </p>
          <ul className="max-h-52 overflow-y-auto space-y-1 text-xs">
            {lectura.errores.slice(0, MAX_ERRORES).map((e) => (
              <li key={e.numero}>
                <strong>Pregunta {e.numero}{e.id ? ` (id ${e.id})` : ""}:</strong> {e.mensaje}
              </li>
            ))}
          </ul>
          {lectura.errores.length > MAX_ERRORES && (
            <p className="text-xs">Se muestran las primeras {MAX_ERRORES}.</p>
          )}
        </div>
      )}

      {lectura && lectura.errores.length === 0 && (
        <div className="rounded-md border border-sena-green-dark/30 bg-sena-green/5 p-3 text-sm space-y-2">
          <p className="flex items-center gap-2 font-semibold text-sena-blue">
            <CheckCircle2 size={16} className="text-sena-green-dark shrink-0" />
            {lectura.preguntas.length} preguntas {lectura.aplicada ? "cargadas" : "leídas sin errores"} desde {lectura.nombre}
          </p>
          <p className="text-xs text-sena-gray-dark/80">
            {resumen.map((t) => `${TIPO_LABELS[t.tipo]}: ${t.n}`).join(" · ")}
          </p>
          {!lectura.aplicada && (
            <div className="space-y-2 border-t border-sena-gray-dark/10 pt-2">
              <p className="text-xs text-sena-gray-dark/80">
                El banco ya tiene {existentes.length} preguntas. ¿Qué hago con las nuevas?
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white"
                  onClick={() => aplicar(lectura, combinarBancos(existentes, lectura.preguntas, "agregar"))}
                >
                  Agregar: quedan {existentes.length + lectura.preguntas.length}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-red-300 text-red-700 hover:bg-red-50"
                  onClick={() => aplicar(lectura, lectura.preguntas)}
                >
                  Reemplazar: quedan {lectura.preguntas.length}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
