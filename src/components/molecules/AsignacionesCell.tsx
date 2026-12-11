"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/molecules/ConfirmDialog";
import { CalendarDays, Loader2, PlusCircle, Unlink } from "lucide-react";
import { CodigoSesion } from "@/components/molecules/CodigoSesion";
import { cn } from "@/lib/utils";
import { getEstadoAsignacion, type EstadoAsignacion } from "@/lib/asignaciones";
import { getEffectiveDates, utcToLocalInput, localInputToISO } from "@/lib/effective-dates";

export interface AsignacionRow {
  activa: boolean;
  codigoAcceso: string | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  evaluacion: {
    id: string;
    nombre: string;
    activa: boolean;
    fechaInicio: string | null;
    fechaFin: string | null;
  };
}

interface Props {
  fichaId: string;
  fichaNumero: string;
  asignaciones: AsignacionRow[];
  evaluaciones: { id: string; nombre: string }[];
}

const ESTADOS: Record<EstadoAsignacion, { label: string; className: string }> = {
  activa: { label: "Activa", className: "bg-sena-green-dark text-white border-transparent" },
  inactiva: { label: "Inactiva", className: "text-sena-gray-dark/70" },
  evaluacion_inactiva: { label: "Eval. inactiva", className: "text-sena-gray-dark/70" },
  programada: { label: "Programada", className: "border-amber-400 text-amber-600" },
  vencida: { label: "Vencida", className: "border-red-300 text-red-600" },
};

const formatFecha = (fecha: Date | null, vacio: string) =>
  fecha
    ? fecha.toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" })
    : vacio;

/** Dialog state: `evaluacionId` null means a new assignment. */
interface Formulario {
  evaluacionId: string | null;
  seleccion: string;
  fechaInicio: string;
  fechaFin: string;
}

export function AsignacionesCell({ fichaId, fichaNumero, asignaciones, evaluaciones }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<Formulario | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const asignadas = new Set(asignaciones.map((a) => a.evaluacion.id));
  const disponibles = evaluaciones.filter((e) => !asignadas.has(e.id));
  const base = `/api/instructor/fichas/${fichaId}/asignaciones`;

  const enviar = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "No se pudo guardar la asignación");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const guardar = async () => {
    if (!form) return;
    const fechas = {
      fechaInicio: localInputToISO(form.fechaInicio),
      fechaFin: localInputToISO(form.fechaFin),
    };
    const ok = form.evaluacionId
      ? await enviar(`${base}/${form.evaluacionId}`, "PATCH", fechas)
      : await enviar(base, "POST", { evaluacionId: form.seleccion, ...fechas });
    if (ok) setForm(null);
  };

  return (
    <div className="space-y-2 min-w-[240px]">
      {asignaciones.length === 0 && (
        <p className="text-xs text-sena-gray-dark/70">Sin evaluaciones asignadas</p>
      )}
      {asignaciones.map((a) => {
        const estado = ESTADOS[getEstadoAsignacion(a, a.evaluacion, new Date())];
        const { fechaInicio, fechaFin } = getEffectiveDates(a, a.evaluacion);
        return (
          <div key={a.evaluacion.id} className="space-y-1">
          <div className="flex items-center gap-2">
            <Switch
              checked={a.activa}
              disabled={busy}
              onCheckedChange={(activa) =>
                enviar(`${base}/${a.evaluacion.id}`, "PATCH", { activa })
              }
              title={a.activa ? "Desactivar asignación" : "Activar asignación"}
              className="data-[state=checked]:bg-sena-green-dark"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-sena-blue max-w-[220px] truncate">
                {a.evaluacion.nombre}
              </p>
              {(fechaInicio || fechaFin) && (
                <p className="text-[11px] text-sena-gray-dark/70">
                  {formatFecha(fechaInicio, "sin inicio")} – {formatFecha(fechaFin, "sin fin")}
                </p>
              )}
            </div>
            <Badge variant="outline" className={cn("text-[10px]", estado.className)}>
              {estado.label}
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              title="Fechas de la asignación"
              className="h-7 w-7 text-sena-blue"
              onClick={() => {
                setError(null);
                setForm({
                  evaluacionId: a.evaluacion.id,
                  seleccion: a.evaluacion.id,
                  fechaInicio: utcToLocalInput(a.fechaInicio),
                  fechaFin: utcToLocalInput(a.fechaFin),
                });
              }}
            >
              <CalendarDays size={14} />
            </Button>
            <ConfirmDialog
              trigger={
                <Button
                  variant="ghost"
                  size="icon"
                  title="Quitar asignación"
                  className="h-7 w-7 text-red-500 hover:bg-red-50"
                >
                  <Unlink size={14} />
                </Button>
              }
              title="¿Quitar asignación?"
              description={`La ficha ${fichaNumero} dejará de presentar "${a.evaluacion.nombre}". La ficha, sus aprendices y los resultados registrados se conservan.`}
              confirmLabel="Sí, quitar"
              onConfirm={() => enviar(`${base}/${a.evaluacion.id}`, "DELETE")}
            />
          </div>
          <CodigoSesion
            codigo={a.codigoAcceso}
            disabled={busy}
            onCambiar={(codigo) => enviar(`${base}/${a.evaluacion.id}`, "PATCH", { codigo })}
          />
          </div>
        );
      })}

      {disponibles.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 gap-1 text-xs text-sena-green-dark"
          onClick={() => {
            setError(null);
            setForm({ evaluacionId: null, seleccion: "", fechaInicio: "", fechaFin: "" });
          }}
        >
          <PlusCircle size={13} /> Asignar evaluación
        </Button>
      )}
      {error && !form && <p className="text-xs text-red-600">{error}</p>}

      <Dialog open={!!form} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sena-blue">
              {form?.evaluacionId ? "Fechas de la asignación" : "Asignar evaluación"} — ficha{" "}
              {fichaNumero}
            </DialogTitle>
          </DialogHeader>
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          {form && (
            <div className="grid gap-4 py-2">
              {!form.evaluacionId && (
                <div className="grid gap-1.5">
                  <Label className="font-semibold text-sena-blue text-xs">Evaluación *</Label>
                  <Select
                    value={form.seleccion}
                    onValueChange={(seleccion) => setForm({ ...form, seleccion })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar..." />
                    </SelectTrigger>
                    <SelectContent>
                      {disponibles.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {(["fechaInicio", "fechaFin"] as const).map((campo) => (
                <div key={campo} className="grid gap-1.5">
                  <Label className="font-semibold text-sena-blue text-xs">
                    {campo === "fechaInicio" ? "Inicio" : "Fin"} de vigencia (opcional —
                    sobreescribe evaluación)
                  </Label>
                  <Input
                    type="datetime-local"
                    value={form[campo]}
                    onChange={(e) => setForm({ ...form, [campo]: e.target.value })}
                  />
                </div>
              ))}
              <p className="text-xs text-sena-gray-dark/70">
                Las respuestas correctas se publican cuando la evaluación se cierra para todas las
                fichas que la tienen y nadie la presenta: una ficha abierta o sin fecha de fin las
                retiene para todas.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={busy}>
              Cancelar
            </Button>
            <Button
              onClick={guardar}
              disabled={busy || !form?.seleccion}
              className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
