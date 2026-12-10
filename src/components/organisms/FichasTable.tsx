"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/molecules/ConfirmDialog";
import Link from "next/link";
import { Pencil, Trash2, Loader2, ExternalLink, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { AsignacionesCell, type AsignacionRow } from "@/components/molecules/AsignacionesCell";

interface Ficha {
  id: string;
  numero: string;
  programa: string;
  descripcion: string | null;
  asignaciones: AsignacionRow[];
  _count: {
    resultados: number;
    aprendices: number;
  };
}

interface FichasTableProps {
  fichas: Ficha[];
  evaluaciones: { id: string; nombre: string }[];
}

export function FichasTable({ fichas, evaluaciones }: FichasTableProps) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [editingFicha, setEditingFicha] = useState<Ficha | null>(null);
  const [editForm, setEditForm] = useState({
    numero: "",
    programa: "",
    descripcion: "",
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const openEdit = (ficha: Ficha) => {
    setSaveError(null);
    setEditingFicha(ficha);
    setEditForm({
      numero: ficha.numero,
      programa: ficha.programa,
      descripcion: ficha.descripcion ?? "",
    });
  };

  const handleEdit = async () => {
    if (!editingFicha) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/instructor/fichas/${editingFicha.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      if (!res.ok) {
        const data = await res.json();
        setSaveError(data.error ?? "Error al actualizar");
        return;
      }
      setEditingFicha(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      const res = await fetch(`/api/instructor/fichas/${id}`, { method: "DELETE" });
      if (res.ok) {
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error ?? "No se pudo eliminar la ficha");
      }
    } finally {
      setDeleting(null);
    }
  };

  if (fichas.length === 0) {
    return (
      <div className="text-center py-16 text-sena-gray-dark/70">
        <p className="font-semibold">No hay fichas registradas.</p>
        <p className="text-sm mt-1">Crea una ficha y asígnala a una evaluación.</p>
      </div>
    );
  }

  return (
    <>
      <div className="rounded-xl border border-sena-gray-dark/10 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-sena-gray-light/50 hover:bg-sena-gray-light/50">
              <TableHead className="font-bold text-sena-blue">Número</TableHead>
              <TableHead className="font-bold text-sena-blue">Programa</TableHead>
              <TableHead className="font-bold text-sena-blue">Evaluaciones asignadas</TableHead>
              <TableHead className="font-bold text-sena-blue text-center hidden md:table-cell">Aprendices</TableHead>
              <TableHead className="font-bold text-sena-blue text-center hidden md:table-cell">Resultados</TableHead>
              <TableHead className="font-bold text-sena-blue text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fichas.map((ficha) => {
              return (
                <TableRow
                  key={ficha.id}
                  className={cn(
                    "transition-colors",
                    deleting === ficha.id &&
                      "opacity-40 pointer-events-none"
                  )}
                >
                  <TableCell>
                    <Link
                      href={`/instructor/fichas/${ficha.id}`}
                      className="inline-flex items-center gap-1 font-bold text-sena-blue text-base font-mono hover:underline"
                    >
                      {ficha.numero}
                      <ExternalLink size={11} className="opacity-40" />
                    </Link>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm text-sena-gray-dark/80 max-w-[200px] md:max-w-[130px] 2xl:max-w-[200px] truncate">
                      {ficha.programa}
                    </p>
                  </TableCell>
                  <TableCell>
                    <AsignacionesCell
                      fichaId={ficha.id}
                      fichaNumero={ficha.numero}
                      asignaciones={ficha.asignaciones}
                      evaluaciones={evaluaciones}
                    />
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-center">
                    <span className="font-bold text-sena-blue">
                      {ficha._count.aprendices}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-center">
                    <span className="font-bold text-sena-blue">
                      {ficha._count.resultados}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/instructor/fichas/${ficha.id}`}
                        title="Ver aprendices y resultados"
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-sena-green-dark hover:bg-sena-green/5"
                        >
                          <Users size={15} />
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Editar ficha"
                        className="h-8 w-8 text-sena-blue hover:bg-sena-blue/5"
                        onClick={() => openEdit(ficha)}
                      >
                        <Pencil size={15} />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Eliminar ficha"
                            className="h-8 w-8 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 size={15} />
                          </Button>
                        }
                        title="¿Eliminar ficha?"
                        description={`Eliminar la ficha ${ficha.numero} también eliminará todos sus aprendices y resultados registrados. Esta acción no se puede deshacer.`}
                        confirmLabel="Sí, eliminar"
                        onConfirm={() => handleDelete(ficha.id)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Edit dialog */}
      <Dialog open={!!editingFicha} onOpenChange={(open) => !open && setEditingFicha(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sena-blue">
              Editar ficha {editingFicha?.numero}
            </DialogTitle>
          </DialogHeader>

          {saveError && (
            <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">
              {saveError}
            </div>
          )}

          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label className="font-semibold text-sena-blue text-xs">
                Número de ficha *
              </Label>
              <Input
                value={editForm.numero}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, numero: e.target.value }))
                }
                placeholder="Ej: 2501234"
              />
            </div>
            <div className="grid gap-1.5">
              <Label className="font-semibold text-sena-blue text-xs">
                Programa de formación *
              </Label>
              <Input
                value={editForm.programa}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, programa: e.target.value }))
                }
                placeholder="Ej: Tecnólogo en Redes..."
              />
            </div>
            <div className="grid gap-1.5">
              <Label className="font-semibold text-sena-blue text-xs">
                Descripción (opcional)
              </Label>
              <Input
                value={editForm.descripcion}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, descripcion: e.target.value }))
                }
                placeholder="Nota adicional..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditingFicha(null)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleEdit}
              disabled={
                saving ||
                !editForm.numero.trim() ||
                !editForm.programa.trim()
              }
              className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {saving ? "Guardando..." : "Guardar cambios"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
