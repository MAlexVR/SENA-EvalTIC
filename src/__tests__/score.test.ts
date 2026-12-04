import { describe, it, expect } from "vitest";
import { calcularCreditoPregunta, calcularPuntaje } from "@/lib/score";

describe("calcularCreditoPregunta — numerica", () => {
  const preguntaBase = {
    id: "num1",
    tipo: "numerica",
    enunciado: "¿Cuál es la velocidad de la luz en el vacío?",
    respuestaCorrecta: 299792458,
    tolerancia: 0,
    unidad: "m/s",
  };

  it("retorna 1 cuando la respuesta es exacta y tolerancia es 0", () => {
    const respuesta = { preguntaId: "num1", valorNumerico: 299792458 };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(1);
  });

  it("retorna 1 cuando la respuesta está dentro de la tolerancia", () => {
    const pregunta = { ...preguntaBase, respuestaCorrecta: 100, tolerancia: 5 };
    const respuesta = { preguntaId: "num1", valorNumerico: 104 };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(1);
  });

  it("retorna 0 cuando la respuesta está fuera de la tolerancia", () => {
    const pregunta = { ...preguntaBase, respuestaCorrecta: 100, tolerancia: 5 };
    const respuesta = { preguntaId: "num1", valorNumerico: 106 };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(0);
  });

  it("retorna 0 cuando valorNumerico es undefined (sin respuesta)", () => {
    const respuesta = { preguntaId: "num1" };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });

  it("retorna 0 cuando tolerancia es 0 y el valor está cerca pero no es exacto", () => {
    const respuesta = { preguntaId: "num1", valorNumerico: 299792457 };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });
});

describe("calcularCreditoPregunta — ordenamiento", () => {
  const preguntaBase = {
    id: "ord1",
    tipo: "ordenamiento",
    instruccion: "Ordena los pasos del método científico.",
    elementos: [
      { id: "e1", texto: "Observación" },
      { id: "e2", texto: "Hipótesis" },
      { id: "e3", texto: "Experimentación" },
      { id: "e4", texto: "Conclusión" },
    ],
    respuestaCorrecta: ["e1", "e2", "e3", "e4"],
  };

  it("retorna 1 cuando todas las posiciones son correctas", () => {
    const respuesta = { preguntaId: "ord1", ordenamiento: ["e1", "e2", "e3", "e4"] };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(1);
  });

  it("retorna 0.5 cuando la mitad de posiciones son correctas", () => {
    // Positions 0 and 3 match (e1 and e4); positions 1 and 2 swapped
    const respuesta = { preguntaId: "ord1", ordenamiento: ["e1", "e3", "e2", "e4"] };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0.5);
  });

  it("retorna 0 cuando ninguna posición es correcta", () => {
    const respuesta = { preguntaId: "ord1", ordenamiento: ["e4", "e3", "e2", "e1"] };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });

  it("retorna 0 cuando el ordenamiento está vacío (sin respuesta)", () => {
    const respuesta = { preguntaId: "ord1", ordenamiento: [] };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });

  it("retorna 0 cuando respuestaApp no tiene campo ordenamiento", () => {
    const respuesta = { preguntaId: "ord1" };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });
});

