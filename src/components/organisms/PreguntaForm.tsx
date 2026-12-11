"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertCircle, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { DecimalInput } from "@/components/molecules/DecimalInput";
import { rangoAceptado } from "@/lib/detalle-respuesta";
import { paraGuardar, validarPregunta, type PreguntaBanco } from "@/lib/banco-preguntas";
import type { Pregunta, TipoPregunta, Opcion, Par } from "@/types/preguntas";
import type { ResultadoAprendizaje } from "@/lib/resultados-aprendizaje";

type MetaPregunta = { codigoRA?: string; tema?: string };

const AYUDA_TIPO: Record<TipoPregunta, string> = {
  seleccion_unica: "El aprendiz marca una sola opción. Ejemplo: ¿qué capa del modelo OSI enruta paquetes?",
  seleccion_multiple: "Puede marcar varias. Cada correcta suma una parte de la nota. Ejemplo: marca los protocolos de transporte.",
  emparejamiento: "Une cada concepto con su pareja. Ejemplo: Capa de Red con enrutamiento de paquetes.",
  verdadero_falso: "Una afirmación que es verdadera o falsa. Ejemplo: TCP confirma la entrega de los datos.",
  numerica: "Escribe un número. La tolerancia es el margen aceptado: respuesta 100 y tolerancia 5 acepta de 95 a 105.",
  ordenamiento: "Pone elementos en orden. Ejemplo: las etapas de una investigación, de la primera a la última.",
  completar: "Llena espacios en una frase. Ejemplo: El conocimiento [[s1]] viene de la experiencia.",
  clasificacion: "Reparte elementos en grupos. Ejemplo: ejemplos de redes según sean conocimiento empírico o científico.",
  hotspot: "Hace clic en la zona correcta de una imagen. Ejemplo: selecciona el router en el diagrama de red.",
};

const separar = (texto: string) => texto.split(",").map((o) => o.trim()).filter(Boolean);

// ── Helpers ───────────────────────────────────────────────────────────────────

function genId() {
  return Math.random().toString(36).slice(2, 9);
}

export function newBlankPregunta(tipo: TipoPregunta): Pregunta {
  const base = { id: genId(), tipo, enunciado: "", retroalimentacion: "" };
  if (tipo === "emparejamiento") {
    return { ...base, tipo: "emparejamiento", pares: [{ izquierda: "", derecha: "" }, { izquierda: "", derecha: "" }] };
  }
  if (tipo === "verdadero_falso") {
    return { ...base, tipo: "verdadero_falso", respuestaCorrecta: ["verdadero"] } as unknown as Pregunta;
  }
  if (tipo === "numerica") {
    return { ...base, tipo: "numerica", respuestaCorrecta: 0, tolerancia: 0, unidad: "" } as unknown as Pregunta;
  }
  if (tipo === "ordenamiento") {
    const e1 = genId();
    const e2 = genId();
    return {
      ...base,
      tipo: "ordenamiento",
      instruccion: "",
      elementos: [
        { id: e1, texto: "" },
        { id: e2, texto: "" },
      ],
      respuestaCorrecta: [e1, e2],
    } as unknown as Pregunta;
  }
  if (tipo === "completar") {
    return {
      ...base,
      tipo: "completar",
      instruccion: "",
      segmentos: [],
    } as unknown as Pregunta;
  }
  if (tipo === "clasificacion") {
    const c1 = genId();
    const c2 = genId();
    return {
      ...base,
      tipo: "clasificacion",
      instruccion: "",
      categorias: [
        { id: c1, etiqueta: "" },
        { id: c2, etiqueta: "" },
      ],
      elementos: [
        { id: genId(), texto: "" },
        { id: genId(), texto: "" },
      ],
      respuestaCorrecta: {},
    } as unknown as Pregunta;
  }
  if (tipo === "hotspot") {
    return {
      ...base,
      tipo: "hotspot",
      instruccion: "",
      imagen: "",
      imagenAlt: "",
      zonaCorrecta: { cx: 50, cy: 50, radio: 10 },
    } as unknown as Pregunta;
  }
  const opciones: Opcion[] = [
    { id: "a", texto: "" },
    { id: "b", texto: "" },
    { id: "c", texto: "" },
    { id: "d", texto: "" },
  ];
  if (tipo === "seleccion_unica") {
    return { ...base, tipo: "seleccion_unica", opciones, respuestaCorrecta: "" };
  }
  return { ...base, tipo: "seleccion_multiple", opciones, respuestaCorrecta: [] };
}

