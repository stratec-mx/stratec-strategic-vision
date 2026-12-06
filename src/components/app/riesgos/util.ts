// Cálculos de la pantalla Análisis de riesgos (sin base de datos).
import {
  EFICACIAS_QUE_RESPALDAN, rangoNivel,
  type EvaluacionRiesgo, type FilaMatriz, type NivelRiesgo, type RevisionEficacia,
} from "@/lib/mdesr";

/** Revisión de eficacia más reciente de un control (null si no tiene). */
export function ultimaEficacia(eficacias: RevisionEficacia[], controlId: string): RevisionEficacia | null {
  return eficacias
    .filter((e) => e.control_id === controlId)
    .sort((a, b) => b.evaluated_at.localeCompare(a.evaluated_at))[0] ?? null;
}

/** ¿La revisión respalda una reducción del riesgo (parcial, adecuada o efectiva)? */
export const respalda = (r: Pick<RevisionEficacia, "rating"> | null | undefined) => !!r && EFICACIAS_QUE_RESPALDAN.includes(r.rating);

/**
 * La residual queda por debajo de la inherente y ningún control considerado
 * tiene una revisión de eficacia que la respalde: el envío a revisión lo rechazará.
 */
export function residualSinRespaldo(
  inherente: Pick<EvaluacionRiesgo, "score"> | null, puntajeResidual: number,
  controles: { effectiveness_review_id?: string | null }[], eficacias: RevisionEficacia[],
): boolean {
  if (!inherente || puntajeResidual >= inherente.score) return false;
  return !controles.some((c) => respalda(eficacias.find((e) => e.id === c.effectiveness_review_id)));
}

/** Mueve un elemento una posición arriba (-1) o abajo (+1). */
export function mover<T>(lista: T[], indice: number, dir: -1 | 1): T[] {
  const destino = indice + dir;
  if (destino < 0 || destino >= lista.length) return lista;
  const copia = [...lista];
  [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
  return copia;
}

export type FiltrosGlobal = { nivel: NivelRiesgo | "todos" | "sin_evaluar"; proyecto: string | "todos" };

/** Lista global: filtra por nivel vigente y proyecto; ordena por nivel (mayor primero). */
export function filtrarGlobal(filas: FilaMatriz[], f: FiltrosGlobal): FilaMatriz[] {
  return filas
    .filter((x) => f.nivel === "todos" || (f.nivel === "sin_evaluar" ? !x.nivel : x.nivel === f.nivel))
    .filter((x) => f.proyecto === "todos" || x.diagnostico?.project_id === f.proyecto)
    .sort((a, b) => rangoNivel(b.nivel) - rangoNivel(a.nivel)
      || (a.escenario.priority_rank ?? Number.MAX_SAFE_INTEGER) - (b.escenario.priority_rank ?? Number.MAX_SAFE_INTEGER)
      || (a.diagnostico?.code ?? "").localeCompare(b.diagnostico?.code ?? "")
      || a.escenario.code.localeCompare(b.escenario.code));
}

/** "3 × 4 = 12" o "—". */
export const pxi = (e: Pick<EvaluacionRiesgo, "probability" | "impact" | "score"> | null | undefined) =>
  e ? `${e.probability} × ${e.impact} = ${e.score ?? e.probability * e.impact}` : "—";