describe("calcularCreditoPregunta — completar", () => {
  const preguntaBase = {
    id: "comp1",
    tipo: "completar",
    instruccion: "Completa los espacios con los valores correctos.",
    segmentos: [
      { tipo: "texto", contenido: "El agua se congela a " },
      { tipo: "espacio", id: "temp", respuestaCorrecta: "0", opciones: ["0", "100", "-273"] },
      { tipo: "texto", contenido: " grados y hierve a " },
      { tipo: "espacio", id: "ebull", respuestaCorrecta: "100" },
      { tipo: "texto", contenido: " grados." },
    ],
  };

  it("retorna 1 cuando todos los espacios son correctos", () => {
    const respuesta = { preguntaId: "comp1", espacios: { temp: "0", ebull: "100" } };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(1);
  });

  it("retorna 0.5 cuando uno de dos espacios es correcto", () => {
    const respuesta = { preguntaId: "comp1", espacios: { temp: "0", ebull: "50" } };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0.5);
  });

  it("retorna 0 cuando todos los espacios son incorrectos", () => {
    const respuesta = { preguntaId: "comp1", espacios: { temp: "50", ebull: "200" } };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });

  it("retorna 1 con comparación case-insensitive (Bogotá === bogotá)", () => {
    const pregunta = {
      id: "comp2",
      tipo: "completar",
      segmentos: [
        { tipo: "espacio", id: "ciudad", respuestaCorrecta: "Bogotá" },
      ],
    };
    const respuesta = { preguntaId: "comp2", espacios: { ciudad: "bogotá" } };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(1);
  });

  it("retorna 0 cuando espacios está vacío (sin respuesta)", () => {
    const respuesta = { preguntaId: "comp1", espacios: {} };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });
});

describe("calcularCreditoPregunta — clasificacion", () => {
  const preguntaBase = {
    id: "clas1",
    tipo: "clasificacion",
    instruccion: "Clasifica cada organismo en el reino al que pertenece.",
    categorias: [
      { id: "c1", etiqueta: "Reino Animal" },
      { id: "c2", etiqueta: "Reino Vegetal" },
      { id: "c3", etiqueta: "Reino Fungi" },
    ],
    elementos: [
      { id: "e1", texto: "León" },
      { id: "e2", texto: "Roble" },
      { id: "e3", texto: "Champiñón" },
      { id: "e4", texto: "Mariposa" },
      { id: "e5", texto: "Helecho" },
    ],
    respuestaCorrecta: {
      c1: ["e1", "e4"],
      c2: ["e2", "e5"],
      c3: ["e3"],
    },
  };

  it("retorna 1 cuando todos los elementos están clasificados correctamente", () => {
    const respuesta = {
      preguntaId: "clas1",
      clasificacion: { c1: ["e1", "e4"], c2: ["e2", "e5"], c3: ["e3"] },
    };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(1);
  });

  it("retorna 0.6 cuando 3 de 5 elementos están en la categoría correcta", () => {
    // e1→c1✓, e4→c1✓, e2→c2✓, e5→c3✗(correct=c2), e3→c2✗(correct=c3)
    const respuesta = {
      preguntaId: "clas1",
      clasificacion: { c1: ["e1", "e4"], c2: ["e2", "e3"], c3: ["e5"] },
    };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0.6);
  });

  it("retorna 0 cuando todos los elementos están en categorías incorrectas", () => {
    // Correct: c1=[e1,e4], c2=[e2,e5], c3=[e3]
    // Student: c1=[e2,e3], c2=[e4,e3] — wait, we need none to match
    // c1 should have e1,e4 → put e2,e3 there (wrong)
    // c2 should have e2,e5 → put e1,e4 there (wrong)
    // c3 should have e3 → put e5 there (wrong)
    const respuesta = {
      preguntaId: "clas1",
      clasificacion: { c1: ["e2", "e3"], c2: ["e1", "e4"], c3: ["e5"] },
    };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });

  it("retorna 0 cuando clasificacion está vacío (sin respuesta)", () => {
    const respuesta = { preguntaId: "clas1", clasificacion: {} };
    expect(calcularCreditoPregunta(preguntaBase, respuesta)).toBe(0);
  });
});

