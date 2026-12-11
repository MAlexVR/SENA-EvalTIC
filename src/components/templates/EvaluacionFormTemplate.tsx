"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { JsonUploader } from "@/components/molecules/JsonUploader";
import { Loader2, Save, FileDown } from "lucide-react";
import { AvisosCobertura } from "@/components/molecules/CoberturaBanco";
import { MENSAJE_CAMBIOS, useAvisoCambios } from "@/hooks/use-aviso-cambios";
import { coberturaBanco, TIPOS, type PreguntaBanco } from "@/lib/banco-preguntas";
import { TIPO_LABELS } from "@/types/preguntas";
import { validarRA, type ResultadoAprendizaje } from "@/lib/resultados-aprendizaje";
import { utcToLocalInput, localInputToISO } from "@/lib/effective-dates";

const evaluacionSchema = z.object({
  nombre: z.string().min(4, "El nombre debe tener al menos 4 caracteres"),
  descripcion: z.string().optional(),
  competencia: z.string().min(4, "Ingresa el nombre de la competencia"),
  codigoCompetencia: z.string().min(2, "Ingresa el código de competencia"),
  resultadoAprendizaje: z.string().min(4, "Ingresa el resultado de aprendizaje"),
  codigoRA: z.string().min(2, "Ingresa el código del resultado de aprendizaje"),
  fechaInicio: z.string().optional(),
  fechaFin: z.string().optional(),
  timeLimitMinutes: z.number().min(1, "Mínimo 1 minuto").max(120, "Máximo 120 minutos"),
  passingScorePercentage: z.number().min(1).max(100),
  maxIntentos: z.number().min(1, "Mínimo 1 intento").max(10, "Máximo 10 intentos"),
  seleccion_unica: z.number().min(0),
  seleccion_multiple: z.number().min(0),
  emparejamiento: z.number().min(0),
  verdadero_falso: z.number().min(0),
  completar: z.number().min(0),
  ordenamiento: z.number().min(0),
  hotspot: z.number().min(0),
  clasificacion: z.number().min(0),
  numerica: z.number().min(0),
  umbralMedio: z.number().int().min(1, "Mínimo 1").max(20, "Máximo 20"),
  umbralAlto: z.number().int().min(2, "Mínimo 2").max(50, "Máximo 50"),
}).refine((d) => d.umbralAlto > d.umbralMedio, {
  message: "Debe ser mayor que el número del nivel medio",
  path: ["umbralAlto"],
});

type EvaluacionFormValues = z.infer<typeof evaluacionSchema>;

interface EvaluacionFormTemplateProps {
  mode: "create" | "edit";
  evaluacionId?: string;
  defaultValues?: Partial<EvaluacionFormValues>;
  defaultPreguntas?: unknown[];
  defaultResultadosAprendizaje?: ResultadoAprendizaje[];
}

