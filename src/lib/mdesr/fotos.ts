// Registro fotográfico de los hallazgos: fotos de "antes" (evidencia ligada al
// hallazgo) y de "después" (evidencia de cierre de las acciones que lo
// atienden). Solo transforma el expediente: no lee ni escribe en la base.
import type { Accion, Evidencia, Expediente } from "./tipos";

/** Foto que puede ir al registro: imagen activa y sin datos personales. */
export const esFotoPublicable = (ev: Pick<Evidencia, "mime_type" | "status" | "contains_personal_data">): boolean =>
  ev.status === "activa" && !ev.contains_personal_data && (ev.mime_type ?? "").toLowerCase().startsWith("image/");

/** Fecha de la foto (YYYY-MM-DD): la de captura o, si no hay, la de registro. */
export const fechaFoto = (ev: Pick<Evidencia, "captured_at" | "created_at">): string =>
  (ev.captured_at || ev.created_at || "").slice(0, 10);

export interface FotosHallazgo {
  findingId: string;
  antes: Evidencia[];
  despues: Evidencia[];
}

type ExpFotos = Pick<
  Expediente,
  "hallazgos" | "evidencias" | "hallazgoEvidencias" | "acciones" | "accionEvidencias" | "recHallazgos" | "tratamientos" | "escHallazgos"
>;

const porFecha = (a: Evidencia, b: Evidencia) =>
  fechaFoto(a).localeCompare(fechaFoto(b)) || a.created_at.localeCompare(b.created_at);

/**
 * Acciones que atienden el hallazgo. Toda acción tiene recomendación, así que
 * la vía principal es recommendation_findings → action_items.recommendation_id.
 * La vía por escenario (risk_scenario_findings → treatments → action_items)
 * solo cuenta para acciones cuya recomendación no está ligada a ningún
 * hallazgo: un escenario suele compartir varios hallazgos y la acción de uno no
 * cierra los demás. Sin las canceladas.
 */
export function accionesDelHallazgo(exp: Omit<ExpFotos, "hallazgos" | "evidencias" | "hallazgoEvidencias" | "accionEvidencias">, findingId: string): Accion[] {
  const recsLigadas = new Set(exp.recHallazgos.map((l) => l.a));
  const recs = new Set(exp.recHallazgos.filter((l) => l.b === findingId).map((l) => l.a));
  const escenarios = new Set(exp.escHallazgos.filter((l) => l.b === findingId).map((l) => l.a));
  const trats = new Set(exp.tratamientos.filter((t) => escenarios.has(t.risk_scenario_id)).map((t) => t.id));
  return exp.acciones.filter((a) =>
    a.status !== "cancelada" &&
    (recs.has(a.recommendation_id) || (!recsLigadas.has(a.recommendation_id) && !!a.treatment_id && trats.has(a.treatment_id))));
}

/** Fotos de antes y después de cada hallazgo, en el orden de los códigos. */
export function fotosHallazgos(exp: ExpFotos): FotosHallazgo[] {
  const porId = new Map(exp.evidencias.map((e) => [e.id, e]));
  const publicables = (ids: string[]) =>
    [...new Set(ids)].map((id) => porId.get(id)).filter((e): e is Evidencia => !!e && esFotoPublicable(e)).sort(porFecha);
  return [...exp.hallazgos]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((h) => {
      const antes = publicables(exp.hallazgoEvidencias.filter((l) => l.a === h.id).map((l) => l.b));
      const yaAntes = new Set(antes.map((e) => e.id));
      const acciones = new Set(accionesDelHallazgo(exp, h.id).map((a) => a.id));
      const despues = publicables(exp.accionEvidencias.filter((l) => acciones.has(l.a)).map((l) => l.b))
        .filter((e) => !yaAntes.has(e.id));
      return { findingId: h.id, antes, despues };
    });
}

/** Conteo de fotos por hallazgo, para el listado de Inspecciones. */
export function conteoFotos(exp: ExpFotos): Record<string, { antes: number; despues: number }> {
  return Object.fromEntries(fotosHallazgos(exp).map((f) => [f.findingId, { antes: f.antes.length, despues: f.despues.length }]));
}