describe("calcularCreditoPregunta — hotspot", () => {
  // Modelo actual: punto único + radio de tolerancia (distancia euclidiana, coordenadas 0-100)
  const pregunta = {
    id: "hs1",
    tipo: "hotspot",
    instruccion: "Haz clic sobre el router en el diagrama OSI.",
    imagen: "https://example.com/red.jpg",
    imagenAlt: "Diagrama de red en estrella",
    zonaCorrecta: { cx: 50, cy: 20, radio: 10 },
  };

  it("retorna 1 cuando el clic está exactamente en el centro", () => {
    const respuesta = { preguntaId: "hs1", hotspotClick: { x: 50, y: 20 } };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(1);
  });

  it("retorna 1 cuando el clic está dentro del radio de tolerancia", () => {
    // sqrt((52-50)² + (22-20)²) = sqrt(8) ≈ 2.83 < 10
    const respuesta = { preguntaId: "hs1", hotspotClick: { x: 52, y: 22 } };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(1);
  });

  it("retorna 1 cuando el clic está exactamente en el borde del radio", () => {
    // sqrt((60-50)² + (20-20)²) = 10 = radio → debe aprobar
    const respuesta = { preguntaId: "hs1", hotspotClick: { x: 60, y: 20 } };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(1);
  });

  it("retorna 0 cuando el clic está fuera del radio de tolerancia", () => {
    // sqrt((70-50)² + (40-20)²) = sqrt(800) ≈ 28.3 > 10
    const respuesta = { preguntaId: "hs1", hotspotClick: { x: 70, y: 40 } };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(0);
  });

  it("retorna 0 cuando no hay hotspotClick en la respuesta", () => {
    const respuesta = { preguntaId: "hs1" };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(0);
  });

  it("retorna 0 cuando respuestaApp es undefined", () => {
    expect(calcularCreditoPregunta(pregunta, undefined)).toBe(0);
  });

  it("retorna 0 cuando zonaCorrecta no existe en la pregunta", () => {
    const preguntaSinZona = { ...pregunta, zonaCorrecta: undefined };
    const respuesta = { preguntaId: "hs1", hotspotClick: { x: 50, y: 20 } };
    expect(calcularCreditoPregunta(preguntaSinZona, respuesta)).toBe(0);
  });
});

