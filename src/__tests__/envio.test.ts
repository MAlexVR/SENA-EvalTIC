import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useEvaluacionStore } from "@/stores/evaluacion-store";
import { ESPERA_ENVIO_MS, INTENTOS_ENVIO, MARGEN_SEGUNDOS } from "@/lib/integridad";

const ok = () => new Response(JSON.stringify({ resultado: { puntajeTotal: 1 } }));
const pedir = vi.fn();
const avisar = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal("fetch", pedir);
  vi.stubGlobal("alert", avisar);
  vi.spyOn(console, "error").mockImplementation(() => {});
  useEvaluacionStore.setState({
    estado: "evaluando",
    testMode: false,
    datosAprendiz: { nombres: "A", apellidos: "P", tipoDocumento: "CC", numeroDocumento: "1234", correo: "", ficha: "1", programaFormacion: "P" },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A request that never answers, until the client gives up on it */
const colgada = (_: string, { signal }: { signal: AbortSignal }) =>
  new Promise((_, reject) =>
    signal.addEventListener("abort", () => reject(Object.assign(new Error("x"), { name: "AbortError" }))),
  );

describe("submitting the answers", () => {
  it("leaves room to try again inside the server's margin", () => {
    // 5 s is the longest wait for incident reports still in flight
    expect(INTENTOS_ENVIO).toBeGreaterThan(1);
    expect(5_000 + INTENTOS_ENVIO * ESPERA_ENVIO_MS).toBeLessThan(MARGEN_SEGUNDOS * 1000);
  });

  it("sends again by itself when the first try gets no answer", async () => {
    pedir.mockImplementationOnce(colgada).mockResolvedValueOnce(ok());
    const envio = useEvaluacionStore.getState().finalizarEvaluacion();
    await vi.advanceTimersByTimeAsync(ESPERA_ENVIO_MS + 1);
    await envio;
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(useEvaluacionStore.getState().estado).toBe("resultados");
    expect(avisar).not.toHaveBeenCalled();
  });

  it("tells the learner when every try fails", async () => {
    pedir.mockRejectedValue(new TypeError("sin red"));
    await useEvaluacionStore.getState().finalizarEvaluacion();
    expect(pedir).toHaveBeenCalledTimes(INTENTOS_ENVIO);
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(useEvaluacionStore.getState().estado).toBe("evaluando");
  });

  it("does not repeat an answer from the server", async () => {
    pedir.mockResolvedValue(new Response(JSON.stringify({ error: "no" }), { status: 409 }));
    await useEvaluacionStore.getState().finalizarEvaluacion();
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(avisar).toHaveBeenCalledWith("no");
  });
});
