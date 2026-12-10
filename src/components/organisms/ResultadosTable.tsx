"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ResultadoBadge } from "@/components/molecules/ResultadoBadge";
import { RevisionAntiplagio } from "@/components/molecules/RevisionAntiplagio";
import { estadoRevision } from "@/lib/revision";
import { ResultadosRADetalle } from "@/components/molecules/ResultadosRADetalle";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { cn, fmtScore } from "@/lib/utils";

interface Resultado {
  id: string;
  nombres: string;
  apellidos: string;
  cedula: string;
  tipoDocumento: string;
  email: string;
  puntaje: number;
  aprobado: boolean;
  preguntasCorrectas: number;
  totalPreguntas: number;
  tiempoUsado: number;
  presentadoEn: string;
  resultadosRA?: unknown;
  incidenciasAntiplagio: number;
  anulada: boolean;
  paraRevision: boolean;
  revision: string | null;
  revisadaEn?: Date | string | null;
  eventosAntiplagio?: unknown;
  antesDeAnular?: unknown;
  ficha: {
    numero: string;
    programa: string;
  };
}

interface ResultadosTableProps {
  resultados: Resultado[];
  page: number;
  totalPages: number;
  total: number;
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

export function ResultadosTable({ resultados, page, totalPages, total }: ResultadosTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const goToPage = (p: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(p));
    router.push(`${pathname}?${params.toString()}`);
  };

  if (resultados.length === 0) {
    return (
      <div className="text-center py-16 text-sena-gray-dark/70">
        <p className="font-semibold">No hay resultados para mostrar.</p>
        <p className="text-sm mt-1">
          Aparecen cuando los aprendices envían una evaluación. Si usas filtros, prueba a limpiarlos.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-sena-gray-dark/10 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-sena-gray-light/50 hover:bg-sena-gray-light/50">
              <TableHead className="font-bold text-sena-blue hidden sm:table-cell">Fecha</TableHead>
              <TableHead className="font-bold text-sena-blue">Aprendiz</TableHead>
              <TableHead className="font-bold text-sena-blue hidden md:table-cell">
                Cédula
              </TableHead>
              <TableHead className="font-bold text-sena-blue hidden lg:table-cell">
                Ficha
              </TableHead>
              <TableHead className="font-bold text-sena-blue text-center">Puntaje</TableHead>
              <TableHead className="font-bold text-sena-blue text-center hidden sm:table-cell">Estado</TableHead>
              <TableHead className="font-bold text-sena-blue text-center">Antiplagio</TableHead>
              <TableHead className="font-bold text-sena-blue text-center hidden md:table-cell">
                Tiempo
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {resultados.map((r) => (
              <TableRow key={r.id} className="hover:bg-sena-gray-light/30">
                <TableCell className="hidden sm:table-cell text-xs text-sena-gray-dark/70 whitespace-normal min-w-[96px]">
                  {new Date(r.presentadoEn).toLocaleDateString("es-CO", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </TableCell>
                <TableCell>
                  <div className="whitespace-normal break-words">
                    <p className="font-semibold text-sena-blue text-sm">
                      {r.nombres} {r.apellidos}
                    </p>
                    <p className="text-xs text-sena-gray-dark/70 break-all">{r.email}</p>
                    <p className="text-xs text-sena-gray-dark/70 sm:hidden">
                      {new Date(r.presentadoEn).toLocaleDateString("es-CO")}
                    </p>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <p className="text-sm text-sena-gray-dark/70">
                    {r.tipoDocumento}: {r.cedula}
                  </p>
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <div>
                    <p className="text-sm font-semibold text-sena-blue">{r.ficha.numero}</p>
                    <p className="text-xs text-sena-gray-dark/70 max-w-[180px] truncate">
                      {r.ficha.programa}
                    </p>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <span
                    className={cn(
                      "text-xl font-black",
                      r.puntaje >= 65
                        ? "text-sena-green-dark"
                        : r.puntaje >= 40
                          ? "text-amber-600"
                          : "text-red-500",
                    )}
                  >
                    {fmtScore(r.puntaje)}%
                  </span>
                  <p className="text-[10px] text-sena-gray-dark/70">
                    {fmtScore(r.puntaje / 100 * r.totalPreguntas)}/{r.totalPreguntas}
                  </p>
                  <ResultadosRADetalle valor={r.resultadosRA} />
                    </TableCell>
                <TableCell className="text-center hidden sm:table-cell">
                  <ResultadoBadge aprobado={r.aprobado} size="sm" />
                </TableCell>
                <TableCell className="text-center">
                  {estadoRevision(r) ? (
                    <RevisionAntiplagio resultado={r} />
                  ) : (
                    <span className="text-xs tabular-nums text-sena-gray-dark/70">
                      {r.incidenciasAntiplagio || "—"}
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden md:table-cell text-center">
                  <span className="inline-flex items-center gap-1 text-xs text-sena-gray-dark/70">
                    <Clock size={12} />
                    {formatTime(r.tiempoUsado)}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-1">
          <p className="text-sm text-sena-gray-dark/70">
            Página {page} de {totalPages} ({total} registros)
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1}
              className="gap-1"
            >
              <ChevronLeft size={14} />
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages}
              className="gap-1"
            >
              Siguiente
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
