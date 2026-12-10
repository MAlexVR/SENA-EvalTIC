"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ChevronLeft, ChevronRight, FileDown, GripVertical, Loader2, Plus, Save, Trash2, Upload,
} from "lucide-react";
import { PreguntaForm, newBlankPregunta } from "@/components/organisms/PreguntaForm";
import { PreguntaPreview } from "@/components/molecules/PreguntaPreview";
import { JsonUploader } from "@/components/molecules/JsonUploader";
import { AvisosCobertura, TablaCobertura } from "@/components/molecules/CoberturaBanco";
import { useAvisoCambios } from "@/hooks/use-aviso-cambios";
import {
  TIPOS,
  coberturaBanco,
  filtrarPreguntas,
  paraEditor,
  paraGuardar,
  textoPregunta,
  type PreguntaBanco,
} from "@/lib/banco-preguntas";
import { cn } from "@/lib/utils";
import { textoPlano } from "@/lib/markdown";
import { TIPO_LABELS, type Pregunta, type TipoPregunta } from "@/types/preguntas";
import type { ResultadoAprendizaje } from "@/lib/resultados-aprendizaje";

const POR_PAGINA = 50;
const SELECT = "h-9 min-w-0 rounded-md border border-input bg-white px-2 text-sm";

const ANCHO = "(min-width: 1280px)";
function suscribirAncho(avisar: () => void) {
  const consulta = window.matchMedia(ANCHO);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}
const usePantallaAncha = () =>
  useSyncExternalStore(suscribirAncho, () => window.matchMedia(ANCHO).matches, () => false);

function Fila({
  pregunta,
  numero,
  activa,
  onEdit,
  onDelete,
}: {
  pregunta: PreguntaBanco;
  numero: number;
  activa: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: pregunta.id });
  const detalle = [
    TIPO_LABELS[pregunta.tipo as TipoPregunta] ?? pregunta.tipo,
    pregunta.tema,
    pregunta.codigoRA && `RA ${pregunta.codigoRA}`,
  ].filter(Boolean);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-start gap-2 border-b border-sena-gray-dark/10 px-2 py-2.5 last:border-b-0",
        activa ? "bg-sena-gray-light" : "bg-white",
        isDragging && "opacity-60 shadow-lg",
      )}
    >
      <button
        {...attributes}
        {...listeners}
        className="-my-1 shrink-0 cursor-grab touch-none px-1 py-2 text-sena-gray-dark/70 hover:text-sena-gray-dark active:cursor-grabbing"
        aria-label={`Mover la pregunta ${numero}`}
      >
        <GripVertical size={16} />
      </button>
      <span className="mt-0.5 w-8 shrink-0 text-right text-xs tabular-nums text-sena-gray-dark/70">
        {numero}
      </span>
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <span className="line-clamp-2 text-sm text-sena-gray-dark">
          {textoPlano(textoPregunta(pregunta)) || <em>Sin texto</em>}
        </span>
        <span className="mt-0.5 block text-xs text-sena-gray-dark/70">{detalle.join(" · ")}</span>
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-10 w-10 shrink-0 text-sena-gray-dark/70 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
        onClick={onDelete}
        aria-label={`Eliminar la pregunta ${numero}`}
      >
        <Trash2 size={14} />
      </Button>
    </li>
  );
}

interface PreguntasEditorProps {
  resultadosAprendizaje: ResultadoAprendizaje[];
  distribucion: Record<string, number>;
  evaluacionId: string;
  evaluacionNombre: string;
  initialPreguntas: PreguntaBanco[];
}

