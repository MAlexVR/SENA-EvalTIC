"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/molecules/ConfirmDialog";
import { Pencil, Trash2, Users2, BarChart2, FlaskConical, ListChecks, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEvaluacionStore } from "@/stores/evaluacion-store";

interface Evaluacion {
  id: string;
  nombre: string;
  competencia: string;
  activa: boolean;
  fechaInicio: string | null;
  fechaFin: string | null;
  _count: {
    asignaciones: number;
    resultados: number;
  };
}

interface EvaluacionesTableProps {
  evaluaciones: Evaluacion[];
}

function getEstadoBadge(activa: boolean, fechaInicio: string | null, fechaFin: string | null) {
  const now = new Date();
  if (activa) {
    if (fechaFin && new Date(fechaFin) < now) {
      return <Badge className="bg-amber-50 text-amber-700 border-amber-200 border">Vencida</Badge>;
    }
    return <Badge className="bg-sena-green/10 text-sena-green-dark border-sena-green/30 border font-semibold">Activa</Badge>;
  }
  if (fechaInicio && new Date(fechaInicio) > now) {
    return <Badge className="bg-blue-50 text-blue-700 border-blue-200 border">Programada</Badge>;
  }
  return <Badge variant="secondary" className="text-sena-gray-dark/70">Inactiva</Badge>;
}

export function EvaluacionesTable({ evaluaciones }: EvaluacionesTableProps) {
  const router = useRouter();
  const [toggling, setToggling] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const iniciarEvaluacion = useEvaluacionStore((s) => s.iniciarEvaluacion);

  const handleToggle = async (id: string) => {
    setToggling(id);
    await fetch(`/api/instructor/evaluaciones/${id}/toggle-active`, { method: "PATCH" });
    router.refresh();
    setToggling(null);
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    const res = await fetch(`/api/instructor/evaluaciones/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "No se pudo eliminar la evaluación");
    }
    router.refresh();
    setDeleting(null);
  };

  const handleProbar = async (id: string) => {
    setTesting(id);
    try {
      const res = await fetch(`/api/instructor/evaluaciones/${id}/prueba`, { method: "POST" });
      if (!res.ok) {
        const d = await res.json();
        alert(d.error ?? "No se pudo iniciar el modo prueba");
        return;
      }
      const data = await res.json();
      iniciarEvaluacion(
        data.preguntas,
        data.tiempoLimite,
        null,
        data.evaluacionId,
        data.intentoNumero,
        data.aprendizInfo,
        true,
        data.umbralAntiplagio ?? null,
      );
      router.push("/evaluacion");
    } finally {
      setTesting(null);
    }
  };

  if (evaluaciones.length === 0) {
    return (
      <div className="text-center py-16 text-sena-gray-dark/70">
        <p className="font-semibold">No hay evaluaciones registradas.</p>
        <p className="text-sm mt-1">Crea la primera usando el botón "Nueva Evaluación".</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-sena-gray-dark/10 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-sena-gray-light/50 hover:bg-sena-gray-light/50">
            <TableHead className="font-bold text-sena-blue">Nombre</TableHead>
            <TableHead className="font-bold text-sena-blue hidden lg:table-cell">Competencia</TableHead>
            <TableHead className="font-bold text-sena-blue text-center hidden sm:table-cell">Fichas</TableHead>
            <TableHead className="font-bold text-sena-blue text-center hidden sm:table-cell">Resultados</TableHead>
            <TableHead className="font-bold text-sena-blue hidden md:table-cell">Estado</TableHead>
            <TableHead className="font-bold text-sena-blue text-center">Activa</TableHead>
            <TableHead className="font-bold text-sena-blue text-right">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {evaluaciones.map((ev) => (
            <TableRow
              key={ev.id}
              className={cn(
                "transition-colors",
                deleting === ev.id && "opacity-40 pointer-events-none"
              )}
            >
              <TableCell className="whitespace-normal">
                <div className="break-words">
                  <p className="font-semibold text-sena-blue text-sm">{ev.nombre}</p>
                  {(ev.fechaInicio || ev.fechaFin) && (
                    <p className="text-[11px] text-sena-gray-dark/70 mt-0.5">
                      {ev.fechaInicio
                        ? new Date(ev.fechaInicio).toLocaleDateString("es-CO")
                        : "—"}
                      {" → "}
                      {ev.fechaFin
                        ? new Date(ev.fechaFin).toLocaleDateString("es-CO")
                        : "Sin vencimiento"}
                    </p>
                  )}
                </div>
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <p className="text-xs text-sena-gray-dark/70 max-w-[220px] truncate">
                  {ev.competencia}
                </p>
              </TableCell>
              <TableCell className="text-center hidden sm:table-cell">
                <span className="inline-flex items-center gap-1 text-sm font-bold text-sena-blue">
                  <Users2 size={14} className="text-sena-green-dark" />
                  {ev._count.asignaciones}
                </span>
              </TableCell>
              <TableCell className="text-center hidden sm:table-cell">
                <span className="inline-flex items-center gap-1 text-sm font-bold text-sena-blue">
                  <BarChart2 size={14} className="text-sena-green-dark" />
                  {ev._count.resultados}
                </span>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                {getEstadoBadge(ev.activa, ev.fechaInicio, ev.fechaFin)}
              </TableCell>
              <TableCell className="text-center">
                <Switch
                  checked={ev.activa}
                  disabled={toggling === ev.id}
                  onCheckedChange={() => handleToggle(ev.id)}
                  title={ev.activa ? "Desactivar evaluación" : "Activar evaluación"}
                  className="data-[state=checked]:bg-sena-green-dark"
                />
              </TableCell>
              <TableCell className="text-right">
                <div className="ml-auto flex w-[5.25rem] flex-wrap items-center justify-end gap-1 sm:w-auto sm:flex-nowrap">
                  {/* Test mode */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 sm:h-8 sm:w-8 text-amber-600 hover:bg-amber-50"
                    title="Probar evaluación"
                    onClick={() => handleProbar(ev.id)}
                    disabled={testing === ev.id}
                  >
                    {testing === ev.id
                      ? <Loader2 size={14} className="animate-spin" />
                      : <FlaskConical size={14} />
                    }
                  </Button>
                  {/* Edit questions */}
                  <Link href={`/instructor/evaluaciones/${ev.id}/preguntas`}>
                    <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-8 sm:w-8 text-sena-green-dark hover:bg-sena-green/5" title="Editar preguntas">
                      <ListChecks size={15} />
                    </Button>
                  </Link>
                  {/* Edit evaluation */}
                  <Link href={`/instructor/evaluaciones/${ev.id}`} title="Editar evaluación">
                    <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-8 sm:w-8 text-sena-blue hover:bg-sena-blue/10">
                      <Pencil size={15} />
                    </Button>
                  </Link>
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon" title="Eliminar evaluación" className="h-10 w-10 sm:h-8 sm:w-8 text-red-500 hover:bg-red-50">
                        <Trash2 size={15} />
                      </Button>
                    }
                    title="¿Eliminar evaluación?"
                    description={`Esta acción eliminará "${ev.nombre}" y la quitará de sus fichas asignadas. Las fichas y sus aprendices se conservan; si tiene resultados registrados no se eliminará.`}
                    confirmLabel="Sí, eliminar"
                    onConfirm={() => handleDelete(ev.id)}
                  />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
