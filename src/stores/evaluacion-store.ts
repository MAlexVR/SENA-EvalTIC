import { create } from "zustand";
import { EvaluacionResultado } from "@/lib/score";
import { ESPERA_ENVIO_MS, INTENTOS_ENVIO, type ReportePendiente } from "@/lib/integridad";

export interface DatosAprendiz {
  nombres: string;
  apellidos: string;
  tipoDocumento: string;
  numeroDocumento: string;
  correo: string;
  ficha: string;
  programaFormacion: string;
}

export interface AprendizInfo {
  nombres: string;
  apellidos: string;
  tipoDocumento: string;
  email: string | null;
  programa: string;
  competencia: string;
  resultadoAprendizaje: string;
  curriculo?: Pick<EvaluacionResultado, "competencia" | "aprendizajes">;
}

export interface RespuestaAprendiz {
  preguntaId: string;
  respuestaIds?: string[];
  emparejamientos?: Record<string, string>;
  espacios?: Record<string, string>;
  ordenamiento?: string[];
  clasificacion?: Record<string, string[]>;
  valorNumerico?: number;
  hotspotClick?: { x: number; y: number };
}

export interface Reanudacion {
  incidencias: number;
  reanudado: boolean;
  intentoIniciadoEn?: string;
}

export interface EvaluacionState {
  datosAprendiz: DatosAprendiz | null;
  preguntasDisponibles: any[];
  preguntasSeleccionadas: any[];
  respuestas: Record<string, RespuestaAprendiz>;
  preguntaActualIndex: number;
  tiempoRestante: number;
  tiempoTranscurrido: number;
  resultado: EvaluacionResultado | null;
  estado: "inicio" | "evaluando" | "resultados";

  // IDs de DB
  fichaId: string | null;
  evaluacionId: string | null;

  // Nuevos campos
  intentoNumero: number | null;
  testMode: boolean;
  aprendizInfo: AprendizInfo | null;
  incidenciasAntiplagio: number | null;
  umbralAntiplagio: { medio: number; alto: number } | null;
  paraRevision: boolean;
  // Set by the server when it hands back an attempt that was already running
  reanudacion: Reanudacion | null;
  // Deadline in epoch ms: background tabs delay intervals, the clock must not
  finEn: number;

  // Acciones
  setDatosAprendiz: (datos: DatosAprendiz) => void;
  iniciarEvaluacion: (
    preguntasSeleccionadas: any[],
    tiempoRestante: number,
    fichaId?: string | null,
    evaluacionId?: string | null,
    intentoNumero?: number | null,
    aprendizInfo?: AprendizInfo | null,
    testMode?: boolean,
    umbralAntiplagio?: { medio: number; alto: number } | null,
    reanudacion?: Reanudacion | null,
  ) => void;
  responderPregunta: (respuesta: RespuestaAprendiz) => void;
  siguientePregunta: () => void;
  preguntaAnterior: () => void;
  avanzarAPregunta: (index: number) => void;
  tickTiempo: () => void;
  finalizarEvaluacion: (
    incidenciasAntiplagio?: number,
    incidenciasPendientes?: ReportePendiente[],
  ) => Promise<void>;
  reiniciarEstado: () => void;
}

