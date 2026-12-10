"use client";

import { useState } from "react";
import { QuestionRenderer } from "@/components/templates/QuestionRenderer";
import { prepararPreguntasPresentadas } from "@/lib/question-preparation";
import type { PreguntaBanco } from "@/lib/banco-preguntas";
import type { RespuestaAprendiz } from "@/stores/evaluacion-store";

/** The question exactly as it reaches the learner: no answers, no feedback. */
export function PreguntaPreview({ pregunta }: { pregunta: PreguntaBanco }) {
  const [respuesta, setRespuesta] = useState<RespuestaAprendiz>();
  const [cliente] = useState(
    () =>
      prepararPreguntasPresentadas(
        [{ ...pregunta, id: "vista" }],
        [{ id: "vista", codigoRA: pregunta.codigoRA ?? null }],
        false,
      )?.[0],
  );

  let completa = false;
  if (cliente) {
    completa = cliente.tipo !== "hotspot" || !!cliente.imagen;
  }
  if (!completa) {
    return (
      <p className="text-sm text-sena-gray-dark/70">
        Completa la pregunta para ver cómo se mostrará.
      </p>
    );
  }

  return <QuestionRenderer vista={{ pregunta: cliente, respuesta, onResponder: setRespuesta }} />;
}
