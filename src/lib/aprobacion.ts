/** Approval rate: approved learners over learners who presented, test results excluded. */
export function resumenAprobacion(
  resultados: {
    cedula: string;
    aprobado: boolean;
    evaluacionId?: string;
    fichaId?: string;
    esPrueba?: boolean;
  }[],
) {
  const presentaron = new Set<string>();
  const aprobados = new Set<string>();
  for (const r of resultados) {
    if (r.esPrueba) continue;
    // A learner counts once per evaluation and ficha, whatever the number of attempts
    const clave = JSON.stringify([r.evaluacionId, r.fichaId, r.cedula]);
    presentaron.add(clave);
    if (r.aprobado) aprobados.add(clave);
  }
  return {
    presentaron: presentaron.size,
    aprobados: aprobados.size,
    tasa: presentaron.size > 0 ? Math.round((aprobados.size / presentaron.size) * 100) : 0,
  };
}