export function EvaluacionFormTemplate({
  mode,
  evaluacionId,
  defaultValues,
  defaultPreguntas,
  defaultResultadosAprendizaje,
}: EvaluacionFormTemplateProps) {
  const router = useRouter();
  const [preguntas, setPreguntas] = useState<PreguntaBanco[]>((defaultPreguntas ?? []) as PreguntaBanco[]);
  const [adicionales, setAdicionales] = useState<ResultadoAprendizaje[]>(
    defaultResultadosAprendizaje ?? [],
  );
  const editarRA = (indice: number, cambio: Partial<ResultadoAprendizaje>) =>
    setAdicionales((lista) => lista.map((r, i) => (i === indice ? { ...r, ...cambio } : r)));
  const [bancoInicial] = useState(preguntas);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  type ParExistente = {
    codigoCompetencia: string;
    competencia: string;
    codigoRA: string;
    resultadoAprendizaje: string;
  };
  const [paresExistentes, setParesExistentes] = useState<ParExistente[]>([]);

  useEffect(() => {
    fetch("/api/instructor/evaluaciones/competencias")
      .then((r) => r.json())
      .then((d) => {
        if (d.pares) setParesExistentes(d.pares);
      })
      .catch(() => {});
  }, []);

  const form = useForm<EvaluacionFormValues>({
    resolver: zodResolver(evaluacionSchema),
    defaultValues: {
      nombre: "",
      descripcion: "",
      competencia: "ORIENTAR INVESTIGACIÓN FORMATIVA SEGÚN REFERENTES TÉCNICOS",
      codigoCompetencia: "38199",
      resultadoAprendizaje: "PROPONER SOLUCIONES A LAS NECESIDADES DEL CONTEXTO SEGÚN RESULTADOS DE LA INVESTIGACIÓN",
      codigoRA: "580873",
      timeLimitMinutes: 30,
      passingScorePercentage: 65,
      maxIntentos: 1,
      seleccion_unica: 5,
      seleccion_multiple: 3,
      emparejamiento: 2,
      verdadero_falso: 0,
      completar: 0,
      ordenamiento: 0,
      hotspot: 0,
      clasificacion: 0,
      numerica: 0,
      umbralMedio: 2,
      umbralAlto: 3,
      ...(defaultValues ? (({ fechaInicio, fechaFin, ...rest }) => rest)(defaultValues) : {}),
      fechaInicio: utcToLocalInput(defaultValues?.fechaInicio),
      fechaFin: utcToLocalInput(defaultValues?.fechaFin),
    },
  });

  const onSubmit = async (values: EvaluacionFormValues) => {
    setError(null);
    const errorRA = validarRA(values.codigoRA, adicionales);
    if (errorRA) {
      setError(errorRA);
      return;
    }
    setIsSaving(true);

    const payload = {
      nombre: values.nombre,
      descripcion: values.descripcion || null,
      competencia: values.competencia,
      codigoCompetencia: values.codigoCompetencia,
      resultadoAprendizaje: values.resultadoAprendizaje,
      codigoRA: values.codigoRA,
      resultadosAprendizaje: adicionales,
      preguntas: preguntas.length > 0 ? preguntas : [],
      fechaInicio: localInputToISO(values.fechaInicio),
      fechaFin: localInputToISO(values.fechaFin),
      maxIntentos: values.maxIntentos,
      config: {
        timeLimitMinutes: values.timeLimitMinutes,
        passingScorePercentage: values.passingScorePercentage,
        distribucionPreguntas: {
          seleccion_unica: values.seleccion_unica,
          seleccion_multiple: values.seleccion_multiple,
          emparejamiento: values.emparejamiento,
          verdadero_falso: values.verdadero_falso,
          completar: values.completar,
          ordenamiento: values.ordenamiento,
          hotspot: values.hotspot,
          clasificacion: values.clasificacion,
          numerica: values.numerica,
        },
        aleatorizarOpciones: true,
        umbralAntiplagio: {
          medio: values.umbralMedio,
          alto: values.umbralAlto,
        },
      },
    };

    try {
      const res = await fetch(
        mode === "create"
          ? "/api/instructor/evaluaciones"
          : `/api/instructor/evaluaciones/${evaluacionId}`,
        {
          method: mode === "create" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Error al guardar la evaluación");
      }

      setGuardado(true);
      if (mode === "create" && preguntas.length === 0) {
        const created = await res.json();
        router.push(`/instructor/evaluaciones/${created.id}/preguntas`);
      } else {
        router.push("/instructor/evaluaciones");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setIsSaving(false);
    }
  };

  const bancoCambiado = preguntas !== bancoInicial;
  const [guardado, setGuardado] = useState(false);
  const hayCambios =
    !guardado &&
    (form.formState.isDirty ||
      bancoCambiado ||
      JSON.stringify(adicionales) !== JSON.stringify(defaultResultadosAprendizaje ?? []));
  useAvisoCambios(hayCambios);

  const valores = form.watch();
  const codigosRA = [valores.codigoRA, ...adicionales.map((r) => r.codigo.trim())].filter(Boolean);
  const distribucion = Object.fromEntries(TIPOS.map((t) => [t, valores[t] || 0]));
  const cobertura = useMemo(
    () => coberturaBanco(preguntas, distribucion, codigosRA),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preguntas, JSON.stringify(distribucion), codigosRA.join()],
  );
  const total = TIPOS.reduce((s, t) => s + (valores[t] || 0), 0);
  const medio = valores.umbralMedio || 2;
  const alto = valores.umbralAlto || 3;

  const numero = (
    name: "timeLimitMinutes" | "passingScorePercentage" | "maxIntentos" | "umbralMedio" | "umbralAlto",
    etiqueta: string,
    unidad: string,
    ayuda: React.ReactNode,
    min: number,
    max: number,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="content-start">
          <FormLabel className="font-semibold text-sena-blue">{etiqueta}</FormLabel>
          <div className="flex items-center gap-2">
            <FormControl>
              <Input
                type="number"
                min={min}
                max={max}
                className="w-24 text-right tabular-nums"
                value={Number.isNaN(field.value) ? "" : field.value}
                onChange={(e) => field.onChange(e.target.valueAsNumber)}
              />
            </FormControl>
            <span className="text-sm text-sena-gray-dark/70">{unidad}</span>
          </div>
          <p className="text-xs text-sena-gray-dark/70">{ayuda}</p>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const textoLargo = (
    name: "competencia" | "resultadoAprendizaje",
    etiqueta: string,
    ejemplo: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="min-w-0 content-start">
          <FormLabel className="font-semibold text-sena-blue">{etiqueta}</FormLabel>
          <FormControl>
            {/* Official names are long: they wrap and the box grows with them */}
            <Textarea
              {...field}
              rows={2}
              placeholder={ejemplo}
              className="resize-none"
              onChange={(e) => field.onChange(e.target.value.replace(/\n/g, " "))}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const codigo = (name: "codigoCompetencia" | "codigoRA", ejemplo: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="content-start">
          <FormLabel className="font-semibold text-sena-blue">Código *</FormLabel>
          <FormControl>
            <Input placeholder={ejemplo} className="font-mono" {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <Seccion titulo="Información general">
              <FormField
                control={form.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-semibold text-sena-blue">Nombre de la evaluación *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej: Investigación Formativa, competencia 38199" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-semibold text-sena-blue">Descripción</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Opcional" className="resize-none" rows={2} {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
            </Seccion>

            <Seccion titulo="Competencia y resultados de aprendizaje">
              {paresExistentes.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="reutilizar" className="font-semibold text-sena-blue">
                    Reutilizar una competencia y su resultado de aprendizaje
                  </Label>
                  <select
                    id="reutilizar"
                    className="h-9 w-full min-w-0 rounded-md border border-input bg-white px-2 text-sm"
                    value=""
                    onChange={(e) => {
                      const found = paresExistentes[Number(e.target.value)];
                      if (!found) return;
                      const opciones = { shouldValidate: true, shouldDirty: true };
                      form.setValue("codigoCompetencia", found.codigoCompetencia, opciones);
                      form.setValue("competencia", found.competencia, opciones);
                      form.setValue("codigoRA", found.codigoRA, opciones);
                      form.setValue("resultadoAprendizaje", found.resultadoAprendizaje, opciones);
                    }}
                  >
                    <option value="">Elige una de tus evaluaciones anteriores…</option>
                    {paresExistentes.map((p, i) => (
                      <option key={`${p.codigoCompetencia}::${p.codigoRA}`} value={i}>
                        {p.codigoRA} · {p.resultadoAprendizaje} (competencia {p.codigoCompetencia})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-sena-gray-dark/70">Rellena los cuatro campos de abajo.</p>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
                {codigo("codigoCompetencia", "38199")}
                {textoLargo("competencia", "Competencia *", "ORIENTAR INVESTIGACIÓN FORMATIVA...")}
                {codigo("codigoRA", "580873")}
                {textoLargo("resultadoAprendizaje", "Resultado de aprendizaje *", "PROPONER SOLUCIONES...")}
              </div>

              {/* Additional RA of the same competencia */}
              {adicionales.map((ra, i) => (
                <div key={i} className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                  <Input
                    aria-label={`Código del resultado de aprendizaje adicional ${i + 1}`}
                    placeholder="Código RA"
                    className="font-mono"
                    value={ra.codigo}
                    onChange={(e) => editarRA(i, { codigo: e.target.value })}
                  />
                  <Textarea
                    aria-label={`Nombre del resultado de aprendizaje adicional ${i + 1}`}
                    placeholder="Resultado de aprendizaje"
                    className="min-h-9 resize-none"
                    rows={1}
                    value={ra.nombre}
                    onChange={(e) => editarRA(i, { nombre: e.target.value.replace(/\n/g, " ") })}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAdicionales((lista) => lista.filter((_, j) => j !== i))}
                  >
                    Quitar
                  </Button>
                </div>
              ))}
              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAdicionales((lista) => [...lista, { codigo: "", nombre: "" }])}
                >
                  Agregar otro resultado de aprendizaje
                </Button>
                {adicionales.length > 0 && (
                  <p className="text-xs text-sena-gray-dark/70">
                    Con varios resultados, cada pregunta necesita su codigoRA (las que no lo tengan no se
                    presentan) y se aprueba con mínimo 60% en cada uno; el puntaje mínimo general no se usa.
                  </p>
                )}
              </div>
            </Seccion>

            <Seccion
              titulo="Banco de preguntas"
              accion={
                mode === "edit" && evaluacionId && (
                  <div className="flex gap-2">
                    {preguntas.length > 0 && (
                      <Button type="button" variant="outline" size="sm" asChild>
                        <a href={`/api/instructor/evaluaciones/${evaluacionId}/preguntas`}>
                          <FileDown size={13} /> Descargar
                        </a>
                      </Button>
                    )}
                    <Button type="button" variant="outline" size="sm" asChild>
                      <Link href={`/instructor/evaluaciones/${evaluacionId}/preguntas`}>Editar preguntas</Link>
                    </Button>
                  </div>
                )
              }
            >
              <p className="text-sm text-sena-gray-dark/70">
                {preguntas.length > 0
                  ? `${preguntas.length} preguntas${bancoCambiado ? ", se guardan con la evaluación" : " guardadas"}.`
                  : mode === "create"
                    ? "Es opcional ahora: si lo dejas vacío, al crear la evaluación se abre el editor de preguntas."
                    : "El banco está vacío."}
              </p>
              <JsonUploader
                codigosRA={codigosRA}
                existentes={preguntas}
                onPreguntasLoad={setPreguntas}
              />
              {bancoCambiado && preguntas.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setPreguntas(bancoInicial)}>
                  Deshacer la importación
                </Button>
              )}
            </Seccion>
          </div>

          <div className="min-w-0 space-y-4">
            <Seccion titulo="Tiempo, aprobación e intentos">
              <div className="grid gap-4 sm:grid-cols-3">
                {numero("timeLimitMinutes", "Tiempo límite", "minutos", "Al acabarse se envía lo respondido. Máximo 120.", 1, 120)}
                {numero("passingScorePercentage", "Puntaje para aprobar", "%", adicionales.length > 0 ? "No se usa con varios resultados de aprendizaje." : "Ejemplo: 65 aprueba con 65 de 100.", 1, 100)}
                {numero("maxIntentos", "Intentos por aprendiz", valores.maxIntentos === 1 ? "intento" : "intentos", "En la ficha puedes dar más a un aprendiz. Máximo 10.", 1, 10)}
              </div>
            </Seccion>

            <Seccion titulo="Preguntas por tipo">
              <p className="text-sm text-sena-gray-dark/70">
                Cuántas preguntas de cada tipo recibe cada aprendiz, elegidas al azar del banco. Ejemplo:
                con 20 de selección única en el banco y 5 aquí, cada uno responde 5, que pueden ser distintas.
              </p>
              <div className="grid gap-x-8 sm:grid-cols-2">
                {TIPOS.map((tipo) => {
                  const t = cobertura.tipos.find((x) => x.tipo === tipo)!;
                  return (
                    <FormField
                      key={tipo}
                      control={form.control}
                      name={tipo}
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between gap-3 border-b border-sena-gray-dark/10 py-2">
                          <div className="min-w-0">
                            <FormLabel className="text-sm text-sena-blue">{TIPO_LABELS[tipo]}</FormLabel>
                            <p className={`text-xs tabular-nums ${t.pedidas > t.disponibles && preguntas.length > 0 ? "font-semibold text-amber-800" : "text-sena-gray-dark/70"}`}>
                              {t.enBanco} en el banco
                            </p>
                          </div>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              className="w-20 shrink-0 text-right tabular-nums"
                              value={Number.isNaN(field.value) ? "" : field.value}
                              onChange={(e) => field.onChange(e.target.valueAsNumber)}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  );
                })}
              </div>
              <p className="flex justify-between text-sm font-semibold text-sena-blue">
                <span>Total pedido por aprendiz</span>
                <span className="tabular-nums">{total}</span>
              </p>
              {preguntas.length > 0 && <AvisosCobertura cobertura={cobertura} />}
            </Seccion>

            <Seccion titulo="Control de salidas (antiplagio)">
              <p className="text-sm text-sena-gray-dark/70">
                Una incidencia es cada vez que el aprendiz sale de la evaluación: cambia de pestaña o de
                aplicación, sale de pantalla completa o presiona Impr Pant. El nivel medio es informativo;
                el umbral alto anula el intento con nota 0.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {numero("umbralMedio", "Nivel medio desde", "incidencias", "Solo cambia la etiqueta y el color en los reportes.", 1, 20)}
                {numero("umbralAlto", "Anular (nota 0) al llegar a", "incidencias", `Ejemplo: con ${alto}, a la salida número ${alto} el intento se envía automáticamente y queda anulado. Puedes restaurar la nota desde Resultados.`, 2, 50)}
              </div>
              <p className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-800">Sin incidencias (0)</span>
                {medio > 1 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
                    Bajo (1{medio - 1 > 1 ? `-${medio - 1}` : ""})
                  </span>
                )}
                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-orange-800">
                  Medio ({medio}{alto - 1 > medio ? `-${alto - 1}` : ""})
                </span>
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-800">Anulada ({alto} o más)</span>
              </p>
            </Seccion>

            <Seccion titulo="Fechas (opcional)">
              <div className="grid gap-4 sm:grid-cols-2">
                {(["fechaInicio", "fechaFin"] as const).map((name) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold text-sena-blue">
                          {name === "fechaInicio" ? "Disponible desde" : "Disponible hasta"}
                        </FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>
              <p className="text-xs text-sena-gray-dark/70">
                Vacías: sin límite mientras la evaluación esté activa. Si una ficha tiene fechas propias,
                se usan las de la ficha. Las respuestas correctas se publican cuando se cierra para todas sus fichas.
              </p>
            </Seccion>
          </div>
        </div>

        <div className="sticky -bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-sena-gray-dark/10 bg-white px-4 py-3 md:-bottom-6">
          <p className="mr-auto text-sm" role="status">
            {error ? (
              <span className="text-red-700">{error}</span>
            ) : Object.keys(form.formState.errors).length > 0 ? (
              <span className="text-red-700">Revisa los campos marcados en rojo.</span>
            ) : (
              <span className="text-sena-gray-dark/70">{hayCambios ? "Cambios sin guardar" : ""}</span>
            )}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (hayCambios && !window.confirm(MENSAJE_CAMBIOS)) return;
              router.push("/instructor/evaluaciones");
            }}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={isSaving}
            className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {isSaving ? "Guardando..." : mode === "create" ? "Crear evaluación" : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </Form>
  );
}

function Seccion({
  titulo,
  accion,
  children,
}: {
  titulo: string;
  accion?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-sena-gray-dark/10 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sena-gray-dark/10 px-4 py-3 md:px-5">
        <h2 className="text-base font-semibold text-sena-blue">{titulo}</h2>
        {accion}
      </div>
      <div className="space-y-4 p-4 md:p-5">{children}</div>
    </section>
  );
}
