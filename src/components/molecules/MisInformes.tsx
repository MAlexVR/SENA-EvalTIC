"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { descargarInforme } from "@/lib/descargar-informe";
import { AlertCircle, FileDown, Loader2 } from "lucide-react";

interface Informe {
  id: string;
  evaluacion: string;
  intento: number;
  presentadoEn: string;
}

const CAMPOS = [
  ["ficha", "Número de ficha"],
  ["cedula", "Número de documento"],
  ["codigo", "Código actual de la sesión"],
] as const;

/** Fetches a past report, also once the ficha is no longer open. */
export function MisInformes() {
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState({ ficha: "", cedula: "", codigo: "" });
  const [informes, setInformes] = useState<Informe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const intentar = async (tarea: () => Promise<void>) => {
    setOcupado(true);
    setError(null);
    try {
      await tarea();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión. Intenta de nuevo.");
    } finally {
      setOcupado(false);
    }
  };

  const buscar = () =>
    intentar(async () => {
      const res = await fetch("/api/evaluacion/mis-informes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...datos, ficha: datos.ficha.trim(), cedula: datos.cedula.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo buscar.");
      setInformes(data.informes);
    });

  if (!abierto) {
    return (
      <Button
        variant="outline"
        onClick={() => setAbierto(true)}
        className="w-full gap-2 border-sena-blue/30 text-sena-blue"
      >
        <FileDown className="w-4 h-4" />
        Descargar el informe de una evaluación
      </Button>
    );
  }

  return (
    <form
      className="rounded-lg border border-sena-gray-dark/15 bg-white p-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        buscar();
      }}
    >
      <h3 className="font-bold text-sena-blue">Descargar el informe de una evaluación</h3>
      {CAMPOS.map(([campo, etiqueta]) => (
        <div key={campo} className="space-y-1">
          <Label htmlFor={`informe-${campo}`} className="text-sm font-semibold text-sena-blue">
            {etiqueta}
          </Label>
          <Input
            id={`informe-${campo}`}
            autoComplete="off"
            required={campo !== "codigo"}
            value={datos[campo]}
            onChange={(e) => {
              setDatos({ ...datos, [campo]: e.target.value });
              setInformes(null);
            }}
          />
        </div>
      ))}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {informes?.length === 0 && (
        <p role="status" className="text-sm text-sena-gray-dark">
          No encontramos informes con esos datos. Pide a tu instructor el código actual de la sesión: los
          anteriores ya no abren informes.
        </p>
      )}
      {informes?.map((i) => (
        <Button
          key={i.id}
          type="button"
          variant="outline"
          disabled={ocupado}
          onClick={() => intentar(() => descargarInforme(i.id, datos.cedula.trim(), datos.codigo))}
          className="w-full h-auto justify-start gap-2 whitespace-normal py-2 text-left"
        >
          <FileDown className="w-4 h-4 shrink-0" />
          <span>
            {i.evaluacion} · intento {i.intento} ·{" "}
            {new Date(i.presentadoEn).toLocaleDateString("es-CO")}
          </span>
        </Button>
      ))}

      <Button
        type="submit"
        disabled={ocupado}
        className="w-full bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2"
      >
        {ocupado && <Loader2 className="w-4 h-4 animate-spin" />}
        Buscar mis informes
      </Button>
    </form>
  );
}
