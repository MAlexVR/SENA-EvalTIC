"use client";

import { useEvaluacionStore, type RespuestaAprendiz } from "@/stores/evaluacion-store";
import { Markdown } from "@/components/molecules/Markdown";
import { DecimalInput } from "@/components/molecules/DecimalInput";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { OrdenamientoRenderer } from "@/components/templates/questions/OrdenamientoRenderer";
import { CompletarRenderer } from "@/components/templates/questions/CompletarRenderer";
import { ClasificacionRenderer } from "@/components/templates/questions/ClasificacionRenderer";
import { HotspotRenderer } from "@/components/templates/questions/HotspotRenderer";

interface QuestionRendererProps {
  /** Instructor preview: a question outside the exam, answered locally */
  vista?: {
    pregunta: any;
    respuesta?: RespuestaAprendiz;
    onResponder: (respuesta: RespuestaAprendiz) => void;
  };
}

export function QuestionRenderer({ vista }: QuestionRendererProps = {}) {
  const store = useEvaluacionStore();
  const { preguntasSeleccionadas, preguntaActualIndex, respuestas } = store;

  const pregunta = vista?.pregunta ?? preguntasSeleccionadas[preguntaActualIndex];
  if (!pregunta) return null;

  const qId = String(pregunta.id);
  const respuestaActual = vista ? vista.respuesta : respuestas[qId];
  const responderPregunta = vista?.onResponder ?? store.responderPregunta;
  // Ordering-type banks often use the instruction as the question itself
  const instruccion =
    pregunta.instruccion !== pregunta.enunciado ? pregunta.instruccion : null;

  const handleSeleccionUnica = (opcionId: string) => {
    responderPregunta({
      preguntaId: qId,
      respuestaIds: [opcionId],
    });
  };

  const handleSeleccionMultiple = (opcionId: string, checked: boolean) => {
    const prevIds = respuestaActual?.respuestaIds || [];
    let newIds = [...prevIds];

    if (checked) {
      newIds.push(opcionId);
    } else {
      newIds = newIds.filter((id) => id !== opcionId);
    }

    responderPregunta({
      preguntaId: qId,
      respuestaIds: newIds,
    });
  };

  const handleVerdaderoFalso = (valor: "verdadero" | "falso") => {
    responderPregunta({
      preguntaId: qId,
      respuestaIds: [valor],
    });
  };

  const handleNumerica = (valorNumerico: number | undefined) => {
    responderPregunta({ preguntaId: qId, valorNumerico });
  };

  const handleOrdenamiento = (newOrder: string[]) => {
    responderPregunta({
      preguntaId: qId,
      ordenamiento: newOrder,
    });
  };

  const handleCompletar = (espacioId: string, valor: string) => {
    const prevEspacios = respuestaActual?.espacios ?? {};
    responderPregunta({
      preguntaId: qId,
      espacios: {
        ...prevEspacios,
        [espacioId]: valor,
      },
    });
  };

  const handleClasificacion = (newClasificacion: Record<string, string[]>) => {
    responderPregunta({
      preguntaId: qId,
      clasificacion: newClasificacion,
    });
  };

  const handleHotspot = (click: { x: number; y: number }) => {
    responderPregunta({
      preguntaId: qId,
      hotspotClick: click,
    });
  };

  const handleEmparejamiento = (subPreguntaId: string, opcionId: string) => {
    const prevEmp = respuestaActual?.emparejamientos || {};
    responderPregunta({
      preguntaId: qId,
      emparejamientos: {
        ...prevEmp,
        [subPreguntaId]: opcionId,
      },
    });
  };

  return (
    <div className="space-y-4 [@media(max-height:760px)]:space-y-2 animate-fadeIn">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-sena-green-dark uppercase tracking-wider">
          {vista
            ? "Así la ve el aprendiz"
            : `Pregunta ${preguntaActualIndex + 1} de ${preguntasSeleccionadas.length}`}
        </span>
        <div role="heading" aria-level={3} className="min-w-0 break-words text-lg sm:text-xl font-bold text-sena-blue leading-snug">
          <Markdown texto={pregunta.enunciado ?? ""} />
        </div>
        {pregunta.tipo === "seleccion_multiple" && (
          <p className="text-sm text-sena-gray-dark/80 italic">
            Puedes marcar una o varias respuestas.
          </p>
        )}
      </div>

      <div className="pt-4">
        {/* Renderizado de Selección Única */}
        {pregunta.tipo === "seleccion_unica" && (
          <RadioGroup
            key={qId}
            onValueChange={handleSeleccionUnica}
            value={respuestaActual?.respuestaIds?.[0] ?? ""}
            className="flex flex-col space-y-2 [@media(max-height:760px)]:space-y-1.5"
          >
            {pregunta.opciones.map((opcion: any) => (
              <Label
                key={opcion.id}
                htmlFor={opcion.id}
                className={`flex items-start md:items-center space-x-3 space-y-0 p-3 [@media(max-height:760px)]:py-2 border rounded-lg cursor-pointer transition-all hover:bg-sena-gray-light ${
                  respuestaActual?.respuestaIds?.[0] === opcion.id
                    ? "border-sena-green bg-sena-green/5 shadow-sm"
                    : "border-sena-gray-dark/20"
                }`}
              >
                <RadioGroupItem
                  value={opcion.id}
                  id={opcion.id}
                  className="mt-1 md:mt-0 text-sena-green-dark border-sena-gray-dark/40"
                />
                <span className="text-base font-normal text-sena-blue leading-relaxed">
                  <Markdown texto={opcion.texto} />
                </span>
              </Label>
            ))}
          </RadioGroup>
        )}

        {/* Renderizado de Selección Múltiple */}
        {pregunta.tipo === "seleccion_multiple" && (
          <div className="flex flex-col space-y-2 [@media(max-height:760px)]:space-y-1.5">
            {pregunta.opciones.map((opcion: any) => {
              const isSelected =
                respuestaActual?.respuestaIds?.includes(opcion.id) || false;
              return (
                <Label
                  key={opcion.id}
                  htmlFor={opcion.id}
                  className={`flex items-start md:items-center space-x-3 space-y-0 p-3 [@media(max-height:760px)]:py-2 border rounded-lg cursor-pointer transition-all hover:bg-sena-gray-light ${
                    isSelected
                      ? "border-sena-green bg-sena-green/5 shadow-sm"
                      : "border-sena-gray-dark/20"
                  }`}
                >
                  <Checkbox
                    id={opcion.id}
                    checked={isSelected}
                    onCheckedChange={(checked) =>
                      handleSeleccionMultiple(opcion.id, checked as boolean)
                    }
                    className="mt-1 md:mt-0 data-[state=checked]:bg-sena-green-dark data-[state=checked]:text-white border-sena-gray-dark/40"
                  />
                  <span className="text-base font-normal text-sena-blue leading-relaxed">
                    <Markdown texto={opcion.texto} />
                  </span>
                </Label>
              );
            })}
          </div>
        )}

        {/* Renderizado de Verdadero / Falso */}
        {pregunta.tipo === "verdadero_falso" && (
          <div className="flex flex-col sm:flex-row gap-4">
            {(["verdadero", "falso"] as const).map((valor) => {
              const isSelected = respuestaActual?.respuestaIds?.[0] === valor;
              return (
                <button
                  key={valor}
                  type="button"
                  onClick={() => handleVerdaderoFalso(valor)}
                  className={`flex-1 py-5 rounded-xl border-2 text-lg font-bold transition-all cursor-pointer ${
                    isSelected
                      ? "border-sena-green bg-sena-green-dark text-white shadow-md"
                      : "border-sena-gray-dark/20 bg-white text-sena-blue hover:border-sena-green hover:bg-sena-green/5"
                  }`}
                >
                  {valor === "verdadero" ? "Verdadero" : "Falso"}
                </button>
              );
            })}
          </div>
        )}

        {/* Renderizado de Numérica */}
        {pregunta.tipo === "numerica" && (
          <div className="flex flex-col gap-4">
            {instruccion && (
              <p className="text-sm text-sena-gray-dark/70 italic">
                <Markdown texto={instruccion} />
              </p>
            )}
            <div className="flex flex-wrap items-start gap-3">
              <Label htmlFor={`numerica-${qId}`} className="mt-2 text-sm font-semibold text-sena-blue shrink-0">
                Respuesta{pregunta.unidad ? ` en ${pregunta.unidad}` : ""}:
              </Label>
              <DecimalInput
                key={qId}
                id={`numerica-${qId}`}
                className="w-48 text-base border-sena-gray-dark/30"
                value={respuestaActual?.valorNumerico}
                onValue={handleNumerica}
              />
              {pregunta.unidad && (
                <span className="mt-2 text-sm font-semibold text-sena-gray-dark/70 shrink-0">
                  {pregunta.unidad}
                </span>
              )}
            </div>
            <p className="text-xs text-sena-gray-dark/70">
              Escribe solo el número. Puedes usar coma o punto para los decimales (3,5 o 3.5).
            </p>
          </div>
        )}

        {/* Renderizado de Ordenamiento */}
        {pregunta.tipo === "ordenamiento" && (
          <div className="flex flex-col gap-3">
            {instruccion && (
              <p className="text-sm text-sena-gray-dark/70 italic">
                <Markdown texto={instruccion} />
              </p>
            )}
            <p className="text-xs text-sena-gray-dark/70">
              Arrastra los elementos para ordenarlos correctamente.
            </p>
            <OrdenamientoRenderer
              elementos={(pregunta as any).elementos ?? []}
              onChange={handleOrdenamiento}
            />
          </div>
        )}

        {/* Renderizado de Completar */}
        {pregunta.tipo === "completar" && (
          <div className="flex flex-col gap-3">
            {instruccion && (
              <p className="text-sm text-sena-gray-dark/70 italic">
                <Markdown texto={instruccion} />
              </p>
            )}
            <p className="text-xs text-sena-gray-dark/70">
              Escribe o elige la palabra de cada espacio.
            </p>
            <CompletarRenderer
              segmentos={(pregunta as any).segmentos ?? []}
              espacios={respuestaActual?.espacios ?? {}}
              onChange={handleCompletar}
            />
          </div>
        )}

        {/* Renderizado de Clasificacion */}
        {pregunta.tipo === "clasificacion" && (
          <div className="flex flex-col gap-3">
            {instruccion && (
              <p className="text-sm text-sena-gray-dark/70 italic">
                <Markdown texto={instruccion} />
              </p>
            )}
            <p className="text-xs text-sena-gray-dark/70">
              Asigna cada elemento a la categoría que corresponde.
            </p>
            <ClasificacionRenderer
              categorias={(pregunta as any).categorias ?? []}
              elementos={(pregunta as any).elementos ?? []}
              clasificacion={respuestaActual?.clasificacion ?? {}}
              onChange={handleClasificacion}
            />
          </div>
        )}

        {/* Renderizado de Hotspot */}
        {pregunta.tipo === "hotspot" && (
          <div className="flex flex-col gap-3">
            {instruccion && (
              <p className="text-sm text-sena-gray-dark/70 italic">
                <Markdown texto={instruccion} />
              </p>
            )}
            <p className="text-xs text-sena-gray-dark/70">
              Haz clic sobre la imagen para marcar tu respuesta.
            </p>
            <HotspotRenderer
              imagen={(pregunta as any).imagen ?? ""}
              imagenAlt={(pregunta as any).imagenAlt ?? ""}
              click={respuestaActual?.hotspotClick ?? null}
              onChange={handleHotspot}
            />
          </div>
        )}

        {/* Renderizado de Emparejamiento */}
        {pregunta.tipo === "emparejamiento" && (
          <div className="flex flex-col space-y-4">
            {(pregunta.izquierdas ?? []).map((izq: string, index: number) => (
              <Card
                key={`emp-${index}`}
                className="shadow-none border border-sena-gray-dark/20 bg-sena-white"
              >
                <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <span className="text-base text-sena-blue font-medium md:flex-1">
                    <Markdown texto={izq} />
                  </span>
                  <div className="w-full md:w-72 shrink-0">
                    <Select
                      value={respuestaActual?.emparejamientos?.[izq] || ""}
                      onValueChange={(val) => handleEmparejamiento(izq, val)}
                    >
                      <SelectTrigger className="w-full border-sena-gray-dark/30 focus:ring-sena-green">
                        <SelectValue placeholder="Elige la pareja..." />
                      </SelectTrigger>
                      <SelectContent>
                        {(pregunta.derechas ?? []).map(
                          (der: string, i: number) => (
                            <SelectItem key={`der-${i}`} value={der}>
                              <Markdown texto={der} />
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
