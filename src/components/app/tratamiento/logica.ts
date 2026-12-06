// Tipos y funciones sin interfaz de la pantalla Planes de tratamiento.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MdesrError, accionVencida, errorMdesr,
  type Accion, type Banda, type Expediente, type Extras15, type Indicador, type Recomendacion, type Sesion,
} from "@/lib/mdesr";

/** Lo que reciben todas las secciones del diagnóstico elegido. */
export interface PropsSeccion {
  sb: SupabaseClient;
  exp: Expediente;
  sesion: Sesion;
  /** Tratamientos y recomendaciones: solo en borrador (mdesr_can_prepare). */
  editable: boolean;
  /** Acciones, indicadores, mediciones y revisiones: sin candado de estado. */
  seguimiento: boolean;
  extras: Extras15;
  nombres: Record<string, string>;
  /** Bandas de la escala publicada (colores de nivel). */
  bandas?: Banda[];
  recargar: () => Promise<void>;
}

/** Mensaje en español para cualquier error de las consultas. */
export const mensajeError = (e: unknown, porDefecto: string): string =>
  e instanceof MdesrError ? e.message : errorMdesr(e as { code?: string; message?: string }, porDefecto);

export const REQUIERE_15 = "Requiere el script 15";

/** Tipo de evidencia según el archivo. */
export const tipoEvidenciaDe = (f: File): "foto" | "video" | "audio" | "documento" =>
  f.type.startsWith("image/") ? "foto" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio" : "documento";

/** Indicador que se muestra en la tabla: el texto de la acción o los formales de su recomendación. */
export const indicadorDeAccion = (a: Accion, indicadores: Indicador[]): string =>
  a.indicator_note?.trim()
  || indicadores.filter((i) => i.recommendation_id === a.recommendation_id && i.active).map((i) => `${i.code} ${i.name}`).join(" · ");

export type FilaAccion = Accion & { recomendacion: Pick<Recomendacion, "code" | "title" | "term" | "assessment_id"> | null };

export const abierta = (a: Pick<Accion, "status">) => a.status === "pendiente" || a.status === "en_proceso";

/** Vencidas primero; luego por fecha compromiso (sin fecha al final) y título. */
export const ordenGlobal = (a: FilaAccion, b: FilaAccion) =>
  Number(accionVencida(b)) - Number(accionVencida(a))
  || Number(abierta(b)) - Number(abierta(a))
  || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
  || a.title.localeCompare(b.title);
