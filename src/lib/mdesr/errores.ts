// Errores de M-DESR en español. La base ya manda en español los "raise
// exception" (P0001); el resto se traduce aquí.
import { MENSAJE_FALTA_10 as FALTA_10_PROYECTOS } from "@/lib/proyectos";

export class MdesrError extends Error {
  code?: string;
  constructor(mensaje: string, code?: string) {
    super(mensaje);
    this.name = "MdesrError";
    this.code = code;
  }
}

export const MENSAJE_FALTA_10 = FALTA_10_PROYECTOS;
export const MENSAJE_FALTA_15 =
  "Falta ejecutar supabase/setup/propuestas/15-biblioteca-diagnostico-integral.sql en esta base: sin la biblioteca (metodología, escala e instrumentos) no se pueden crear diagnósticos.";
export const MENSAJE_SIN_EXTRAS =
  "Esta base aún no tiene los campos del Diagnóstico Integral (script 15): giro, módulos, sede, módulo de origen, tipo de dato, incertidumbre, recurso e indicador no se guardan.";
export const MENSAJE_SIN_PERMISO =
  "Tu usuario no tiene permiso para este cambio. Revisa que estés asignado al proyecto con la función adecuada y que el diagnóstico esté en borrador.";
export const MENSAJE_SIN_RED = "Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.";

type ErrorBase = { code?: string; message?: string; details?: string | null } | null | undefined;

/** Falta la tabla o la función (script sin aplicar). */
export const faltaObjeto = (e: ErrorBase) => !!e && ["42P01", "PGRST205", "42883", "PGRST202"].includes(e.code ?? "");
/** Falta una columna (el script 15 no se ha aplicado). */
export const faltaColumna = (e: ErrorBase) => !!e && ["42703", "PGRST204"].includes(e.code ?? "");

/** Mensaje claro para un error de la base en los módulos de M-DESR. */
export function errorMdesr(e: ErrorBase, porDefecto: string): string {
  if (!e) return porDefecto;
  if (e instanceof MdesrError) return e.message;
  const code = e.code ?? "";
  const m = `${e.message ?? ""} ${e.details ?? ""}`;
  if (!code && /failed to fetch|network|fetch failed|load failed/i.test(m)) return MENSAJE_SIN_RED;
  if (code === "42501" || /row-level security|permission denied/i.test(m)) return MENSAJE_SIN_PERMISO;
  if (code === "P0001") return (e.message ?? porDefecto).trim() || porDefecto;
  if (code === "23505") return "Ya existe un registro con ese código en este diagnóstico.";
  if (code === "23514") {
    if (/justification|risk_evaluations_check\d*"|treatments_check\d*"/i.test(m)) return "La justificación es muy corta (inherente: 10 letras; residual o aceptar el riesgo: 30).";
    if (/completed_at|action_items_check\d*"/i.test(m)) return "Para marcarla como completada, el avance debe ser 100 %.";
    return "Revisa los datos: hay un valor fuera de lo permitido.";
  }
  if (code === "23503") return "No se puede: está ligado a otros registros.";
  if (code === "23502") return "Falta un dato obligatorio.";
  if (faltaObjeto(e)) return MENSAJE_FALTA_10;
  if (faltaColumna(e)) return MENSAJE_SIN_EXTRAS;
  return `${porDefecto} (${code || "error"})`;
}

/** Lanza un MdesrError con el mensaje traducido. */
export function lanzar(e: unknown, porDefecto: string): never {
  if (e instanceof MdesrError) throw e;
  const err = e as { code?: string; message?: string } | null | undefined;
  throw new MdesrError(errorMdesr(err, porDefecto), err?.code);
}
