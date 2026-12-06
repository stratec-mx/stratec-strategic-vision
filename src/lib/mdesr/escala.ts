// Escala de riesgo 5×5 (probabilidad × impacto). Las bandas son las mismas del
// script 15 (MDESR-5X5 1.0), de METODOLOGIA_ISO31000 y de riskLevel().
import type { Banda, EvaluacionRiesgo, Hallazgo, NivelRiesgo } from "./tipos";

export const BANDAS_PREDETERMINADAS: Banda[] = [
  { level_code: "bajo", label: "Bajo", min_score: 1, max_score: 4, color_hex: "#4C8C5C", required_response: "Se acepta con seguimiento de rutina" },
  { level_code: "medio", label: "Medio", min_score: 5, max_score: 9, color_hex: "#D6AA3A", required_response: "Atender en el corto plazo con responsable asignado" },
  { level_code: "alto", label: "Alto", min_score: 10, max_score: 15, color_hex: "#D6742C", required_response: "Atención prioritaria, en plazo inmediato o corto" },
  { level_code: "critico", label: "Crítico", min_score: 16, max_score: 25, color_hex: "#A8242E", required_response: "Atención inmediata e informe a la dirección" },
];

/** Niveles con su rango (igual que mdesr_level_rank). */
export const NIVELES: { id: NivelRiesgo; label: string; color: string; rango: number }[] = [
  { id: "bajo", label: "Bajo", color: "#4C8C5C", rango: 1 },
  { id: "medio", label: "Medio", color: "#D6AA3A", rango: 2 },
  { id: "alto", label: "Alto", color: "#D6742C", rango: 3 },
  { id: "critico", label: "Crítico", color: "#A8242E", rango: 4 },
];

export const etiquetaNivel = (n: NivelRiesgo | null | undefined) => NIVELES.find((x) => x.id === n)?.label ?? "Sin evaluar";
export const colorNivel = (n: NivelRiesgo | null | undefined, bandas?: Banda[]) =>
  bandas?.find((b) => b.level_code === n)?.color_hex ?? NIVELES.find((x) => x.id === n)?.color ?? "#667085";

/** Nivel de un puntaje (1 a 25) según las bandas de la escala. */
export function nivelDe(score: number, bandas: Banda[] = BANDAS_PREDETERMINADAS): NivelRiesgo {
  const b = bandas.find((x) => score >= x.min_score && score <= x.max_score);
  if (b) return b.level_code;
  return score >= 16 ? "critico" : score >= 10 ? "alto" : score >= 5 ? "medio" : "bajo";
}

/** 0 sin nivel; 1 bajo … 4 crítico. */
export const rangoNivel = (n: NivelRiesgo | null | undefined): number => NIVELES.find((x) => x.id === n)?.rango ?? 0;

/** El nivel más alto de la lista (null si no hay ninguno). */
export const nivelMaximo = (niveles: (NivelRiesgo | null | undefined)[]): NivelRiesgo | null =>
  niveles.reduce<NivelRiesgo | null>((max, n) => (rangoNivel(n) > rangoNivel(max) ? (n as NivelRiesgo) : max), null);

/** Conteo por celda: filas = impacto 5…1, columnas = probabilidad 1…5. */
export function mapaCalor(evals: Pick<EvaluacionRiesgo, "probability" | "impact">[]): number[][] {
  const m = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]);
  for (const e of evals) {
    const p = Math.round(e.probability);
    const i = Math.round(e.impact);
    if (p >= 1 && p <= 5 && i >= 1 && i <= 5) m[5 - i][p - 1] += 1;
  }
  return m;
}

/** Índice 1…5; iguales a PROBABILITY_LABEL e IMPACT_LABEL de documentTemplates. */
export const ETIQUETAS_PROBABILIDAD = ["", "Rara", "Improbable", "Posible", "Probable", "Casi segura"];
export const ETIQUETAS_IMPACTO = ["", "Insignificante", "Menor", "Moderado", "Mayor", "Catastrófico"];

const SEVERIDAD_NIVEL: Record<string, NivelRiesgo> = { baja: "bajo", media: "medio", alta: "alto", critica: "critico" };
export const severidadANivel = (s: Hallazgo["severity"] | undefined): NivelRiesgo | null => (s ? SEVERIDAD_NIVEL[s] ?? null : null);

/** Criterios de escalamiento del 10, con su etiqueta. */
export const CRITERIOS_ESCALAMIENTO = [
  { id: "vida_humana", campo: "affects_life", label: "Puede afectar la vida o la integridad de las personas" },
  { id: "evacuacion", campo: "requires_evacuation", label: "Puede requerir evacuar el inmueble" },
  { id: "integridad_estructural", campo: "structural_integrity", label: "Puede afectar la integridad estructural" },
  { id: "cumplimiento_legal", campo: "legal_compliance", label: "Puede afectar el cumplimiento de una obligación legal" },
] as const;
export const etiquetaEscalamiento = (id: string) => CRITERIOS_ESCALAMIENTO.find((c) => c.id === id)?.label ?? id;

/** Largo mínimo de la justificación (CHECK de risk_evaluations). */
export const minimoJustificacion = (tipo: "inherente" | "residual") => (tipo === "inherente" ? 10 : 30);
