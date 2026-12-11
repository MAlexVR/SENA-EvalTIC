"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertDialog as Aviso } from "radix-ui";
import { useRouter } from "next/navigation";
import { useEvaluacionStore } from "@/stores/evaluacion-store";
import { APP_CONFIG } from "@/lib/config";
import {
  MAX_PENDIENTES,
  enmascararDocumento,
  nuevoIdReporte,
  type EventoAntiplagio,
} from "@/lib/integridad";
import { EvaluacionTimer } from "@/components/molecules/EvaluacionTimer";
import { EvaluacionStartModal } from "@/components/molecules/EvaluacionStartModal";
import { QuestionRenderer } from "@/components/templates/QuestionRenderer";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { BookOpen, Target, FlaskConical, Hash, ShieldAlert, CheckCircle2, AlertTriangle } from "lucide-react";

export default function EvaluacionPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  const {
    datosAprendiz,
    estado,
    preguntasSeleccionadas,
    preguntaActualIndex,
    siguientePregunta,
    avanzarAPregunta,
    finalizarEvaluacion,
    respuestas,
    testMode,
    intentoNumero,
    aprendizInfo,
    tiempoRestante,
    tiempoTranscurrido,
    umbralAntiplagio,
    reanudacion,
  } = useEvaluacionStore();

  const umbralMedio = umbralAntiplagio?.medio ?? 2;
  const umbralAlto = umbralAntiplagio?.alto ?? 3;

  const [finalizando, setFinalizando] = useState(false);
  const [showStartModal, setShowStartModal] = useState(true);
  const [tabBlurred, setTabBlurred] = useState(false);
  // A resumed attempt keeps the incidents the server already counted
  const [tabSwitches, setTabSwitches] = useState(reanudacion?.incidencias ?? 0);
  // Guard against multiple events firing simultaneously (blur + visibilitychange + fullscreenchange)
  const isHiddenRef = useRef(false);
  const envioEnCursoRef = useRef(false);
  const envioAutomaticoRef = useRef(false);
  const volverRef = useRef<HTMLButtonElement>(null);
  // Legacy JSON mode has no server-validated incidents.
  const anulaPorIncidencias = APP_CONFIG.useDatabaseBackend || testMode;
  const limiteAlcanzado = anulaPorIncidencias && tabSwitches >= umbralAlto;
  // Reports still in flight, and those the server has not confirmed: the latter
  // travel with the submission
  const enVueloRef = useRef<Promise<unknown>[]>([]);
  const sinConfirmarRef = useRef(new Map<string, { evento: EventoAntiplagio; en: number }>());

  // Fullscreen: request when evaluation starts, detect exit as focus-loss event
  const requestFullscreen = () => {
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const registrarSalida = useCallback((evento: EventoAntiplagio) => {
    if (isHiddenRef.current || envioEnCursoRef.current) return;
    isHiddenRef.current = true;
    setTabBlurred(true);
    setTabSwitches((n) => n + 1);

    // M3 — Reportar incidencia al servidor (sin bloquear la pantalla)
    const { datosAprendiz, evaluacionId, fichaId, reanudacion } = useEvaluacionStore.getState();
    const cedula = datosAprendiz?.numeroDocumento;
    if (!cedula || !evaluacionId || !fichaId) return;
    const id = nuevoIdReporte();
    sinConfirmarRef.current.set(id, { evento, en: performance.now() });
    enVueloRef.current.push(
      fetch("/api/evaluacion/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cedula,
          evaluacionId,
          fichaId,
          evento,
          id,
          intentoIniciadoEn: reanudacion?.intentoIniciadoEn,
          clientTimestamp: Date.now(),
        }),
        keepalive: true,
        signal: AbortSignal.timeout(5000),
      })
        .then((res) => {
          if (res.ok) sinConfirmarRef.current.delete(id);
        })
        .catch(() => { /* queda pendiente y se envía con las respuestas */ }),
    );
  }, []);

  // Anti-plagiarism: block copy/paste/print shortcuts, right-click, clipboard events
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // NOTE: e.preventDefault() on PrintScreen does NOT prevent OS-level screenshots.
      // Triggering blur manually ensures the NEXT attempt captures the overlay instead.
      if (e.key === "PrintScreen") {
        e.preventDefault();
        if (!showStartModal) registrarSalida("printscreen");
        return;
      }
      const tecla = e.key.toLowerCase();
      const blocked =
        ((e.ctrlKey || e.metaKey) && ["c", "v", "x", "a", "p", "u", "s"].includes(tecla)) ||
        (e.ctrlKey && e.shiftKey && ["i", "j", "c"].includes(tecla)) ||
        e.key === "F12";
      if (blocked) e.preventDefault();
    };
    const bloquear = (e: Event) => e.preventDefault();
    const eventos = ["copy", "cut", "paste", "drop", "contextmenu"];
    document.addEventListener("keydown", handleKey);
    eventos.forEach((n) => document.addEventListener(n, bloquear));
    return () => {
      document.removeEventListener("keydown", handleKey);
      eventos.forEach((n) => document.removeEventListener(n, bloquear));
    };
  }, [showStartModal, registrarSalida]);

  // Anti-plagiarism: blur content on focus loss (Alt+Tab, minimizar, cambio de app).
  // NOTA: Win+Shift+S y capturas de móvil ocurren a nivel OS y NO disparan blur/visibilitychange.
  useEffect(() => {
    // Don't register incidents before the student starts (modal still open).
    if (showStartModal) return;

    // Back on the page: the next exit counts again. The notice stays until the
    // learner closes it, so it can be read.
    const volver = () => { isHiddenRef.current = false; };
    const alPerderFoco = () => registrarSalida("blur");
    const handleVisibility = () => {
      if (document.hidden) registrarSalida("visibilitychange");
      else volver();
    };
    // fullscreenchange: only count as incident when losing fullscreen while page is visible
    // (avoid double-counting with visibilitychange when switching tabs)
    const handleFullscreen = () => {
      if (document.fullscreenElement) volver();
      else if (!document.hidden) registrarSalida("fullscreen_exit");
    };
    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreen);
    window.addEventListener("blur", alPerderFoco);
    window.addEventListener("focus", volver);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreen);
      window.removeEventListener("blur", alPerderFoco);
      window.removeEventListener("focus", volver);
    };
  }, [showStartModal, registrarSalida]);

  const enviar = useCallback(async () => {
    if (envioEnCursoRef.current || useEvaluacionStore.getState().estado !== "evaluando") return;
    envioEnCursoRef.current = true;
    setFinalizando(true);
    try {
      await Promise.allSettled(enVueloRef.current);
      const pendientes = [...sinConfirmarRef.current]
        .slice(0, MAX_PENDIENTES)
        .map(([id, r]) => ({ id, evento: r.evento, hace: Math.round(performance.now() - r.en) }));
      await finalizarEvaluacion(tabSwitches, pendientes);
    } finally {
      envioEnCursoRef.current = false;
      setFinalizando(false);
    }
  }, [finalizarEvaluacion, tabSwitches]);

  useEffect(() => {
    // eslint-disable-next-line
    setMounted(true);
    // In test mode datosAprendiz is null but we allow it through
    if (estado === "inicio" || (!datosAprendiz && !testMode)) {
      router.push("/");
    } else if (estado === "resultados") {
      router.push("/resultados");
    }
  }, [estado, datosAprendiz, testMode, router]);

  // The timer and the incident limit share a single automatic submission.
  useEffect(() => {
    if (estado !== "evaluando" || envioAutomaticoRef.current || envioEnCursoRef.current) return;
    if (!limiteAlcanzado && (tiempoRestante !== 0 || tiempoTranscurrido === 0)) return;
    envioAutomaticoRef.current = true;
    void enviar();
  }, [estado, limiteAlcanzado, tiempoRestante, tiempoTranscurrido, enviar]);

  if (!mounted || estado !== "evaluando") {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="h-12 w-12 border-4 border-sena-green border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sena-blue font-medium">Cargando evaluación...</p>
        </div>
      </div>
    );
  }

  const progress =
    ((preguntaActualIndex + 1) / preguntasSeleccionadas.length) * 100;
  const isLastQuestion =
    preguntaActualIndex === preguntasSeleccionadas.length - 1;

  const preguntasRespondidasCount = Object.keys(respuestas).length;
  const faltanPorResponder =
    preguntasSeleccionadas.length - preguntasRespondidasCount;

  const preguntaActual = preguntasSeleccionadas[preguntaActualIndex];
  const qId = preguntaActual ? String(preguntaActual.id) : null;
  const respuestaActual = qId ? respuestas[qId] : null;

  const isCurrentQuestionAnswered = (() => {
    if (!preguntaActual || !respuestaActual) return false;

    switch (preguntaActual.tipo) {
      case "seleccion_unica":
      case "seleccion_multiple":
      case "verdadero_falso":
        return (
          respuestaActual.respuestaIds && respuestaActual.respuestaIds.length > 0
        );
      case "emparejamiento": {
        const numOfPairs = preguntaActual.izquierdas?.length || 0;
        const matchedPairs = Object.keys(
          respuestaActual.emparejamientos || {},
        ).filter((key) => respuestaActual.emparejamientos![key] !== "").length;
        return numOfPairs > 0 && matchedPairs === numOfPairs;
      }
      case "numerica":
        return (
          respuestaActual.valorNumerico !== undefined &&
          respuestaActual.valorNumerico !== null
        );
      case "ordenamiento": {
        const elementos = preguntaActual.elementos || [];
        return (
          Array.isArray(respuestaActual.ordenamiento) &&
          respuestaActual.ordenamiento.length === elementos.length
        );
      }
      case "completar": {
        const espacios = (preguntaActual.segmentos || []).filter(
          (s: any) => s.tipo === "espacio",
        );
        if (espacios.length === 0) return false;
        return espacios.every(
          (s: any) =>
            respuestaActual.espacios?.[s.id] !== undefined &&
            respuestaActual.espacios?.[s.id] !== "",
        );
      }
      case "clasificacion": {
        const elementos = preguntaActual.elementos || [];
        if (elementos.length === 0) return false;
        const asignados = Object.values(
          respuestaActual.clasificacion || {},
        ).flat();
        return asignados.length === elementos.length;
      }
      case "hotspot":
        return (
          respuestaActual.hotspotClick !== null &&
          respuestaActual.hotspotClick !== undefined
        );
      default:
        return false;
    }
  })();

  const incidencias = `${tabSwitches} ${tabSwitches === 1 ? "incidencia" : "incidencias"}`;
  const competencia = aprendizInfo?.competencia ?? APP_CONFIG.competencia.nombre;
  const resultadosAprendizaje =
    aprendizInfo?.curriculo?.aprendizajes?.map((ra) => ra.nombre).join("; ") ??
    aprendizInfo?.resultadoAprendizaje ??
    APP_CONFIG.resultadoAprendizaje.nombre;

  return (
    <div
      className="w-full flex-1 flex flex-col items-center py-4 [@media(max-height:760px)]:py-2 px-4 bg-sena-gray-light/30 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Block printing */}
      <style>{`@media print { body { display: none !important; } } @media (max-height: 760px) { footer { display: none; } }`}</style>

      {/* On-screen watermark: identifies the learner on a screenshot */}
      {datosAprendiz && !testMode && (
        <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden select-none" aria-hidden>
          {Array.from({ length: 10 }).map((_, i) => (
            <span
              key={i}
              className="absolute text-sena-blue/[0.07] font-bold text-base whitespace-nowrap"
              style={{
                top: `${i * 10}%`,
                left: "-30%",
                width: "160%",
                transform: "rotate(-30deg)",
              }}
            >
              {Array.from({ length: 4 })
                .map(() => `${datosAprendiz.nombres} ${datosAprendiz.apellidos} · ${enmascararDocumento(datosAprendiz.tipoDocumento, datosAprendiz.numeroDocumento)}`)
                .join("     ")}
            </span>
          ))}
        </div>
      )}

      {/* Tab-switch / focus-loss notice: modal, so keyboard focus stays on it */}
      <Aviso.Root open={tabBlurred || limiteAlcanzado}>
        <Aviso.Portal>
          <Aviso.Content
            onEscapeKeyDown={(e) => e.preventDefault()}
            // Radix focuses a "cancel" button by default and there is none
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              volverRef.current?.focus();
            }}
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 overflow-y-auto bg-black/95 px-4 text-center"
          >
            <ShieldAlert className="w-14 h-14 text-amber-300" aria-hidden />
            <Aviso.Title className="text-white text-xl font-bold">
              {limiteAlcanzado ? "Límite de salidas alcanzado" : "Saliste de la evaluación"}
            </Aviso.Title>
            <Aviso.Description className="text-white/80 text-sm max-w-md">
              {limiteAlcanzado
                ? finalizando
                  ? "Enviando tus respuestas. El servidor confirmará el resultado."
                  : "Si no se completó el envío, puedes intentarlo de nuevo."
                : anulaPorIncidencias
                  ? `Llevas ${incidencias}. Al llegar a ${umbralAlto}, la evaluación se enviará y quedará anulada con nota 0.`
                  : `Quedó registrado. Llevas ${incidencias}.`}
            </Aviso.Description>
            {!limiteAlcanzado && (
              <p className="text-amber-200 text-sm font-semibold">
                El tiempo sigue corriendo: quedan{" "}
                <span className="font-mono tabular-nums">
                  {Math.floor(tiempoRestante / 60)}:{String(tiempoRestante % 60).padStart(2, "0")}
                </span>
              </p>
            )}
            <Aviso.Action
              ref={volverRef}
              disabled={finalizando}
              className="mt-1 rounded-lg bg-white px-6 py-2.5 text-sm font-bold text-sena-blue focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sena-green disabled:opacity-50"
              onClick={() => {
                if (limiteAlcanzado) {
                  void enviar();
                  return;
                }
                isHiddenRef.current = false;
                setTabBlurred(false);
                requestFullscreen();
              }}
            >
              {limiteAlcanzado ? (finalizando ? "Enviando…" : "Reintentar envío") : "Volver a la evaluación"}
            </Aviso.Action>
          </Aviso.Content>
        </Aviso.Portal>
      </Aviso.Root>

      <div className={cn(
        "max-w-[90rem] mx-auto w-full space-y-4",
        (tabBlurred || limiteAlcanzado) && "blur-xl pointer-events-none"
      )}>
        <EvaluacionStartModal
          open={showStartModal && !limiteAlcanzado}
          curriculo={aprendizInfo?.curriculo}
          umbralAlto={umbralAlto}
          anulaPorIncidencias={anulaPorIncidencias}
          reanudacion={reanudacion}
          onStart={() => { setShowStartModal(false); requestFullscreen(); }}
        />

        {/* Test mode banner */}
        {testMode && (
          <div className="flex items-center gap-3 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3">
            <FlaskConical className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-700">MODO PRUEBA</p>
              <p className="text-xs text-amber-600">Los resultados de esta sesión no se guardan.</p>
            </div>
          </div>
        )}

        {/* Attempt badge + info row */}
        {intentoNumero != null && intentoNumero > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 bg-sena-blue/10 text-sena-blue text-xs font-bold px-3 py-1.5 rounded-full">
              <Hash size={12} />
              Intento {intentoNumero}
            </span>
          </div>
        )}

        {/* Collapsed on narrow screens so the question and its options stay on screen */}
        <details className="bg-white border border-sena-gray-dark/10 rounded-lg px-4 py-2.5 xl:hidden">
          <summary className="cursor-pointer text-sm font-bold text-sena-blue">
            Competencia y resultados de aprendizaje
          </summary>
          <Curriculo competencia={competencia} resultados={resultadosAprendizaje} />
        </details>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Main Interface (Left / Center) */}
          <div className="min-w-0 flex flex-col gap-6">
            <Card className="border-t-4 border-t-sena-blue shadow-lg animate-fade-in-up gap-0 py-4 [@media(max-height:760px)]:py-2">
              <CardHeader className="flex flex-row items-center justify-between pb-3 [@media(max-height:760px)]:pb-1.5 border-b border-sena-gray-dark/10">
                <div className="flex flex-col">
                  <h2 className="text-lg font-bold text-sena-blue">
                    {testMode ? "Evaluación — Modo Prueba" : "Evaluación en curso"}
                  </h2>
                  <p className="text-sm text-sena-gray-dark/80">
                    {testMode
                      ? `${aprendizInfo?.nombres ?? ""} ${aprendizInfo?.apellidos ?? ""}`.trim()
                      : `${datosAprendiz?.nombres ?? ""} ${datosAprendiz?.apellidos ?? ""}`.trim()
                    }
                  </p>
                </div>
                <EvaluacionTimer />
              </CardHeader>
              <CardContent className="pt-4 pb-4 [@media(max-height:760px)]:py-2 min-h-[240px] [@media(max-height:760px)]:min-h-0">
                <div className="max-w-4xl mx-auto">
                  <QuestionRenderer />
                </div>
              </CardContent>
              <CardFooter className="flex flex-col sm:flex-row items-center justify-center gap-4 border-t border-sena-gray-dark/10 pt-6 [@media(max-height:760px)]:pt-2">
                <div className="hidden sm:block text-sm font-medium text-sena-gray-dark">
                  Progreso: {Math.round(progress)}%
                </div>

                {isLastQuestion ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        disabled={finalizando || !isCurrentQuestionAnswered}
                        className={cn(
                          "w-full sm:w-auto font-bold transition-colors text-white",
                          isCurrentQuestionAnswered
                            ? "bg-sena-green-dark hover:bg-sena-green-dark/90"
                            : "bg-sena-gray-dark cursor-not-allowed opacity-50",
                        )}
                      >
                        {finalizando ? "Enviando..." : "Finalizar prueba"}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="bg-sena-white border-sena-blue">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="text-sena-blue">
                          ¿Confirmar envío?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sena-gray-dark">
                          {faltanPorResponder > 0
                            ? `Te faltan ${faltanPorResponder} pregunta(s) por responder; cuentan como incorrectas. ¿Enviar de todas formas?`
                            : "Respondiste todas las preguntas. Al enviar se califica y no puedes cambiar las respuestas."}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel
                          disabled={finalizando}
                          className="border-sena-gray-dark/20"
                        >
                          Seguir en la evaluación
                        </AlertDialogCancel>
                        <AlertDialogAction
                          onClick={enviar}
                          disabled={finalizando}
                          className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white"
                        >
                          {finalizando ? "Enviando..." : "Sí, enviar ahora"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <Button
                    onClick={siguientePregunta}
                    disabled={!isCurrentQuestionAnswered}
                    className={cn(
                      "w-full sm:w-auto text-white transition-colors",
                      isCurrentQuestionAnswered
                        ? "bg-sena-green-dark hover:bg-sena-green-dark/90"
                        : "bg-sena-gray-dark cursor-not-allowed opacity-50",
                    )}
                  >
                    Siguiente pregunta
                  </Button>
                )}
              </CardFooter>
            </Card>
          </div>

          {/* Sidebar Navigation Panel (Right) */}
          <div className="min-w-0 space-y-4">
            <div className="hidden xl:block rounded-lg border border-sena-gray-dark/10 bg-white px-4 py-3">
              <Curriculo competencia={competencia} resultados={resultadosAprendizaje} />
            </div>
            <Card className="lg:sticky lg:top-24 shadow-sm border border-sena-gray-dark/10 bg-sena-white">
              <CardHeader className="py-4 border-b border-sena-gray-dark/10">
                <h3 className="font-bold text-sena-blue text-sm uppercase tracking-wide">
                  Preguntas
                </h3>
                <Progress
                  value={progress}
                  className="h-2 mt-2 bg-sena-gray-light [&>div]:bg-sena-green-dark"
                />
              </CardHeader>
              <CardContent className="p-4 grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-2">
                {preguntasSeleccionadas.map((q, idx) => {
                  const isAnswered = !!respuestas[String(q.id)];
                  const isCurrent = preguntaActualIndex === idx;

                  return (
                    <button
                      key={q.id}
                      onClick={() => !isAnswered && avanzarAPregunta(idx)}
                      disabled={
                        (isAnswered && !isCurrent) ||
                        (!isAnswered && !isCurrentQuestionAnswered)
                      }
                      className={cn(
                        "h-10 w-full rounded-md text-xs font-bold transition-all flex items-center justify-center border",
                        isCurrent
                          ? "ring-2 ring-sena-green ring-offset-1 border-sena-green bg-sena-green/10 text-sena-green-dark"
                          : isAnswered
                            ? "bg-sena-green-dark text-white border-sena-green cursor-default opacity-80"
                            : "bg-sena-white text-sena-gray-dark border-sena-gray-dark/30 hover:bg-sena-gray-light hover:text-sena-blue",
                      )}
                      aria-label={`Pregunta ${idx + 1}${isAnswered ? " (respondida)" : ""}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </CardContent>
              <CardFooter className="bg-sena-gray-light/50 p-4 border-t border-sena-gray-dark/10 flex flex-col gap-1 text-xs">
                <div className="flex justify-between w-full">
                  <span className="text-sena-gray-dark">Respondidas:</span>
                  <span className="font-bold text-sena-green-dark">
                    {preguntasRespondidasCount}
                  </span>
                </div>
                <div className="flex justify-between w-full">
                  <span className="text-sena-gray-dark">Sin responder:</span>
                  <span className="font-bold text-red-500">
                    {faltanPorResponder}
                  </span>
                </div>

                {/* Integrity monitor — visible in both real and test mode */}
                <div className="w-full border-t border-sena-gray-dark/10 mt-1 pt-2 space-y-1">
                  <div className="flex items-center justify-between w-full">
                    <span className="text-sena-gray-dark">Salidas de la evaluación:</span>
                    <span className={cn(
                      "inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full",
                      tabSwitches === 0
                        ? "bg-green-100 text-green-800"
                        : tabSwitches < umbralMedio
                        ? "bg-amber-100 text-amber-800"
                        : "bg-red-100 text-red-800"
                    )}>
                      {tabSwitches === 0 ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                      {tabSwitches === 0 ? "Ninguna" : tabSwitches}
                    </span>
                  </div>
                </div>
              </CardFooter>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function Curriculo({ competencia, resultados }: { competencia: string; resultados: string }) {
  return (
    <div className="space-y-3 pt-2 text-sm xl:pt-0">
      <div className="flex gap-3 items-start">
        <Target className="w-5 h-5 text-sena-green-dark shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-sena-blue">Competencia</span>
          <p className="text-sena-gray-dark/80 mt-0.5">{competencia}</p>
        </div>
      </div>
      <div className="flex gap-3 items-start">
        <BookOpen className="w-5 h-5 text-sena-green-dark shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-sena-blue">Resultado de aprendizaje</span>
          <p className="text-sena-gray-dark/80 mt-0.5">{resultados}</p>
        </div>
      </div>
    </div>
  );
}
