/** Dashboard indicators, always computed for one ficha and one evaluation. */
import { resumenAprobacion } from "@/lib/aprobacion";

interface FichaResumen {
  numero: string;
  programa: string;
  _count: { aprendices: number };
}

interface EvaluacionDashboard {
  id: string;
  nombre: string;
  activa: boolean;
  asignaciones: { fichaId: string; ficha: FichaResumen }[];
  resultados: {
    fichaId: string;
    cedula: string;
    puntaje: number;
    aprobado: boolean;
    ficha: FichaResumen;
  }[];
}

export function indicadoresPorFicha(evaluaciones: EvaluacionDashboard[]) {
  const fichas = new Map<
    string,
    {
      id: string;
      numero: string;
      programa: string;
      evaluaciones: {
        id: string;
        nombre: string;
        activa: boolean;
        inscritos: number;
        presentaron: number;
        aprobados: number;
        tasa: number;
        promedio: number;
      }[];
    }
  >();

  for (const ev of evaluaciones) {
    // Results stay visible even after the assignment is removed
    const involucradas = new Map(
      [...ev.resultados, ...ev.asignaciones].map((x) => [x.fichaId, x.ficha]),
    );
    for (const [fichaId, ficha] of involucradas) {
      const resultados = ev.resultados.filter((r) => r.fichaId === fichaId);
      const { presentaron, aprobados, tasa } = resumenAprobacion(resultados);
      const suma = resultados.reduce((s, r) => s + r.puntaje, 0);
      const grupo = fichas.get(fichaId) ?? {
        id: fichaId,
        numero: ficha.numero,
        programa: ficha.programa,
        evaluaciones: [],
      };
      grupo.evaluaciones.push({
        id: ev.id,
        nombre: ev.nombre,
        activa: ev.activa,
        inscritos: ficha._count.aprendices,
        presentaron,
        aprobados,
        tasa,
        promedio: resultados.length > 0 ? Math.round(suma / resultados.length) : 0,
      });
      fichas.set(fichaId, grupo);
    }
  }

  return [...fichas.values()].sort((a, b) => a.numero.localeCompare(b.numero));
}