describe("calcularCreditoPregunta — verdadero_falso", () => {
  const pregunta = {
    id: "vf1",
    tipo: "verdadero_falso",
    enunciado: "El agua hierve a 100°C a nivel del mar.",
    respuestaCorrecta: ["verdadero"],
    retroalimentacion: "Correcto bajo presión estándar.",
  };

  it("retorna 1 cuando la respuesta es correcta", () => {
    const respuesta = { preguntaId: "vf1", respuestaIds: ["verdadero"] };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(1);
  });

  it("retorna 0 cuando la respuesta es incorrecta", () => {
    const respuesta = { preguntaId: "vf1", respuestaIds: ["falso"] };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(0);
  });

  it("retorna 0 cuando no hay respuesta (respuestaIds undefined)", () => {
    const respuesta = { preguntaId: "vf1" };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(0);
  });

  it("retorna 0 cuando respuestaApp es undefined", () => {
    expect(calcularCreditoPregunta(pregunta, undefined)).toBe(0);
  });

  it("retorna 1 cuando la respuesta correcta es falso y el aprendiz responde falso", () => {
    const preguntaFalso = { ...pregunta, respuestaCorrecta: ["falso"] };
    const respuesta = { preguntaId: "vf1", respuestaIds: ["falso"] };
    expect(calcularCreditoPregunta(preguntaFalso, respuesta)).toBe(1);
  });

  it("retorna 0 cuando respuestaIds es un arreglo vacío", () => {
    const respuesta = { preguntaId: "vf1", respuestaIds: [] };
    expect(calcularCreditoPregunta(pregunta, respuesta)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// calcularPuntaje — función de agregación central
// ---------------------------------------------------------------------------

const preguntaUnica = (id: string) => ({
  id,
  tipo: "seleccion_unica",
  enunciado: `Pregunta ${id}`,
  opciones: [{ id: "a", texto: "A" }, { id: "b", texto: "B" }],
  respuestaCorrecta: ["a"],
});

describe("calcularPuntaje — denominador con totalEsperado", () => {
  it("usa preguntas.length como denominador cuando totalEsperado no se pasa (compatibilidad hacia atrás)", () => {
    const preguntas = [preguntaUnica("1"), preguntaUnica("2")];
    const respuestas = {
      "1": { preguntaId: "1", respuestaIds: ["a"] },
      "2": { preguntaId: "2", respuestaIds: ["a"] },
    };
    const res = calcularPuntaje(preguntas, respuestas, 70);
    expect(res.puntajeTotal).toBe(100);
    expect(res.totalPreguntas).toBe(2);
    expect(res.aprobado).toBe(true);
  });

  it("usa totalEsperado como denominador cuando se pasa — preguntas no respondidas penalizan", () => {
    // Aprendiz responde 6/10 correctamente — bug original daba puntaje 100
    const preguntas = Array.from({ length: 6 }, (_, i) => preguntaUnica(String(i + 1)));
    const respuestas = Object.fromEntries(
      preguntas.map((p) => [p.id, { preguntaId: p.id, respuestaIds: ["a"] }]),
    );
    const res = calcularPuntaje(preguntas, respuestas, 70, 10);
    expect(res.puntajeTotal).toBe(60);
    expect(res.totalPreguntas).toBe(10);
    expect(res.aprobado).toBe(false);
  });

  it("totalEsperado igual a preguntas.length no altera el resultado (caso neutro)", () => {
    const preguntas = Array.from({ length: 10 }, (_, i) => preguntaUnica(String(i + 1)));
    const respuestas = Object.fromEntries(
      preguntas.slice(0, 7).map((p) => [p.id, { preguntaId: p.id, respuestaIds: ["a"] }]),
    );
    const res = calcularPuntaje(preguntas, respuestas, 70, 10);
    expect(res.puntajeTotal).toBe(70);
    expect(res.aprobado).toBe(true);
    expect(res.totalPreguntas).toBe(10);
  });

  it("preguntasIncorrectas incluye las preguntas no respondidas cuando totalEsperado > preguntas respondidas", () => {
    // 4 respondidas correctamente, 6 sin responder → 6 incorrectas
    const preguntas = Array.from({ length: 4 }, (_, i) => preguntaUnica(String(i + 1)));
    const respuestas = Object.fromEntries(
      preguntas.map((p) => [p.id, { preguntaId: p.id, respuestaIds: ["a"] }]),
    );
    const res = calcularPuntaje(preguntas, respuestas, 70, 10);
    expect(res.preguntasCorrectas).toBe(4);
    expect(res.preguntasIncorrectas).toBe(6);
    expect(res.totalPreguntas).toBe(10);
  });

  it("sin totalEsperado el denominador es preguntas.length — compatibilidad hacia atrás del parámetro opcional", () => {
    const preguntas = Array.from({ length: 6 }, (_, i) => preguntaUnica(String(i + 1)));
    const respuestas = Object.fromEntries(
      preguntas.map((p) => [p.id, { preguntaId: p.id, respuestaIds: ["a"] }]),
    );
    // Sin totalEsperado el denominador es 6 → 6/6 = 100 (el bug original)
    const res = calcularPuntaje(preguntas, respuestas, 70);
    expect(res.puntajeTotal).toBe(100);
    expect(res.totalPreguntas).toBe(6);
  });
});

describe("repeated ids never add credit", () => {
  it("seleccion_multiple", () => {
    const p = { id: "m", tipo: "seleccion_multiple", respuestaCorrecta: ["a", "b"] };
    expect(calcularCreditoPregunta(p, { preguntaId: "m", respuestaIds: ["a", "a", "a"] })).toBe(0.5);
  });

  it("clasificacion", () => {
    const p = { id: "c", tipo: "clasificacion", respuestaCorrecta: { x: ["1", "2"] } };
    expect(calcularCreditoPregunta(p, { preguntaId: "c", clasificacion: { x: ["1", "1", "1"] } })).toBe(0.5);
  });
});