export function PreguntasEditor({
  evaluacionId,
  evaluacionNombre,
  initialPreguntas,
  resultadosAprendizaje,
  distribucion,
}: PreguntasEditorProps) {
  const [preguntas, setPreguntas] = useState<PreguntaBanco[]>(() => initialPreguntas.map(paraEditor));
  const [guardadas, setGuardadas] = useState(preguntas);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [horaGuardado, setHoraGuardado] = useState<string | null>(null);

  const [filtros, setFiltros] = useState({ texto: "", tipo: "", tema: "", ra: "" });
  const [pagina, setPagina] = useState(1);
  const [editando, setEditando] = useState<PreguntaBanco | null>(null);
  const [borrador, setBorrador] = useState<PreguntaBanco | null>(null);
  const [pestana, setPestana] = useState<"editar" | "vista">("editar");
  const [importando, setImportando] = useState(false);
  const ancha = usePantallaAncha();

  const hayCambios = preguntas !== guardadas;
  useAvisoCambios(hayCambios || borrador !== null);

  const codigosRA = resultadosAprendizaje.map((r) => r.codigo);
  const multi = codigosRA.length > 1;
  const cobertura = useMemo(
    () => coberturaBanco(preguntas, distribucion, resultadosAprendizaje.map((r) => r.codigo)),
    [preguntas, distribucion, resultadosAprendizaje],
  );
  const temas = useMemo(
    () => [...new Set(preguntas.map((p) => p.tema).filter(Boolean) as string[])].sort(),
    [preguntas],
  );
  const filtradas = useMemo(() => filtrarPreguntas(preguntas, filtros), [preguntas, filtros]);
  const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const actual = Math.min(pagina, paginas);
  const visibles = filtradas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA);
  const posicion = useMemo(() => new Map(preguntas.map((p, i) => [p.id, i + 1])), [preguntas]);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const filtrar = (cambio: Partial<typeof filtros>) => {
    setFiltros((f) => ({ ...f, ...cambio }));
    setPagina(1);
  };

  const abrir = (p: PreguntaBanco | null) => {
    if (borrador && !window.confirm("La pregunta abierta tiene cambios sin aplicar. ¿Descartarlos?")) return;
    setBorrador(null);
    setPestana("editar");
    setEditando(p);
  };
  const cerrar = () => abrir(null);

  const alCambiar = useCallback((p: Pregunta) => setBorrador(p as unknown as PreguntaBanco), []);

  const aplicar = (p: Pregunta) => {
    const nueva = p as unknown as PreguntaBanco;
    const existe = preguntas.some((x) => x.id === nueva.id);
    const lista = existe
      ? preguntas.map((x) => (x.id === nueva.id ? nueva : x))
      : [...preguntas, nueva];
    setPreguntas(lista);
    if (!existe) {
      setFiltros({ texto: "", tipo: "", tema: "", ra: "" });
      setPagina(Math.ceil(lista.length / POR_PAGINA));
    }
    setBorrador(null);
    setEditando(null);
  };

  const eliminar = (p: PreguntaBanco) => {
    if (!window.confirm(`¿Quitar la pregunta ${posicion.get(p.id)} del banco? Se aplica al guardar.`)) return;
    setPreguntas((prev) => prev.filter((x) => x.id !== p.id));
    if (editando?.id === p.id) {
      setBorrador(null);
      setEditando(null);
    }
  };

  const moverDe = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPreguntas((prev) =>
      arrayMove(
        prev,
        prev.findIndex((p) => p.id === active.id),
        prev.findIndex((p) => p.id === over.id),
      ),
    );
  };

  const guardar = async () => {
    const enviadas = preguntas;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/instructor/evaluaciones/${evaluacionId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preguntas: enviadas.map(paraGuardar) }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setSaveError(d.error ?? `Error ${res.status}`);
        return;
      }
      // Edits made while saving stay marked as pending
      setGuardadas(enviadas);
      setHoraGuardado(new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }));
    } catch {
      setSaveError("sin conexión con el servidor");
    } finally {
      setSaving(false);
    }
  };

  const plantilla = `plantilla-preguntas-${evaluacionNombre.toLowerCase().replace(/\s+/g, "-").slice(0, 40)}.json`;
  const titulo = editando
    ? posicion.has(editando.id)
      ? `Pregunta ${posicion.get(editando.id)}`
      : "Pregunta nueva"
    : "";

  const panel = editando && (
    <div className="min-w-0 space-y-3">
      <div className="flex gap-4 border-b border-sena-gray-dark/10 text-sm" role="tablist">
        {([["editar", "Editar"], ["vista", "Vista del aprendiz"]] as const).map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={pestana === valor}
            onClick={() => setPestana(valor)}
            className={cn(
              "-mb-px border-b-2 pb-2",
              pestana === valor
                ? "border-sena-green-dark font-semibold text-sena-blue"
                : "border-transparent text-sena-gray-dark/70",
            )}
          >
            {etiqueta}
          </button>
        ))}
      </div>
      {/* The form stays mounted so the preview never discards the draft */}
      <div className={cn("space-y-4", pestana !== "editar" && "hidden")}>
        <PreguntaForm
          key={editando.id}
          pregunta={editando as unknown as Pregunta}
          resultadosAprendizaje={resultadosAprendizaje}
          onSave={aplicar}
          onCancel={cerrar}
          onChange={alCambiar}
        />
      </div>
      {pestana === "vista" && <PreguntaPreview pregunta={paraGuardar(borrador ?? editando)} />}
    </div>
  );

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "sticky -top-4 z-20 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5 md:-top-6",
          saveError
            ? "border-red-300 bg-red-50"
            : hayCambios
              ? "border-amber-300 bg-amber-50"
              : "border-sena-gray-dark/10 bg-white",
        )}
      >
        <p className="mr-auto text-sm" role="status">
          {saving ? (
            "Guardando…"
          ) : saveError ? (
            <span className="text-red-800">No se guardó ({saveError}). Tus cambios siguen aquí.</span>
          ) : hayCambios ? (
            <span className="font-semibold text-amber-900">Cambios sin guardar</span>
          ) : horaGuardado ? (
            <span className="text-sena-green-dark">Banco guardado a las {horaGuardado}</span>
          ) : (
            <span className="text-sena-gray-dark/70">Sin cambios pendientes</span>
          )}
        </p>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setImportando(true)}>
          <Upload size={14} /> Importar JSON
        </Button>
        <Button variant="outline" size="sm" className="gap-1.5" asChild>
          <a href={`/api/instructor/evaluaciones/${evaluacionId}/preguntas`} title="Descarga el banco tal como está guardado">
            <FileDown size={14} /> Descargar
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => abrir(newBlankPregunta("seleccion_unica") as unknown as PreguntaBanco)}
        >
          <Plus size={14} /> Nueva pregunta
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={guardar}
          disabled={!hayCambios || saving}
          className="gap-1.5 bg-sena-green-dark font-bold text-white hover:bg-sena-green-dark/90"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          Guardar banco
        </Button>
      </div>

      <AvisosCobertura cobertura={cobertura} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(26rem,38rem)]">
        <section className="min-w-0 space-y-3" aria-label="Preguntas del banco">
          <div className="flex flex-wrap gap-2">
            <Input
              type="search"
              value={filtros.texto}
              onChange={(e) => filtrar({ texto: e.target.value })}
              placeholder="Buscar en preguntas y opciones"
              aria-label="Buscar preguntas"
              className="h-9 basis-full bg-white 2xl:basis-48 2xl:flex-1"
            />
            <select className={SELECT} value={filtros.tipo} onChange={(e) => filtrar({ tipo: e.target.value })} aria-label="Filtrar por tipo">
              <option value="">Todos los tipos</option>
              {TIPOS.filter((t) => preguntas.some((p) => p.tipo === t)).map((t) => (
                <option key={t} value={t}>
                  {TIPO_LABELS[t]} ({preguntas.filter((p) => p.tipo === t).length})
                </option>
              ))}
            </select>
            {temas.length > 0 && (
              <select className={cn(SELECT, "max-w-56")} value={filtros.tema} onChange={(e) => filtrar({ tema: e.target.value })} aria-label="Filtrar por tema">
                <option value="">Todos los temas</option>
                {temas.map((t) => (
                  <option key={t} value={t}>
                    {t} ({preguntas.filter((p) => p.tema === t).length})
                  </option>
                ))}
              </select>
            )}
            {multi && (
              <select className={SELECT} value={filtros.ra} onChange={(e) => filtrar({ ra: e.target.value })} aria-label="Filtrar por resultado de aprendizaje">
                <option value="">Todos los RA</option>
                {codigosRA.map((c) => (
                  <option key={c} value={c}>
                    RA {c} ({preguntas.filter((p) => p.codigoRA === c).length})
                  </option>
                ))}
                <option value="sin">Sin RA, no se presentan ({preguntas.filter((p) => !p.codigoRA).length})</option>
              </select>
            )}
          </div>

          <p className="text-xs text-sena-gray-dark/70 tabular-nums" role="status">
            {filtradas.length === preguntas.length
              ? `${preguntas.length} preguntas en el banco`
              : `${filtradas.length} de ${preguntas.length} preguntas coinciden`}
          </p>

          {visibles.length === 0 ? (
            <div className="rounded-lg border border-dashed border-sena-gray-dark/20 bg-white px-4 py-10 text-center text-sm text-sena-gray-dark/70">
              {preguntas.length === 0
                ? "El banco está vacío. Importa un archivo JSON o crea la primera pregunta."
                : "Ninguna pregunta coincide. Cambia la búsqueda o los filtros."}
            </div>
          ) : (
            // Stable id: the generated one differs between server and client
            <DndContext id="preguntas" sensors={sensors} collisionDetection={closestCenter} onDragEnd={moverDe}>
              <SortableContext items={visibles.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                <ul className="overflow-hidden rounded-lg border border-sena-gray-dark/10">
                  {visibles.map((p) => (
                    <Fila
                      key={p.id}
                      pregunta={p}
                      numero={posicion.get(p.id)!}
                      activa={editando?.id === p.id}
                      onEdit={() => abrir(p)}
                      onDelete={() => eliminar(p)}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}

          {paginas > 1 && (
            <nav className="flex items-center justify-between text-sm" aria-label="Páginas">
              <Button type="button" variant="outline" size="sm" disabled={actual === 1} onClick={() => setPagina(actual - 1)}>
                <ChevronLeft size={14} /> Anterior
              </Button>
              <span className="tabular-nums text-sena-gray-dark/70">
                {(actual - 1) * POR_PAGINA + 1}-{Math.min(actual * POR_PAGINA, filtradas.length)} de {filtradas.length}
              </span>
              <Button type="button" variant="outline" size="sm" disabled={actual === paginas} onClick={() => setPagina(actual + 1)}>
                Siguiente <ChevronRight size={14} />
              </Button>
            </nav>
          )}
        </section>

        {ancha ? (
          <aside className="sticky top-14 max-h-[calc(100vh-6rem)] min-w-0 self-start overflow-y-auto rounded-lg border border-sena-gray-dark/10 bg-white p-4">
            <h2 className="mb-3 text-base font-semibold text-sena-blue">
              {titulo || "Lo que recibe cada aprendiz"}
            </h2>
            {panel ?? (
              <>
                <TablaCobertura cobertura={cobertura} />
                <p className="mt-4 text-sm text-sena-gray-dark/70">
                  Elige una pregunta de la lista para editarla aquí.
                </p>
              </>
            )}
          </aside>
        ) : (
          <details className="rounded-lg border border-sena-gray-dark/10 bg-white p-4">
            <summary className="cursor-pointer text-sm font-semibold text-sena-blue">
              Lo que recibe cada aprendiz
            </summary>
            <div className="pt-3">
              <TablaCobertura cobertura={cobertura} />
            </div>
          </details>
        )}
      </div>

      <Dialog open={!ancha && !!editando} onOpenChange={(o) => !o && cerrar()}>
        <DialogContent className="max-h-[100dvh] max-w-full grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-h-[92vh] sm:max-w-2xl" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="text-sena-blue">{titulo}</DialogTitle>
          </DialogHeader>
          {panel}
        </DialogContent>
      </Dialog>

      <Dialog open={importando} onOpenChange={setImportando}>
        <DialogContent className="max-h-[92vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="text-sena-blue">Importar preguntas desde JSON</DialogTitle>
          </DialogHeader>
          <JsonUploader
            existentes={preguntas}
            codigosRA={codigosRA}
            onPreguntasLoad={(p) => {
              setPreguntas(p.map(paraEditor));
              setBorrador(null);
              setEditando(null);
              setPagina(1);
            }}
          />
          <p className="text-xs text-sena-gray-dark/70">
            Lo importado se guarda cuando pulses «Guardar banco».
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
