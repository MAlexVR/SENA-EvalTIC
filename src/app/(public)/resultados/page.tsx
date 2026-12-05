"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useEvaluacionStore } from "@/stores/evaluacion-store";
import { APP_CONFIG } from "@/lib/config";
import { calcularCreditoPregunta } from "@/lib/score";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileDown,
  Home,
  ChevronDown,
  ChevronUp,
  MessageSquareText,
  AlertCircle,
  FlaskConical,
  LayoutDashboard,
  Loader2,
  ShieldAlert,
  AlertTriangle,
  Ban,
} from "lucide-react";
import { generatePDF, savePdf } from "@/lib/pdf-generator";
import { fmtScore, cn } from "@/lib/utils";
import { TIPO_LABELS } from "@/types/preguntas";

export default function ResultadosPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  // El correo al instructor ahora se envía server-side en /api/evaluacion/finalizar
  // No se necesita estado de email en el cliente

  const {
    datosAprendiz,
    estado,
    preguntasSeleccionadas,
    respuestas,
    tiempoTranscurrido,
    reiniciarEstado,
    testMode,
    aprendizInfo,
    evaluacionId,
    incidenciasAntiplagio,
    umbralAntiplagio,
    anulada,
    resultado: storeResultado,
  } = useEvaluacionStore();

  const umbralMedio = umbralAntiplagio?.medio ?? 2;
  const umbralAlto = umbralAntiplagio?.alto ?? 3;

  useEffect(() => {
    setMounted(true);
    if (estado !== "resultados") {
      router.push("/");
    }
  }, [estado, router]);

  // Use the server-computed result stored by finalizarEvaluacion — authoritative denominator
  const result = mounted && estado === "resultados" ? storeResultado : null;

  // El correo al instructor se envía automáticamente server-side en finalizar/route.ts

  // In test mode build a synthetic DatosAprendiz from aprendizInfo
  const effectiveDatos = datosAprendiz ?? (testMode && aprendizInfo
    ? {
        nombres: aprendizInfo.nombres,
        apellidos: aprendizInfo.apellidos,
        tipoDocumento: aprendizInfo.tipoDocumento,
        numeroDocumento: "— Modo Prueba —",
        correo: aprendizInfo.email ?? "",
        ficha: "— Modo Prueba —",
        programaFormacion: aprendizInfo.programa,
      }
    : null);

  if (!mounted || estado !== "resultados" || (!anulada && !result) || !effectiveDatos) {
    return (
      <div className="flex h-[calc(100vh-140px)] items-center justify-center">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="h-12 w-12 border-4 border-sena-green border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sena-blue font-medium">Calculando resultados...</p>
        </div>
      </div>
    );
  }

  // Para evaluaciones anuladas, forzar puntaje 0 independientemente del cálculo cliente
  const anuladaResult = {
    // An annulled attempt keeps its competencia and RA in the report
    ...result,
    puntajeTotal: 0,
    aprobado: false,
    preguntasCorrectas: 0,
    preguntasIncorrectas: preguntasSeleccionadas.length,
    preguntasParciales: 0,
    totalPreguntas: result?.totalPreguntas ?? preguntasSeleccionadas.length,
    puntajePorTema: {} as Record<string, number>,
  };
  const displayResult = anulada ? anuladaResult : result!;

  const {
    puntajeTotal,
    preguntasCorrectas,
    preguntasParciales,
    totalPreguntas,
    aprobado,
    puntajePorTema,
  } = displayResult;

  // Legacy (JSON) mode has no evaluation record: APP_CONFIG describes it
  const competencia =
    result?.competencia ?? aprendizInfo?.curriculo?.competencia ?? APP_CONFIG.competencia;
  const aprendizajes = result?.resultadosRA ??
    result?.aprendizajes ??
    aprendizInfo?.curriculo?.aprendizajes ?? [APP_CONFIG.resultadoAprendizaje];

  // Bar chart data
  const temasData = puntajePorTema
    ? Object.keys(puntajePorTema).map((tema) => ({
        tema,
        puntaje: Math.round(puntajePorTema[tema]),
      }))
    : [];

  const getBarColor = (puntaje: number) => {
    if (puntaje >= 65) return "bg-sena-green";
    if (puntaje >= 40) return "bg-amber-500";
    return "bg-red-500";
  };

  const getBarTextColor = (puntaje: number) => {
    if (puntaje >= 65) return "text-sena-green";
    if (puntaje >= 40) return "text-amber-600";
    return "text-red-500";
  };

  const handleDescargarPDF = async () => {
    try {
      setIsGeneratingPDF(true);
      if (!effectiveDatos || !displayResult) return;

      const bytes = await generatePDF(
        effectiveDatos,
        displayResult,
        tiempoTranscurrido,
        preguntasSeleccionadas,
        respuestas,
        incidenciasAntiplagio ?? undefined,
        umbralAntiplagio ?? undefined,
      );

      const fileName = `Evaluacion_${effectiveDatos.nombres.replaceAll(" ", "")}_${testMode ? "ModoPrueba" : effectiveDatos.numeroDocumento}.pdf`;
      savePdf(bytes, fileName);
    } catch (error) {
      console.error("Error al generar PDF:", error);
      alert("Hubo un error al generar el PDF. Por favor, intente de nuevo.");
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handleVolverInicio = () => {
    reiniciarEstado();
    router.push(testMode ? "/instructor/evaluaciones" : "/");
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  // Helper to determine if a question was answered correctly (supports partial credit)
  const getQuestionResult = (q: any) => {
    const qId = String(q.id);
    const userAnswer = respuestas[qId];

    if (!userAnswer) {
      return {
        status: "sin_responder" as const,
        userText: "No respondida",
        correctText: "",
        creditoInfo: null as string | null,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    const credito = calcularCreditoPregunta(q, userAnswer);
    const status =
      credito === 1
        ? ("correcta" as const)
        : credito > 0
          ? ("parcial" as const)
          : ("incorrecta" as const);

    if (q.tipo === "seleccion_unica" || q.tipo === "seleccion_multiple") {
      const selectedTexts =
        q.opciones
          ?.filter((o: any) => userAnswer.respuestaIds?.includes(o.id))
          .map((o: any) => o.texto) || [];

      const correctIds: string[] = q.respuestaCorrecta || [];
      const correctTexts =
        q.opciones
          ?.filter((o: any) => correctIds.includes(o.id))
          .map((o: any) => o.texto) || [];

      const aciertos = (userAnswer.respuestaIds ?? []).filter((id: string) =>
        correctIds.includes(id),
      ).length;
      const creditoInfo =
        q.tipo === "seleccion_multiple" && status === "parcial"
          ? `${aciertos} de ${correctIds.length} opciones correctas`
          : null;

      return {
        status,
        userText: selectedTexts.join("; ") || "Ninguna selección",
        correctText: status !== "correcta" ? correctTexts.join("; ") : "",
        creditoInfo,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    if (q.tipo === "emparejamiento") {
      const pares: any[] = q.pares || [];
      const emps = userAnswer.emparejamientos || {};

      const paresCorrectos = pares.filter(
        (par: any) => (emps[par.izquierda] ?? "") === par.derecha,
      ).length;

      const userPairs = pares.map(
        (par: any) =>
          `${par.izquierda} → ${emps[par.izquierda] || "Sin selección"}`,
      );
      const correctPairs = pares.map(
        (par: any) => `${par.izquierda} → ${par.derecha}`,
      );

      const creditoInfo =
        status === "parcial"
          ? `${paresCorrectos} de ${pares.length} pares correctos`
          : null;

      return {
        status,
        userText: userPairs.join("; "),
        correctText: status !== "correcta" ? correctPairs.join("; ") : "",
        creditoInfo,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    if (q.tipo === "verdadero_falso") {
      const seleccionado: string | undefined = userAnswer.respuestaIds?.[0];
      const correcto: string | undefined = (q.respuestaCorrecta as string[])?.[0];
      const toLabel = (v: string | undefined) =>
        v === "verdadero" ? "Verdadero" : v === "falso" ? "Falso" : "Sin respuesta";

      return {
        status,
        userText: toLabel(seleccionado),
        correctText: status !== "correcta" ? toLabel(correcto) : "",
        creditoInfo: null,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    if (q.tipo === "numerica") {
      const unidad: string = q.unidad ?? "";
      const unitSuffix = unidad ? ` ${unidad}` : "";
      const valor = userAnswer.valorNumerico;
      const userText =
        valor !== undefined && valor !== null
          ? `${valor}${unitSuffix}`
          : "Sin respuesta";
      const respuestaCorrecta: number = q.respuestaCorrecta ?? 0;
      const tolerancia: number = q.tolerancia ?? 0;
      const correctText =
        status !== "correcta"
          ? tolerancia > 0
            ? `${respuestaCorrecta} ± ${tolerancia}${unitSuffix}`
            : `${respuestaCorrecta}${unitSuffix}`
          : "";
      return {
        status,
        userText,
        correctText,
        creditoInfo: null,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    if (q.tipo === "ordenamiento") {
      const elementos: { id: string; texto: string }[] = q.elementos ?? [];
      const idToTexto = Object.fromEntries(elementos.map((e: any) => [e.id, e.texto]));
      const respuestaCorrecta: string[] = q.respuestaCorrecta ?? [];
      const studentOrder: string[] = userAnswer.ordenamiento ?? [];

      const aciertos = respuestaCorrecta.filter(
        (id, i) => studentOrder[i] === id,
      ).length;

      const userText =
        studentOrder.length > 0
          ? studentOrder.map((id, i) => {
              const isOk = respuestaCorrecta[i] === id;
              return `${i + 1}. ${idToTexto[id] ?? id}${isOk ? " ✓" : " ✗"}`;
            }).join(" | ")
          : "Sin respuesta";

      const correctText =
        status !== "correcta"
          ? respuestaCorrecta.map((id, i) => `${i + 1}. ${idToTexto[id] ?? id}`).join(" | ")
          : "";

      const creditoInfo =
        status === "parcial"
          ? `${aciertos} de ${respuestaCorrecta.length} posiciones correctas`
          : null;

      return {
        status,
        userText,
        correctText,
        creditoInfo,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    if (q.tipo === "clasificacion") {
      const categorias: { id: string; etiqueta: string }[] = q.categorias ?? [];
      const elementos: { id: string; texto: string }[] = q.elementos ?? [];
      const correctMap: Record<string, string[]> = q.respuestaCorrecta ?? {};
      const studentMap: Record<string, string[]> = userAnswer.clasificacion ?? {};

      // Build element → correct category map
      const elementoToCorrectCat: Record<string, string> = {};
      for (const [catId, arr] of Object.entries(correctMap)) {
        for (const elemId of arr as string[]) {
          elementoToCorrectCat[elemId] = catId;
        }
      }
      // Build element → student category map
      const elementoToStudentCat: Record<string, string> = {};
      for (const [catId, arr] of Object.entries(studentMap)) {
        for (const elemId of arr as string[]) {
          elementoToStudentCat[elemId] = catId;
        }
      }

      const catLabel = (catId: string) =>
        categorias.find((c) => c.id === catId)?.etiqueta ?? catId;

      const aciertos = elementos.filter(
        (e) => elementoToStudentCat[e.id] === elementoToCorrectCat[e.id],
      ).length;

      const userText = elementos
        .map((e) => {
          const studentCat = elementoToStudentCat[e.id];
          const correctCat = elementoToCorrectCat[e.id];
          const isOk = studentCat === correctCat;
          const assigned = studentCat ? catLabel(studentCat) : "Sin clasificar";
          return `${e.texto} → ${assigned}${isOk ? " ✓" : " ✗"}`;
        })
        .join(" | ");

      const correctText =
        status !== "correcta"
          ? elementos
              .map((e) => `${e.texto} → ${catLabel(elementoToCorrectCat[e.id] ?? "")}`)
              .join(" | ")
          : "";

      const creditoInfo =
        status === "parcial"
          ? `${aciertos} de ${elementos.length} elementos correctos`
          : null;

      return {
        status,
        userText: userText || "Sin respuesta",
        correctText,
        creditoInfo,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    if (q.tipo === "hotspot") {
      const zonas: { id: string; etiqueta: string; esCorrecta?: boolean }[] = (q as any).zonas ?? [];
      const correctas = zonas.filter((z) => z.esCorrecta);
      const selectedIds: string[] = userAnswer.respuestaIds ?? [];

      const aciertos = correctas.filter((z) => selectedIds.includes(z.id)).length;

      const userText =
        selectedIds.length > 0
          ? selectedIds
              .map((id) => {
                const zona = zonas.find((z) => z.id === id);
                const isOk = correctas.some((z) => z.id === id);
                return `${zona?.etiqueta ?? id}${isOk ? " ✓" : " ✗"}`;
              })
              .join(", ")
          : "Ninguna zona seleccionada";

      const correctText =
        status !== "correcta"
          ? correctas.map((z) => z.etiqueta).join(", ") || "—"
          : "";

      const creditoInfo =
        status === "parcial"
          ? `${aciertos} de ${correctas.length} zonas correctas`
          : null;

      return {
        status,
        userText,
        correctText,
        creditoInfo,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    if (q.tipo === "completar") {
      const segmentos: Array<{ tipo: "texto" | "espacio"; contenido?: string; id?: string; respuestaCorrecta?: string }> = q.segmentos ?? [];
      const espacioSegs = segmentos.filter((s) => s.tipo === "espacio") as Array<{ tipo: "espacio"; id: string; respuestaCorrecta?: string }>;
      const espaciosRespuestas: Record<string, string> = userAnswer.espacios ?? {};

      const aciertos = espacioSegs.filter((s) => {
        const student = (espaciosRespuestas[s.id] ?? "").trim().toLowerCase();
        const correct = (s.respuestaCorrecta ?? "").trim().toLowerCase();
        return student === correct;
      }).length;

      // Build filled sentence with color markers for display
      const userText = segmentos.map((s) => {
        if (s.tipo === "texto") return s.contenido ?? "";
        const answer = espaciosRespuestas[s.id ?? ""] ?? "";
        const isOk = answer.trim().toLowerCase() === (s.respuestaCorrecta ?? "").trim().toLowerCase();
        return answer ? `[${answer}${isOk ? "✓" : "✗"}]` : "[—]";
      }).join("");

      const correctText =
        status !== "correcta"
          ? segmentos.map((s) => {
              if (s.tipo === "texto") return s.contenido ?? "";
              return `[${s.respuestaCorrecta ?? ""}]`;
            }).join("")
          : "";

      const creditoInfo =
        status === "parcial"
          ? `${aciertos} de ${espacioSegs.length} espacios correctos`
          : null;

      return {
        status,
        userText,
        correctText,
        creditoInfo,
        retroalimentacion: q.retroalimentacion || "",
      };
    }

    return {
      status: "sin_responder" as const,
      userText: "-",
      correctText: "",
      creditoInfo: null,
      retroalimentacion: "",
    };
  };

  return (
    <div className="w-full min-h-[calc(100vh-140px)] flex flex-col items-center py-8 px-4 bg-sena-gray-light/30">
      <div className="container max-w-4xl mx-auto space-y-8 animate-slideUpAndFade">
        {/* Evaluación anulada — banner prominente */}
        {anulada && (
          <div className="flex items-start gap-4 bg-red-50 border-2 border-red-400 rounded-xl px-5 py-4">
            <Ban className="h-7 w-7 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-base font-black text-red-700 uppercase tracking-wide">Evaluación Anulada por Antiplagio</p>
              <p className="text-sm text-red-600 mt-1">
                Se superó el límite de incidencias registradas durante la sesión. Esta evaluación ha sido
                calificada automáticamente con <span className="font-bold">0%</span> y quedó registrada en la base de datos.
              </p>
              {(aprendizInfo?.competencia || aprendizInfo?.resultadoAprendizaje) && (
                <div className="mt-3 space-y-1 text-xs text-red-700/80">
                  {aprendizInfo.competencia && (
                    <p><span className="font-semibold">Competencia:</span> {aprendizInfo.competencia}</p>
                  )}
                  {aprendizInfo.resultadoAprendizaje && (
                    <p><span className="font-semibold">Resultado de Aprendizaje:</span> {aprendizInfo.resultadoAprendizaje}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Test mode banner */}
        {testMode && (
          <div className="flex items-center gap-3 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3">
            <FlaskConical className="h-5 w-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-700">MODO PRUEBA — Los resultados no han sido guardados</p>
              <p className="text-xs text-amber-600">Este informe es solo para revisión del instructor y no quedará registrado en la base de datos.</p>
            </div>
          </div>
        )}

        {/* Header summary */}
        <div className="text-center space-y-4">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-sena-blue">
            Resumen de Resultados
          </h1>
          <p className="text-lg text-sena-gray-dark/80">
            {effectiveDatos.nombres} {effectiveDatos.apellidos}
            {!testMode && ` — Ficha: ${effectiveDatos.ficha}`}
          </p>
          <div className="inline-flex flex-col gap-1 bg-sena-blue/5 border border-sena-blue/20 rounded-xl px-6 py-3 text-left max-w-2xl mx-auto">
            <p className="text-sm">
              <span className="font-bold text-sena-blue">Competencia: </span>
              <span className="text-sena-gray-dark">
                {competencia.codigo} - {competencia.nombre}
              </span>
            </p>
            <p className="text-sm">
              <span className="font-bold text-sena-blue">
                Resultado de aprendizaje:{" "}
              </span>
              <span className="text-sena-gray-dark">
                {aprendizajes.map((ra) => `${ra.codigo} - ${ra.nombre}`).join("; ")}
              </span>
            </p>
          </div>
        </div>

        {!anulada && result?.resultadosRA && (
          <Card className="border-t-[6px] border-t-sena-blue shadow-lg">
            <CardHeader className="pb-2">
              <CardTitle className="text-xl font-bold text-sena-blue text-center">
                Resultados de Aprendizaje
              </CardTitle>
              <CardDescription className="text-center">
                Para aprobar se requiere mínimo 60% en cada uno
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {result.resultadosRA.map((ra) => (
                <div key={ra.codigo} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-sena-blue font-semibold">
                    {ra.codigo} - {ra.nombre}
                  </span>
                  <span className={cn("font-bold shrink-0", ra.aprobado ? "text-sena-green" : "text-red-500")}>
                    {fmtScore(ra.puntaje)}% — {ra.aprobado ? "Aprobado" : "No aprobado"}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Main Score Card */}
          <Card
            className={`border-t-[6px] shadow-lg ${aprobado ? "border-t-sena-green" : "border-t-red-500"}`}
          >
            <CardHeader className="text-center pb-2">
              <CardTitle className="text-2xl font-bold text-sena-blue">
                Calificación Final
              </CardTitle>
              <CardDescription>Puntaje obtenido sobre 100</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center pt-4 pb-8 space-y-6">
              <div
                className="relative w-48 h-48"
                role="img"
                aria-label={`Calificación final: ${fmtScore(puntajeTotal)} sobre 100`}
              >
                <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle cx="80" cy="80" r="70" fill="none" stroke="#E5E7EB" strokeWidth="12" />
                  <circle
                    cx="80"
                    cy="80"
                    r="70"
                    fill="none"
                    stroke={aprobado ? "#39A900" : "#EF4444"}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 70}
                    strokeDashoffset={
                      2 * Math.PI * 70 * (1 - Math.min(Math.max(puntajeTotal, 0), 100) / 100)
                    }
                  />
                </svg>
                <div
                  className="absolute inset-0 flex items-center justify-center"
                  style={{ color: aprobado ? "#39A900" : "#EF4444" }}
                >
                  <span className="flex items-baseline tabular-nums">
                    <span
                      className={cn(
                        "font-black leading-none",
                        // Decimals need a smaller size to stay clear of the ring
                        fmtScore(puntajeTotal).toString().length > 3 ? "text-4xl" : "text-5xl",
                      )}
                    >
                      {fmtScore(puntajeTotal)}
                    </span>
                    <span className="ml-0.5 text-2xl font-bold">%</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 font-bold text-lg">
                {aprobado ? (
                  <>
                    <CheckCircle2 className="text-sena-green w-6 h-6" />
                    <span className="text-sena-green uppercase tracking-wider">
                      Aprobado
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="text-red-500 w-6 h-6" />
                    <span className="text-red-500 uppercase tracking-wider">
                      No Aprobado
                    </span>
                  </>
                )}
              </div>

              <div className="w-full grid grid-cols-3 divide-x divide-sena-gray-dark/20 border-t border-sena-gray-dark/20 pt-4">
                <div className="flex flex-col items-center text-center px-2">
                  <span className="text-xs text-sena-gray-dark/70 font-bold uppercase mb-1">
                    Completas
                  </span>
                  <span className="text-xl font-bold text-sena-green">
                    {preguntasCorrectas}
                  </span>
                </div>
                {preguntasParciales > 0 && (
                  <div className="flex flex-col items-center text-center px-2">
                    <span className="text-xs text-sena-gray-dark/70 font-bold uppercase mb-1">
                      Parciales
                    </span>
                    <span className="text-xl font-bold text-amber-500">
                      {preguntasParciales}
                    </span>
                  </div>
                )}
                <div className="flex flex-col items-center text-center px-2">
                  <span className="text-xs text-sena-gray-dark/70 font-bold uppercase mb-1">
                    Tiempo
                  </span>
                  <span className="text-base font-bold text-sena-blue flex items-center gap-1">
                    <Clock className="w-4 h-4 text-sena-green" />
                    {formatTime(tiempoTranscurrido)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Performance by Topic — Horizontal Bars */}
          <Card className="border-t-[6px] border-t-sena-blue shadow-lg flex flex-col">
            <CardHeader className="pb-2">
              <CardTitle className="text-xl font-bold text-sena-blue text-center">
                Desempeño por Área
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-center gap-4 pb-6">
              {temasData.length > 0 ? (
                temasData.map((item) => (
                  <div key={item.tema} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-sena-blue font-semibold truncate max-w-[70%]">
                        {item.tema}
                      </span>
                      <span
                        className={`font-bold ${getBarTextColor(item.puntaje)}`}
                      >
                        {fmtScore(item.puntaje)}%
                      </span>
                    </div>
                    <div className="w-full bg-sena-gray-light rounded-full h-3 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${getBarColor(item.puntaje)}`}
                        style={{ width: `${item.puntaje}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sena-gray-dark/60 text-center italic">
                  No hay datos suficientes para generar el gráfico por temática.
                </p>
              )}
              {temasData.length > 0 && (
                <div className="flex items-center gap-4 text-xs text-sena-gray-dark/70 pt-2 border-t border-sena-gray-dark/10">
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-full bg-sena-green inline-block" />{" "}
                    ≥65%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />{" "}
                    40-64%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />{" "}
                    &lt;40%
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Session integrity / antiplagio */}
        {incidenciasAntiplagio !== null && (
          <Card className={cn(
            "shadow-md border-t-[4px]",
            incidenciasAntiplagio < umbralMedio
              ? "border-t-sena-green"
              : incidenciasAntiplagio < umbralAlto
              ? "border-t-amber-400"
              : "border-t-red-500"
          )}>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-bold text-sena-blue flex items-center gap-2">
                <ShieldAlert className="w-5 h-5" />
                Integridad de Sesión
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <span className={cn(
                "inline-flex items-center gap-2 text-sm font-bold px-4 py-2 rounded-full shrink-0",
                incidenciasAntiplagio < umbralMedio
                  ? "bg-green-100 text-green-700"
                  : incidenciasAntiplagio < umbralAlto
                  ? "bg-amber-100 text-amber-700"
                  : "bg-red-100 text-red-700"
              )}>
                {incidenciasAntiplagio < umbralMedio ? (
                  <><CheckCircle2 className="w-4 h-4" /> {incidenciasAntiplagio === 0 ? "Sin incidencias" : `${incidenciasAntiplagio} ${incidenciasAntiplagio === 1 ? "incidencia" : "incidencias"}`}</>
                ) : (
                  <><AlertTriangle className="w-4 h-4" /> {incidenciasAntiplagio} {incidenciasAntiplagio === 1 ? "incidencia registrada" : "incidencias registradas"}</>
                )}
              </span>
              <p className="text-sm text-sena-gray-dark/70">
                {incidenciasAntiplagio < umbralMedio
                  ? "La sesión transcurrió sin incidencias significativas."
                  : incidenciasAntiplagio < umbralAlto
                  ? "Se detectaron cambios de contexto durante la evaluación. El instructor revisará el reporte."
                  : "Se registraron múltiples incidencias. El instructor evaluará la integridad de esta sesión."}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Detailed question review — hidden when annulled (no answer key leak) */}
        {!anulada && <Card className="shadow-lg border-t-[6px] border-t-sena-green">
          <CardHeader
            className="cursor-pointer select-none"
            onClick={() => setShowDetail(!showDetail)}
          >
            <div className="flex items-center justify-between">
              <CardTitle className="text-xl font-bold text-sena-blue flex items-center gap-2">
                <MessageSquareText className="w-5 h-5" />
                Detalle de Respuestas
              </CardTitle>
              {showDetail ? (
                <ChevronUp className="w-5 h-5 text-sena-gray-dark" />
              ) : (
                <ChevronDown className="w-5 h-5 text-sena-gray-dark" />
              )}
            </div>
            <CardDescription>
              Revise cada pregunta, su respuesta, la correcta y la
              retroalimentación.
            </CardDescription>
          </CardHeader>
          {showDetail && (
            <CardContent className="space-y-4 pt-0">
              {preguntasSeleccionadas.map((q, index) => {
                const qResult = getQuestionResult(q);
                const statusColor =
                  qResult.status === "correcta"
                    ? "border-l-sena-green bg-sena-green/5"
                    : qResult.status === "parcial"
                      ? "border-l-amber-500 bg-amber-50"
                      : qResult.status === "incorrecta"
                        ? "border-l-red-500 bg-red-50"
                        : "border-l-amber-500 bg-amber-50";

                return (
                  <div
                    key={q.id}
                    className={`border-l-4 rounded-lg p-4 space-y-2 ${statusColor}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-sena-blue">
                        Pregunta {index + 1}{" "}
                        <span className="font-normal text-sena-gray-dark/70">
                          ({q.tema || "General"} •{" "}
                          {TIPO_LABELS[q.tipo as keyof typeof TIPO_LABELS] ?? q.tipo})
                        </span>
                      </h4>
                      {qResult.status === "correcta" ? (
                        <CheckCircle2 className="w-5 h-5 text-sena-green shrink-0" />
                      ) : qResult.status === "parcial" ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <AlertCircle className="w-5 h-5 text-amber-500" />
                          <span className="text-xs font-bold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">
                            Parcial
                          </span>
                        </div>
                      ) : qResult.status === "incorrecta" ? (
                        <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
                      )}
                    </div>

                    <p className="text-sm text-sena-blue">{q.enunciado}</p>

                    <div className="text-sm space-y-1">
                      <p>
                        <span className="font-semibold text-sena-gray-dark">
                          Su respuesta:{" "}
                        </span>
                        <span
                          className={
                            qResult.status === "correcta"
                              ? "text-sena-green"
                              : "text-red-600"
                          }
                        >
                          {qResult.userText}
                        </span>
                      </p>
                      {qResult.creditoInfo && (
                        <p className="text-amber-700 font-medium text-xs">
                          ✓ {qResult.creditoInfo}
                        </p>
                      )}
                      {qResult.status !== "correcta" && qResult.correctText && (
                        <p>
                          <span className="font-semibold text-sena-gray-dark">
                            Respuesta correcta:{" "}
                          </span>
                          <span className="text-sena-green">
                            {qResult.correctText}
                          </span>
                        </p>
                      )}
                    </div>

                    {qResult.retroalimentacion && (
                      <div className="bg-white/70 rounded-md p-3 text-xs text-sena-gray-dark/90 border border-sena-gray-dark/10 mt-1">
                        <span className="font-bold text-sena-blue">
                          Retroalimentación:{" "}
                        </span>
                        {qResult.retroalimentacion}
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          )}
        </Card>}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-4 items-center justify-center pt-6">
          <Button
            onClick={handleDescargarPDF}
            disabled={isGeneratingPDF}
            className="w-full sm:w-auto h-12 bg-sena-blue hover:bg-sena-blue-dark text-white font-bold text-base px-8 shadow-md transition-all gap-2"
          >
            {isGeneratingPDF ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <FileDown className="w-5 h-5" />
            )}
            {isGeneratingPDF ? "Generando Informe..." : "Descargar Informe PDF"}
          </Button>

          <Button
            variant="outline"
            onClick={handleVolverInicio}
            className="w-full sm:w-auto h-12 border-sena-gray-dark/30 hover:bg-sena-gray-light hover:text-sena-blue text-base font-bold px-8 transition-all gap-2"
          >
            {testMode ? <LayoutDashboard className="w-5 h-5" /> : <Home className="w-5 h-5" />}
            {testMode ? "Volver al Panel" : "Volver al Inicio"}
          </Button>
        </div>
      </div>
    </div>
  );
}