export function PreguntaForm({
  pregunta,
  resultadosAprendizaje,
  onSave,
  onCancel,
  onChange,
}: {
  pregunta: Pregunta;
  resultadosAprendizaje: ResultadoAprendizaje[];
  onSave: (p: Pregunta) => void;
  onCancel: () => void;
  /** Called with the draft once it differs from the question being edited */
  onChange: (draft: Pregunta) => void;
}) {
  const [draft, setDraftState] = useState<Pregunta>(pregunta);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const oracionRef = useRef<HTMLTextAreaElement>(null);

  const setDraft = (cambio: Pregunta | null | ((prev: Pregunta) => Pregunta | null)) =>
    setDraftState((prev) => (typeof cambio === "function" ? cambio(prev) : cambio) ?? prev);

  useEffect(() => {
    if (draft !== pregunta) onChange(draft);
  }, [draft, pregunta, onChange]);

  const updateDraft = (update: Partial<Pregunta>) =>
    setDraft((prev) => (prev ? { ...prev, ...update } as unknown as Pregunta : prev));

  const handleTypeChange = (tipo: TipoPregunta) => {
    const { codigoRA, tema } = draft as unknown as MetaPregunta;
    const base = { id: draft.id, enunciado: draft.enunciado, retroalimentacion: "retroalimentacion" in draft ? draft.retroalimentacion : "" };
    setDraft(newBlankPregunta(tipo));
    setDraft((prev) => prev ? { ...prev, id: base.id, enunciado: base.enunciado, retroalimentacion: base.retroalimentacion, codigoRA, tema } as unknown as Pregunta : prev);
  };

  const handleSave = () => {
    const raElegido = (draft as unknown as MetaPregunta).codigoRA;
    const codigos = resultadosAprendizaje.map((r) => r.codigo);
    const error =
      codigos.length > 1 && !codigos.includes(raElegido ?? "")
        ? "Selecciona el resultado de aprendizaje de la pregunta."
        : validarPregunta(paraGuardar(draft as unknown as PreguntaBanco), codigos);
    if (error) { setValidationError(error); return; }
    setValidationError(null);
    onSave(draft!);
  };

  // ── Opción actions ──
  const addOpcion = () => {
    if (draft.tipo === "emparejamiento") return;
    const curOpts = (draft as unknown as { opciones: Opcion[] }).opciones ?? [];
    const newId = String.fromCharCode(97 + curOpts.length); // a, b, c...
    updateDraft({ opciones: [...curOpts, { id: newId, texto: "" }] } as Partial<Pregunta>);
  };

  const updateOpcion = (idx: number, texto: string) => {
    if (draft.tipo === "emparejamiento") return;
    const opciones = (draft as unknown as { opciones: Opcion[] }).opciones.map(
      (o: Opcion, i: number) => (i === idx ? { ...o, texto } : o)
    );
    updateDraft({ opciones } as Partial<Pregunta>);
  };

  const removeOpcion = (idx: number) => {
    if (draft.tipo === "emparejamiento") return;
    const opciones = (draft as unknown as { opciones: Opcion[] }).opciones.filter(
      (_: Opcion, i: number) => i !== idx
    );
    updateDraft({ opciones } as Partial<Pregunta>);
  };

  // ── Par actions ──
  const addPar = () => {
    if (draft.tipo !== "emparejamiento") return;
    updateDraft({ pares: [...draft.pares, { izquierda: "", derecha: "" }] } as Partial<Pregunta>);
  };

  const updatePar = (idx: number, side: "izquierda" | "derecha", value: string) => {
    if (draft.tipo !== "emparejamiento") return;
    const pares: Par[] = draft.pares.map((p, i) => (i === idx ? { ...p, [side]: value } : p));
    updateDraft({ pares } as Partial<Pregunta>);
  };

  const removePar = (idx: number) => {
    if (draft.tipo !== "emparejamiento") return;
    updateDraft({ pares: draft.pares.filter((_, i) => i !== idx) } as Partial<Pregunta>);
  };

  return (
    <>
        <div className="space-y-4 py-1">
          {/* Type */}
          <div className="grid gap-1.5">
            <Label className="text-xs font-semibold text-sena-blue">Tipo de pregunta</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              value={draft.tipo}
              onChange={(e) => handleTypeChange(e.target.value as TipoPregunta)}
            >
              <option value="seleccion_unica">Selección única</option>
              <option value="seleccion_multiple">Selección múltiple</option>
              <option value="emparejamiento">Emparejamiento</option>
              <option value="verdadero_falso">Verdadero / Falso</option>
              <option value="numerica">Numérica</option>
              <option value="ordenamiento">Ordenamiento</option>
              <option value="completar">Completar espacios</option>
              <option value="clasificacion">Clasificación</option>
              <option value="hotspot">Punto activo (zona en una imagen)</option>
            </select>
            <p className="text-xs text-sena-gray-dark/70">{AYUDA_TIPO[draft.tipo]}</p>
          </div>

          {/* Text */}
          <div className="grid gap-1.5">
            <Label className="text-xs font-semibold text-sena-blue">Texto de la pregunta</Label>
            <textarea
              className="flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
              value={draft.enunciado}
              onChange={(e) => updateDraft({ enunciado: e.target.value })}
              placeholder="Escribe aquí el enunciado de la pregunta…"
            />
            <p className="text-xs text-sena-gray-dark/70">
              Texto, opciones y retroalimentación admiten **negrita**, *cursiva*, `código`, enlaces,
              listas, tablas y bloques entre ```. Míralo en «Vista del aprendiz».
            </p>
          </div>

          {/* ── Opciones (selección única / múltiple) ── */}
          {(draft.tipo === "seleccion_unica" || draft.tipo === "seleccion_multiple") && (
            <>
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-sena-blue">
                  Opciones {draft.tipo === "seleccion_unica" ? "(selecciona la correcta)" : "(selecciona las correctas)"}
                </Label>
                {draft.opciones.map((op, idx) => (
                  <div key={op.id} className="flex items-center gap-2">
                    {draft.tipo === "seleccion_unica" ? (
                      <input
                        type="radio"
                        name={`respuesta-${draft.id}`}
                        checked={draft.respuestaCorrecta === op.id}
                        onChange={() => updateDraft({ respuestaCorrecta: op.id } as Partial<Pregunta>)}
                        className="shrink-0 accent-sena-green"
                      />
                    ) : (
                      <input
                        type="checkbox"
                        checked={draft.respuestaCorrecta.includes(op.id)}
                        onChange={(e) => {
                          const current = draft.respuestaCorrecta as string[];
                          const next = e.target.checked
                            ? [...current, op.id]
                            : current.filter((id) => id !== op.id);
                          updateDraft({ respuestaCorrecta: next } as Partial<Pregunta>);
                        }}
                        className="shrink-0 accent-sena-green"
                      />
                    )}
                    <span className="text-xs font-bold text-sena-gray-dark/70 w-4">{op.id})</span>
                    <Input
                      className="h-8 text-sm"
                      value={op.texto}
                      onChange={(e) => updateOpcion(idx, e.target.value)}
                      placeholder={`Opción ${op.id.toUpperCase()}`}
                    />
                    {draft.opciones.length > 2 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-400 hover:bg-red-50 shrink-0"
                        onClick={() => removeOpcion(idx)}
                      >
                        <Trash2 size={12} />
                      </Button>
                    )}
                  </div>
                ))}
                {draft.opciones.length < 6 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-sena-green-dark hover:text-sena-green-dark h-7"
                    onClick={addOpcion}
                  >
                    <Plus size={12} />
                    Agregar opción
                  </Button>
                )}
              </div>
            </>
          )}

          {/* ── Pares (emparejamiento) ── */}
          {draft.tipo === "emparejamiento" && (
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-sena-blue">Pares a relacionar</Label>
              {draft.pares.map((par, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    className="h-8 text-sm"
                    value={par.izquierda}
                    onChange={(e) => updatePar(idx, "izquierda", e.target.value)}
                    placeholder="Concepto"
                  />
                  <span className="text-sena-gray-dark/70 shrink-0">↔</span>
                  <Input
                    className="h-8 text-sm"
                    value={par.derecha}
                    onChange={(e) => updatePar(idx, "derecha", e.target.value)}
                    placeholder="Definición"
                  />
                  {draft.pares.length > 2 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-400 hover:bg-red-50 shrink-0"
                      onClick={() => removePar(idx)}
                    >
                      <Trash2 size={12} />
                    </Button>
                  )}
                </div>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1 text-sena-green-dark hover:text-sena-green-dark h-7"
                onClick={addPar}
              >
                <Plus size={12} />
                Agregar par
              </Button>
            </div>
          )}

          {/* ── Verdadero / Falso ── */}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(draft as any).tipo === "verdadero_falso" && (() => {
            const draftVf = draft as unknown as { id: string; tipo: string; respuestaCorrecta: string[] };
            return (
              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold text-sena-blue">Respuesta correcta *</Label>
                <div className="flex gap-3">
                  {(["verdadero", "falso"] as const).map((valor) => {
                    const isSelected = draftVf.respuestaCorrecta?.[0] === valor;
                    return (
                      <label
                        key={valor}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg border-2 cursor-pointer transition-all ${
                          isSelected
                            ? "border-sena-green bg-sena-green/5 text-sena-green-dark font-bold"
                            : "border-sena-gray-dark/20 text-sena-gray-dark/70 hover:border-sena-green/50"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`vf-${draftVf.id}`}
                          checked={isSelected}
                          onChange={() =>
                            setDraft((prev) =>
                              prev
                                ? ({ ...prev, respuestaCorrecta: [valor] } as unknown as Pregunta)
                                : prev
                            )
                          }
                          className="accent-sena-green"
                        />
                        {valor === "verdadero" ? "Verdadero" : "Falso"}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* ── Numérica ── */}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(draft as any).tipo === "numerica" && (() => {
            const draftNum = draft as unknown as { respuestaCorrecta: number; tolerancia: number; unidad?: string };
            return (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid content-start gap-1.5">
                    <Label htmlFor="num-respuesta" className="text-xs font-semibold text-sena-blue">Respuesta correcta *</Label>
                    <DecimalInput
                      id="num-respuesta"
                      value={draftNum.respuestaCorrecta}
                      onValue={(v) =>
                        setDraft((prev) => ({ ...prev, respuestaCorrecta: v ?? NaN }) as unknown as Pregunta)
                      }
                      placeholder="Ej: 62"
                    />
                  </div>
                  <div className="grid content-start gap-1.5">
                    <Label htmlFor="num-tolerancia" className="text-xs font-semibold text-sena-blue">Tolerancia (margen aceptado)</Label>
                    <DecimalInput
                      id="num-tolerancia"
                      value={draftNum.tolerancia ?? 0}
                      onValue={(v) =>
                        setDraft((prev) => ({ ...prev, tolerancia: v ?? NaN }) as unknown as Pregunta)
                      }
                      placeholder="0"
                    />
                  </div>
                </div>
                <p className="rounded-md bg-sena-gray-light px-3 py-2 text-xs">
                  {Number.isFinite(draftNum.respuestaCorrecta)
                    ? `Se califica como correcto: ${rangoAceptado(draftNum.respuestaCorrecta, draftNum.tolerancia || 0, draftNum.unidad)}.`
                    : "Ejemplo: «¿Cuántos hosts útiles tiene una red /26?» con respuesta 62 y tolerancia 0. En una medición, respuesta 100 y tolerancia 5 acepta de 95 a 105."}
                </p>
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Unidad (opcional)</Label>
                  <Input
                    type="text"
                    className="h-8 text-sm"
                    value={draftNum.unidad ?? ""}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev
                          ? ({ ...prev, unidad: e.target.value } as unknown as Pregunta)
                          : prev
                      )
                    }
                    placeholder="Ej: Mbps, ms, hosts"
                  />
                </div>
              </div>
            );
          })()}

          {/* ── Ordenamiento ── */}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(draft as any).tipo === "ordenamiento" && (() => {
            const draftOrd = draft as unknown as {
              id: string;
              instruccion?: string;
              elementos: { id: string; texto: string }[];
              respuestaCorrecta: string[];
            };

            const addElemento = () => {
              const newId = genId();
              const newElementos = [...draftOrd.elementos, { id: newId, texto: "" }];
              setDraft((prev) =>
                prev
                  ? ({ ...prev, elementos: newElementos, respuestaCorrecta: newElementos.map((e) => e.id) } as unknown as Pregunta)
                  : prev
              );
            };

            const updateElementoTexto = (idx: number, texto: string) => {
              const newElementos = draftOrd.elementos.map((e, i) =>
                i === idx ? { ...e, texto } : e
              );
              setDraft((prev) =>
                prev ? ({ ...prev, elementos: newElementos } as unknown as Pregunta) : prev
              );
            };

            const removeElemento = (idx: number) => {
              const newElementos = draftOrd.elementos.filter((_, i) => i !== idx);
              setDraft((prev) =>
                prev
                  ? ({ ...prev, elementos: newElementos, respuestaCorrecta: newElementos.map((e) => e.id) } as unknown as Pregunta)
                  : prev
              );
            };

            const moveElemento = (fromIdx: number, toIdx: number) => {
              const newElementos = [...draftOrd.elementos];
              const [moved] = newElementos.splice(fromIdx, 1);
              newElementos.splice(toIdx, 0, moved);
              setDraft((prev) =>
                prev
                  ? ({ ...prev, elementos: newElementos, respuestaCorrecta: newElementos.map((e) => e.id) } as unknown as Pregunta)
                  : prev
              );
            };

            return (
              <div className="space-y-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Instrucción (opcional)</Label>
                  <textarea
                    className="flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                    value={draftOrd.instruccion ?? ""}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? ({ ...prev, instruccion: e.target.value } as unknown as Pregunta) : prev
                      )
                    }
                    placeholder="Ej: Ordena los pasos del proceso de forma correcta."
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-sena-blue">
                    Elementos y orden correcto *
                  </Label>
                  <p className="text-xs text-sena-gray-dark/70">
                    Agrega los elementos. El orden de la lista define la respuesta correcta. Usa los botones ↑↓ para reordenar.
                  </p>
                  {draftOrd.elementos.map((elem, idx) => (
                    <div key={elem.id} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-sena-gray-dark/70 w-5 text-center shrink-0">
                        {idx + 1}
                      </span>
                      <Input
                        className="h-8 text-sm flex-1"
                        value={elem.texto}
                        onChange={(e) => updateElementoTexto(idx, e.target.value)}
                        placeholder={`Elemento ${idx + 1}`}
                      />
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-4 w-6 text-sena-gray-dark/70 hover:text-sena-blue"
                          onClick={() => idx > 0 && moveElemento(idx, idx - 1)}
                          disabled={idx === 0}
                          aria-label="Mover arriba"
                        >
                          ↑
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-4 w-6 text-sena-gray-dark/70 hover:text-sena-blue"
                          onClick={() => idx < draftOrd.elementos.length - 1 && moveElemento(idx, idx + 1)}
                          disabled={idx === draftOrd.elementos.length - 1}
                          aria-label="Mover abajo"
                        >
                          ↓
                        </Button>
                      </div>
                      {draftOrd.elementos.length > 2 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-400 hover:bg-red-50 shrink-0"
                          onClick={() => removeElemento(idx)}
                        >
                          <Trash2 size={12} />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-sena-green-dark hover:text-sena-green-dark h-7"
                    onClick={addElemento}
                  >
                    <Plus size={12} />
                    Agregar elemento
                  </Button>
                </div>
              </div>
            );
          })()}

          {/* ── Completar espacios ── */}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(draft as any).tipo === "completar" && (() => {
            const draftComp = draft as unknown as {
              instruccion?: string;
              segmentos: Array<{ tipo: "texto" | "espacio"; contenido?: string; id?: string; respuestaCorrecta?: string; opciones?: string[] }>;
            };

            // Parse [[id]] tokens from raw text to build segmentos array
            const parseOracion = (oracion: string) => {
              const parts = oracion.split(/(\[\[[\w-]+\]\])/g);
              const segs: typeof draftComp.segmentos = [];
              const existingEspacios = draftComp.segmentos.filter((s) => s.tipo === "espacio");

              for (const part of parts) {
                const match = part.match(/^\[\[([\w-]+)\]\]$/);
                if (match) {
                  const id = match[1];
                  const existing = existingEspacios.find((s) => s.id === id);
                  segs.push({
                    ...existing,
                    tipo: "espacio",
                    id,
                    respuestaCorrecta: existing?.respuestaCorrecta ?? "",
                    opciones: existing?.opciones ?? [],
                  });
                } else if (part) {
                  segs.push({ tipo: "texto", contenido: part });
                }
              }
              return segs;
            };

            // Reconstruct raw oracion text from segmentos for the textarea
            const buildOracion = (segs: typeof draftComp.segmentos) =>
              segs.map((s) => (s.tipo === "texto" ? s.contenido : `[[${s.id}]]`)).join("");

            const rawOracion = buildOracion(draftComp.segmentos);
            const espacioSegs = draftComp.segmentos.filter((s) => s.tipo === "espacio") as Array<{
              tipo: "espacio"; id: string; respuestaCorrecta?: string; opciones?: string[]; respuestasAlternativas?: string[];
            }>;

            const handleOracionChange = (value: string) => {
              const newSegmentos = parseOracion(value);
              setDraft((prev) => prev ? ({ ...prev, segmentos: newSegmentos } as unknown as Pregunta) : prev);
            };

            const updateEspacio = (id: string, field: "respuestaCorrecta" | "opciones" | "respuestasAlternativas", value: string | string[]) => {
              const newSegmentos = draftComp.segmentos.map((s) =>
                s.tipo === "espacio" && s.id === id ? { ...s, [field]: value } : s
              );
              setDraft((prev) => prev ? ({ ...prev, segmentos: newSegmentos } as unknown as Pregunta) : prev);
            };

            return (
              <div className="space-y-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Instrucción (opcional)</Label>
                  <textarea
                    className="flex min-h-[50px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                    value={draftComp.instruccion ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => prev ? ({ ...prev, instruccion: e.target.value } as unknown as Pregunta) : prev)
                    }
                    placeholder="Ej: Completa los espacios con la palabra correcta."
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Oración con espacios *</Label>
                  <p className="text-xs text-sena-gray-dark/70">
                    Escribe la frase completa y, donde va la palabra que falta, pulsa «Insertar espacio».
                    Ejemplo: «El {"[[s1]]"} conecta redes distintas» con respuesta «router».
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="justify-self-start gap-1"
                    onClick={() => {
                      let n = 1;
                      while (espacioSegs.some((e) => e.id === `s${n}`)) n++;
                      const area = oracionRef.current;
                      const en = area?.selectionStart ?? rawOracion.length;
                      const fin = area?.selectionEnd ?? en;
                      handleOracionChange(`${rawOracion.slice(0, en)}[[s${n}]]${rawOracion.slice(fin)}`);
                    }}
                  >
                    <Plus size={12} /> Insertar espacio
                  </Button>
                  <textarea
                    className="flex min-h-[70px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none font-mono"
                    ref={oracionRef}
                    aria-label="Oración con espacios"
                    value={rawOracion}
                    onChange={(e) => handleOracionChange(e.target.value)}
                    placeholder="El [[s1]] conecta redes distintas."
                  />
                </div>

                {espacioSegs.length > 0 && (
                  <div className="space-y-2">
                    <p className="rounded-md bg-sena-gray-light px-3 py-2 text-xs">
                      El aprendiz verá: «{draftComp.segmentos.map((s) => (s.tipo === "texto" ? s.contenido : "______")).join("")}»
                    </p>
                    <Label className="text-xs font-semibold text-sena-blue">Respuesta de cada espacio *</Label>
                    {espacioSegs.map((espacio) => (
                      <div key={espacio.id} className="border border-sena-gray-dark/10 rounded-lg p-3 space-y-2 bg-sena-gray-light/30">
                        <p className="text-xs font-bold text-sena-blue">Espacio [[{espacio.id}]]</p>
                        <div className="grid gap-1">
                          <Label className="text-[10px] text-sena-gray-dark/70">Respuesta correcta *</Label>
                          <Input
                            className="h-7 text-xs"
                            value={espacio.respuestaCorrecta ?? ""}
                            onChange={(e) => updateEspacio(espacio.id, "respuestaCorrecta", e.target.value)}
                            placeholder="Respuesta esperada"
                          />
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-xs text-sena-gray-dark/70">
                            Otras respuestas que también valen (opcional, separadas por coma)
                          </Label>
                          <Input
                            className="h-8 text-sm"
                            key={(espacio.respuestasAlternativas ?? []).join("|")}
                            defaultValue={(espacio.respuestasAlternativas ?? []).join(", ")}
                            onBlur={(e) =>
                              updateEspacio(espacio.id, "respuestasAlternativas", separar(e.target.value))
                            }
                            placeholder="Ej: enrutador, encaminador"
                          />
                          <p className="text-xs text-sena-gray-dark/70">
                            No importan las mayúsculas. Las tildes sí: si aceptas la palabra sin tilde, agrégala aquí.
                          </p>
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] text-sena-gray-dark/70">
                            Opciones de la lista desplegable (opcional, separadas por coma)
                          </Label>
                          <Input
                            className="h-8 text-sm"
                            key={(espacio.opciones ?? []).join("|")}
                            defaultValue={(espacio.opciones ?? []).join(", ")}
                            onBlur={(e) => updateEspacio(espacio.id, "opciones", separar(e.target.value))}
                            placeholder="Ej: router, switch, hub"
                          />
                          <p className="text-xs text-sena-gray-dark/70">
                            Si está vacío, el aprendiz escribe la respuesta. Si tiene opciones, la elige de una lista.
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ── Clasificacion ── */}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(draft as any).tipo === "clasificacion" && (() => {
            const draftClas = draft as unknown as {
              instruccion?: string;
              categorias: { id: string; etiqueta: string }[];
              elementos: { id: string; texto: string }[];
              respuestaCorrecta: Record<string, string[]>;
            };

            const addCategoria = () => {
              const newId = genId();
              setDraft((prev) =>
                prev
                  ? ({ ...prev, categorias: [...draftClas.categorias, { id: newId, etiqueta: "" }] } as unknown as Pregunta)
                  : prev
              );
            };

            const updateCategoria = (idx: number, etiqueta: string) => {
              const newCategorias = draftClas.categorias.map((c, i) => (i === idx ? { ...c, etiqueta } : c));
              setDraft((prev) => prev ? ({ ...prev, categorias: newCategorias } as unknown as Pregunta) : prev);
            };

            const removeCategoria = (idx: number) => {
              const removed = draftClas.categorias[idx];
              const newCategorias = draftClas.categorias.filter((_, i) => i !== idx);
              // Remove removed category from respuestaCorrecta
              const newRC = { ...draftClas.respuestaCorrecta };
              delete newRC[removed.id];
              setDraft((prev) =>
                prev ? ({ ...prev, categorias: newCategorias, respuestaCorrecta: newRC } as unknown as Pregunta) : prev
              );
            };

            const addElemento = () => {
              const newId = genId();
              setDraft((prev) =>
                prev
                  ? ({ ...prev, elementos: [...draftClas.elementos, { id: newId, texto: "" }] } as unknown as Pregunta)
                  : prev
              );
            };

            const updateElemento = (idx: number, texto: string) => {
              const newElementos = draftClas.elementos.map((e, i) => (i === idx ? { ...e, texto } : e));
              setDraft((prev) => prev ? ({ ...prev, elementos: newElementos } as unknown as Pregunta) : prev);
            };

            const removeElemento = (idx: number) => {
              const removed = draftClas.elementos[idx];
              const newElementos = draftClas.elementos.filter((_, i) => i !== idx);
              // Remove element from respuestaCorrecta
              const newRC: Record<string, string[]> = {};
              for (const [catId, arr] of Object.entries(draftClas.respuestaCorrecta)) {
                newRC[catId] = (arr as string[]).filter((id) => id !== removed.id);
              }
              setDraft((prev) =>
                prev ? ({ ...prev, elementos: newElementos, respuestaCorrecta: newRC } as unknown as Pregunta) : prev
              );
            };

            const assignElemento = (elementoId: string, categoriaId: string) => {
              const newRC: Record<string, string[]> = {};
              // Remove element from all categories first
              for (const cat of draftClas.categorias) {
                newRC[cat.id] = (draftClas.respuestaCorrecta[cat.id] ?? []).filter((id) => id !== elementoId);
              }
              // Assign to new category
              if (categoriaId && categoriaId !== "__none__") {
                newRC[categoriaId] = [...(newRC[categoriaId] ?? []), elementoId];
              }
              setDraft((prev) => prev ? ({ ...prev, respuestaCorrecta: newRC } as unknown as Pregunta) : prev);
            };

            // Build element → current assigned category (from respuestaCorrecta)
            const elementoToCategoria: Record<string, string> = {};
            for (const [catId, arr] of Object.entries(draftClas.respuestaCorrecta)) {
              for (const elemId of (arr as string[])) {
                elementoToCategoria[elemId] = catId;
              }
            }

            return (
              <div className="space-y-3">
                {/* Instruccion */}
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Instrucción (opcional)</Label>
                  <textarea
                    className="flex min-h-[50px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                    value={draftClas.instruccion ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => prev ? ({ ...prev, instruccion: e.target.value } as unknown as Pregunta) : prev)
                    }
                    placeholder="Ej: Clasifica cada organismo en el reino al que pertenece."
                  />
                </div>

                {/* Categorías */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-sena-blue">Categorías *</Label>
                  {draftClas.categorias.map((cat, idx) => (
                    <div key={cat.id} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-teal-600 w-5 text-center shrink-0">{idx + 1}</span>
                      <Input
                        className="h-8 text-sm flex-1"
                        value={cat.etiqueta}
                        onChange={(e) => updateCategoria(idx, e.target.value)}
                        placeholder={`Categoría ${idx + 1}`}
                      />
                      {draftClas.categorias.length > 2 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-400 hover:bg-red-50 shrink-0"
                          onClick={() => removeCategoria(idx)}
                        >
                          <Trash2 size={12} />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-sena-green-dark hover:text-sena-green-dark h-7"
                    onClick={addCategoria}
                  >
                    <Plus size={12} />
                    Agregar categoría
                  </Button>
                </div>

                {/* Elementos */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-sena-blue">Elementos *</Label>
                  {draftClas.elementos.map((elem, idx) => (
                    <div key={elem.id} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-sena-gray-dark/70 w-5 text-center shrink-0">{idx + 1}</span>
                      <Input
                        className="h-8 text-sm flex-1"
                        value={elem.texto}
                        onChange={(e) => updateElemento(idx, e.target.value)}
                        placeholder={`Elemento ${idx + 1}`}
                      />
                      {draftClas.elementos.length > 2 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-400 hover:bg-red-50 shrink-0"
                          onClick={() => removeElemento(idx)}
                        >
                          <Trash2 size={12} />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-sena-green-dark hover:text-sena-green-dark h-7"
                    onClick={addElemento}
                  >
                    <Plus size={12} />
                    Agregar elemento
                  </Button>
                </div>

                {/* Respuesta correcta — assign each element to a category */}
                {draftClas.elementos.length > 0 && draftClas.categorias.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-sena-blue">
                      Respuesta correcta — asignar cada elemento a su categoría *
                    </Label>
                    {draftClas.elementos.map((elem) => {
                      const currentCat = elementoToCategoria[elem.id] ?? "__none__";
                      return (
                        <div key={elem.id} className="flex items-center gap-2">
                          <span className="text-xs text-sena-gray-dark/70 flex-1 truncate">
                            {elem.texto || <span className="italic">(sin texto)</span>}
                          </span>
                          <select
                            className="h-8 rounded-md border border-input bg-transparent px-2 py-1 text-xs shadow-sm w-44 shrink-0"
                            value={currentCat}
                            onChange={(e) => assignElemento(elem.id, e.target.value)}
                          >
                            <option value="__none__">— Sin asignar —</option>
                            {draftClas.categorias.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.etiqueta || `Categoría ${draftClas.categorias.indexOf(cat) + 1}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ── Hotspot ── */}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(draft as any).tipo === "hotspot" && (() => {
            const draftHotspot = draft as unknown as {
              instruccion?: string;
              imagen?: string;
              imagenAlt?: string;
              zonaCorrecta?: { cx: number; cy: number; radio: number };
            };

            const zona = draftHotspot.zonaCorrecta ?? { cx: 50, cy: 50, radio: 10 };

            const handleImageUpload = async (file: File) => {
              setUploadingImg(true);
              setUploadError(null);
              try {
                const formData = new FormData();
                formData.append("file", file);
                const res = await fetch("/api/instructor/upload-image", {
                  method: "POST",
                  body: formData,
                });
                if (!res.ok) {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const data = await res.json().catch(() => ({} as any));
                  throw new Error(data?.error ?? `Error ${res.status}`);
                }
                const { url } = await res.json();
                setDraft((prev) =>
                  prev ? ({ ...prev, imagen: url } as unknown as Pregunta) : prev
                );
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              } catch (err: any) {
                setUploadError(err?.message ?? "No se pudo subir la imagen. Revisa el almacenamiento en Mi Perfil.");
              } finally {
                setUploadingImg(false);
              }
            };

            const updateZona = (field: "cx" | "cy" | "radio", value: number) => {
              setDraft((prev) =>
                prev
                  ? ({
                      ...prev,
                      zonaCorrecta: {
                        ...((prev as unknown as { zonaCorrecta: { cx: number; cy: number; radio: number } }).zonaCorrecta ?? { cx: 50, cy: 50, radio: 10 }),
                        [field]: value,
                      },
                    } as unknown as Pregunta)
                  : prev
              );
            };

            const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const cx = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
              const cy = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
              setDraft((prev) =>
                prev
                  ? ({
                      ...prev,
                      zonaCorrecta: {
                        ...((prev as unknown as { zonaCorrecta: { cx: number; cy: number; radio: number } }).zonaCorrecta ?? { radio: 10 }),
                        cx,
                        cy,
                      },
                    } as unknown as Pregunta)
                  : prev
              );
            };

            return (
              <div className="space-y-3">
                {/* Instrucción */}
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Instrucción</Label>
                  <textarea
                    className="flex min-h-[50px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                    value={draftHotspot.instruccion ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => prev ? ({ ...prev, instruccion: e.target.value } as unknown as Pregunta) : prev)
                    }
                    placeholder="Ej: Haz clic sobre el Router en la topología de red."
                  />
                </div>

                {/* Alt text */}
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Texto alternativo (accesibilidad)</Label>
                  <Input
                    className="h-8 text-sm"
                    value={draftHotspot.imagenAlt ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => prev ? ({ ...prev, imagenAlt: e.target.value } as unknown as Pregunta) : prev)
                    }
                    placeholder="Ej: Diagrama de topología de red estrella con router central"
                  />
                </div>

                {/* Imagen — drop zone o editor visual */}
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold text-sena-blue">Imagen *</Label>

                  {!draftHotspot.imagen ? (
                    /* ── Drop zone ── */
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
                      onDragLeave={() => setIsDraggingOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingOver(false);
                        const file = e.dataTransfer.files[0];
                        if (file?.type.startsWith("image/")) handleImageUpload(file);
                      }}
                      onClick={() => fileInputRef.current?.click()}
                      className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 cursor-pointer transition-colors ${
                        isDraggingOver
                          ? "border-sena-green bg-sena-green/5"
                          : "border-sena-gray-dark/20 hover:border-sena-blue/40 hover:bg-sena-blue/5"
                      }`}
                    >
                      {uploadingImg ? (
                        <Loader2 size={24} className="animate-spin text-sena-blue/40" />
                      ) : (
                        <Upload size={24} className="text-sena-gray-dark/70" />
                      )}
                      <p className="text-sm text-sena-gray-dark/70">
                        {uploadingImg ? "Subiendo imagen…" : "Arrastra la imagen aquí o haz clic para elegirla"}
                      </p>
                      <p className="text-xs text-sena-gray-dark/70">
                        JPEG, PNG, WebP o GIF de hasta 5 MB. Se guarda donde indique Mi Perfil.
                      </p>
                    </div>
                  ) : (
                    /* ── Editor visual ── */
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-sena-green-dark font-semibold">✓ Imagen cargada</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7 px-2"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingImg}
                        >
                          {uploadingImg ? <Loader2 size={12} className="animate-spin mr-1" /> : null}
                          Cambiar imagen
                        </Button>
                      </div>
                      <p className="text-xs text-sena-gray-dark/70">
                        Haz clic en la imagen donde está la respuesta y ajusta el radio: el aprendiz acierta si hace clic dentro del círculo.
                      </p>
                      {/* Imagen interactiva con overlay SVG */}
                      <div
                        className="relative cursor-crosshair select-none rounded-lg overflow-hidden border border-sena-gray-dark/10"
                        onClick={handleImageClick}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={draftHotspot.imagen}
                          alt={draftHotspot.imagenAlt ?? ""}
                          className="max-w-full h-auto block"
                          draggable={false}
                        />
                        <svg
                          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none" }}
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                        >
                          {/* Radio de tolerancia */}
                          <circle
                            cx={zona.cx}
                            cy={zona.cy}
                            r={zona.radio}
                            fill="rgba(57, 169, 0, 0.12)"
                            stroke="#39A900"
                            strokeWidth="0.6"
                            strokeDasharray="2 1.5"
                          />
                          {/* Centro — cruz */}
                          <line x1={zona.cx - 3} y1={zona.cy} x2={zona.cx + 3} y2={zona.cy} stroke="#39A900" strokeWidth="0.8" />
                          <line x1={zona.cx} y1={zona.cy - 3} x2={zona.cx} y2={zona.cy + 3} stroke="#39A900" strokeWidth="0.8" />
                          <circle cx={zona.cx} cy={zona.cy} r="1" fill="#39A900" />
                        </svg>
                      </div>
                      {/* Radio slider */}
                      <div className="flex items-center gap-3 mt-1">
                        <Label className="w-20 shrink-0 text-xs text-sena-gray-dark/70">Radio de tolerancia</Label>
                        <input
                          type="range"
                          min={1}
                          max={40}
                          step={0.5}
                          value={zona.radio}
                          onChange={(e) => updateZona("radio", Number(e.target.value))}
                          className="min-w-0 flex-1 accent-sena-green-dark"
                        />
                        <span className="text-xs font-mono text-sena-blue w-10 text-right">{zona.radio}%</span>
                      </div>
                      <p className="text-xs text-sena-gray-dark/70 font-mono">
                        Centro ({zona.cx.toFixed(1)}%, {zona.cy.toFixed(1)}%) · Radio {zona.radio}%
                      </p>
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageUpload(file);
                      e.target.value = "";
                    }}
                  />
                  {uploadError && (
                    <p className="text-xs text-red-600">{uploadError}</p>
                  )}
                </div>
              </div>
            );
          })()}

          {resultadosAprendizaje.length > 1 && (
            <div className="grid gap-1.5">
              <Label htmlFor="pregunta-ra" className="text-xs font-semibold text-sena-blue">
                Resultado de aprendizaje *
              </Label>
              <select
                id="pregunta-ra"
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm"
                value={(draft as unknown as MetaPregunta).codigoRA ?? ""}
                onChange={(e) => updateDraft({ codigoRA: e.target.value } as unknown as Partial<Pregunta>)}
              >
                <option value="">Seleccionar…</option>
                {resultadosAprendizaje.map((r) => (
                  <option key={r.codigo} value={r.codigo}>
                    {r.codigo} - {r.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Retroalimentación */}
          <div className="grid gap-1.5">
            <Label className="text-xs font-semibold text-sena-blue">
              Retroalimentación (opcional): el aprendiz la ve cuando la evaluación se cierra para todas sus fichas
            </Label>
            <textarea
              className="flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
              value={"retroalimentacion" in draft ? (draft.retroalimentacion ?? "") : ""}
              onChange={(e) => updateDraft({ retroalimentacion: e.target.value })}
              placeholder="Explicación de la respuesta correcta..."
            />
          </div>

          {/* Validation error */}
          {validationError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              {validationError}
            </div>
          )}
        </div>


        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sena-gray-dark/10 pt-3">
          <p className="mr-auto text-xs text-sena-gray-dark/70">
            Luego pulsa «Guardar banco» para que quede en la evaluación.
          </p>
          <Button variant="outline" onClick={onCancel}>Cancelar</Button>
          <Button
            onClick={handleSave}
            className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold"
          >
            Aplicar cambios
          </Button>
        </div>
    </>
  );
}