export const useEvaluacionStore = create<EvaluacionState>((set, get) => ({
  datosAprendiz: null,
  preguntasDisponibles: [],
  preguntasSeleccionadas: [],
  respuestas: {},
  preguntaActualIndex: 0,
  tiempoRestante: 0,
  tiempoTranscurrido: 0,
  resultado: null,
  estado: "inicio",
  fichaId: null,
  evaluacionId: null,
  intentoNumero: null,
  testMode: false,
  aprendizInfo: null,
  incidenciasAntiplagio: null,
  umbralAntiplagio: null,
  paraRevision: false,
  reanudacion: null,
  finEn: 0,

  setDatosAprendiz: (datos) => set({ datosAprendiz: datos }),

  iniciarEvaluacion: (
    preguntas,
    tiempo,
    fichaId = null,
    evaluacionId = null,
    intentoNumero = null,
    aprendizInfo = null,
    testMode = false,
    umbralAntiplagio = null,
    reanudacion = null,
  ) => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("evaluacion-storage");
    }
    set({
      estado: "evaluando",
      preguntasSeleccionadas: preguntas,
      tiempoRestante: tiempo,
      tiempoTranscurrido: 0,
      preguntaActualIndex: 0,
      respuestas: {},
      fichaId,
      evaluacionId,
      intentoNumero,
      aprendizInfo,
      testMode,
      umbralAntiplagio,
      incidenciasAntiplagio: null,
      paraRevision: false,
      reanudacion,
      finEn: Date.now() + tiempo * 1000,
    });
  },

  responderPregunta: (respuesta) =>
    set((state) => ({
      respuestas: { ...state.respuestas, [respuesta.preguntaId]: respuesta },
    })),

  siguientePregunta: () =>
    set((state) => {
      if (state.preguntaActualIndex < state.preguntasSeleccionadas.length - 1) {
        return { preguntaActualIndex: state.preguntaActualIndex + 1 };
      }
      return state;
    }),

  preguntaAnterior: () =>
    set((state) => {
      if (state.preguntaActualIndex > 0) {
        return { preguntaActualIndex: state.preguntaActualIndex - 1 };
      }
      return state;
    }),

  avanzarAPregunta: (index: number) =>
    set((state) => {
      if (index >= 0 && index < state.preguntasSeleccionadas.length) {
        return { preguntaActualIndex: index };
      }
      return state;
    }),

  tickTiempo: () =>
    set((state) => {
      if (state.estado !== "evaluando") return state;
      const restante = Math.max(0, Math.round((state.finEn - Date.now()) / 1000));
      return {
        tiempoRestante: restante,
        tiempoTranscurrido:
          state.tiempoTranscurrido + Math.max(0, state.tiempoRestante - restante),
      };
    }),

  finalizarEvaluacion: async (incidenciasAntiplagio, incidenciasPendientes) => {
    const state = get();
    if (state.estado !== "evaluando") return;
    // In test mode datosAprendiz may be null; allow it through
    if (!state.testMode && !state.datosAprendiz) return;

    const ai = state.aprendizInfo;
    const cuerpo = JSON.stringify({
      cedula: state.datosAprendiz?.numeroDocumento ?? "PRUEBA",
      tipoDocumento: state.datosAprendiz?.tipoDocumento ?? ai?.tipoDocumento ?? "CC",
      nombres: state.datosAprendiz?.nombres ?? ai?.nombres ?? "",
      apellidos: state.datosAprendiz?.apellidos ?? ai?.apellidos ?? "",
      email: state.datosAprendiz?.correo ?? ai?.email ?? "",
      programaFormacion: state.datosAprendiz?.programaFormacion ?? ai?.programa ?? "",
      respuestasUsuario: state.respuestas,
      fichaId: state.fichaId ?? undefined,
      evaluacionId: state.evaluacionId ?? undefined,
      tiempoUsado: state.tiempoTranscurrido,
      intentoNumero: state.intentoNumero ?? undefined,
      esPrueba: state.testMode,
      incidenciasAntiplagio: incidenciasAntiplagio ?? 0,
      intentoIniciadoEn: state.reanudacion?.intentoIniciadoEn,
      incidenciasPendientes,
    });

    // A try without an answer is repeated by itself: the server consumes the
    // attempt once, so sending twice can never store two results
    const enviar = async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), ESPERA_ENVIO_MS);
      try {
        const resp = await fetch("/api/evaluacion/finalizar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: cuerpo,
        });
        return { resp, data: await resp.json() };
      } finally {
        clearTimeout(timeoutId);
      }
    };

    for (let intento = 1; ; intento++) {
      try {
        const { resp, data } = await enviar();

        if (!resp.ok) {
          console.error("Error al finalizar evaluación:", data.error);
          alert(data.error || "Ocurrió un error al enviar la evaluación.");
          return;
        }

        set({
          estado: "resultados",
          preguntasSeleccionadas:
            data.preguntasCompletas || state.preguntasSeleccionadas,
          // The server count is the one that gets stored
          incidenciasAntiplagio: data.incidenciasAntiplagio ?? incidenciasAntiplagio ?? 0,
          paraRevision: data.paraRevision ?? false,
          resultado: data.resultado ?? null,
        });
        return;
      } catch (error) {
        if (intento < INTENTOS_ENVIO) continue;
        console.error(error);
        if (error instanceof Error && error.name === "AbortError") {
          alert("La solicitud tardó demasiado. Verifica tu conexión e intenta de nuevo.");
        } else {
          alert("Error de red al enviar la evaluación. Verifica tu conexión e intenta de nuevo.");
        }
        return;
      }
    }
  },

  reiniciarEstado: () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("evaluacion-storage");
    }
    set({
      datosAprendiz: null,
      preguntasSeleccionadas: [],
      respuestas: {},
      preguntaActualIndex: 0,
      tiempoRestante: 0,
      tiempoTranscurrido: 0,
      estado: "inicio",
      fichaId: null,
      evaluacionId: null,
      intentoNumero: null,
      testMode: false,
      aprendizInfo: null,
      incidenciasAntiplagio: null,
      umbralAntiplagio: null,
      paraRevision: false,
      reanudacion: null,
    });
  },
}));
