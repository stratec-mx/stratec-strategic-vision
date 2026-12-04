// Copia en la base de los inmuebles que pertenecen a un proyecto (Documento 04 §6, tablas del script 10).
//
//   projects ─ project_study_objects ─ study_objects ─ sites (uno por inmueble) ─ site_plans (el plano)
//
// El dibujo completo (lados, elementos, rutas, croquis, hallazgos) va en site_plans.drawing, que agrega
// la propuesta 14. Mientras esa columna no exista, todo sigue guardándose solo en el navegador.
// Las fotos se quedan en el equipo donde se tomaron (el almacenamiento privado llega después).

import type { SupabaseClient } from "@supabase/supabase-js";
import { area, perimetro } from "./geo";
import { puntoInmueble, type Inmueble, type MetodoMedicion } from "./inmuebles";

export type EstadoNube = "revisando" | "sin_tabla" | "lista" | "sin_conexion";

/** Proyecto del panel, como lo necesita el plano. */
export interface ProyectoPlano {
  id: string;
  code: string;
  name: string;
  client_id: string;
  sector_module: string;
  is_demo: boolean;
}

const METODO_BASE: Record<MetodoMedicion, string> = {
  gps_campo: "levantamiento_campo",
  levantamiento_campo: "levantamiento_campo",
  plano_cliente: "plano_cliente",
};

const TIPO_OBJETO: Record<string, string> = {
  residencial: "residencia",
  empresarial_institucional: "empresa",
  eventos_masivos: "evento_masivo",
  instalaciones_estrategicas: "instalacion_estrategica",
};

export const nombreProyecto = (p: Pick<ProyectoPlano, "code" | "name">) => `${p.code} · ${p.name}`;

const redondear = (n: number, d = 6) => Math.round(n * 10 ** d) / 10 ** d;

/** Lo que se guarda en el dibujo: el inmueble sin los datos de la copia en la base. */
export function dibujoDe(inm: Inmueble): Omit<Inmueble, "nube"> {
  const { nube: _nube, ...resto } = inm;
  return resto;
}

/** Fila de sites para un inmueble. */
export function filaSitio(inm: Inmueble) {
  const p = puntoInmueble(inm);
  return {
    name: inm.nombre.trim() || "Inmueble",
    municipality: inm.municipio.trim() || null,
    latitude: p ? redondear(p[1]) : null,
    longitude: p ? redondear(p[0]) : null,
    geo_precision: p ? "exacta" : null,
  };
}

/** Fila de site_plans para un inmueble (el perímetro también va como GeoJSON para los reportes). */
export function filaPlano(inm: Inmueble) {
  const anillo = inm.perimetro.map((v) => [v.lng, v.lat] as [number, number]);
  const tienePredio = anillo.length >= 3;
  const p = puntoInmueble(inm);
  return {
    center_lat: p ? redondear(p[1]) : null,
    center_lng: p ? redondear(p[0]) : null,
    perimeter_geojson: tienePredio ? { type: "Polygon", coordinates: [[...anillo, anillo[0]]] } : null,
    measured_area_m2: tienePredio ? Math.round(area(anillo) * 100) / 100 : null,
    measured_perimeter_m: tienePredio ? Math.round(perimetro(anillo) * 100) / 100 : null,
    measurement_method: METODO_BASE[inm.metodo] ?? "satelital_aproximada",
    drawing: dibujoDe(inm),
  };
}

/** Une lo del navegador con lo de la base: de cada inmueble queda la versión más reciente. */
export function unirConNube(locales: Inmueble[], remotos: Inmueble[]): Inmueble[] {
  const porId = new Map(locales.map((i) => [i.id, i]));
  for (const r of remotos) {
    const l = porId.get(r.id);
    if (!l || r.actualizado > l.actualizado) porId.set(r.id, r);
    else if (!l.nube && r.nube) porId.set(r.id, { ...l, nube: r.nube });
  }
  return [...porId.values()];
}

/** Hay cambios que la base todavía no tiene. */
export const pendienteDeSubir = (inm: Inmueble) => !!inm.proyectoId && inm.nube?.subido !== inm.actualizado;

const sinTabla = (e: { code?: string } | null) => !!e && (e.code === "42703" || e.code === "PGRST205" || e.code === "PGRST204");

/** ¿La base ya puede guardar planos? (existe site_plans.drawing) */
export async function revisarNube(sb: SupabaseClient): Promise<EstadoNube> {
  const { error } = await sb.from("site_plans").select("drawing").limit(1);
  if (!error) return "lista";
  return sinTabla(error) ? "sin_tabla" : "sin_conexion";
}

/** Inmuebles guardados en la base que el usuario puede leer (la RLS decide cuáles). */
export async function cargarDeNube(sb: SupabaseClient): Promise<Inmueble[]> {
  const { data, error } = await sb.from("site_plans").select("id, site_id, drawing").not("drawing", "is", null);
  if (error) throw error;
  return (data ?? []).flatMap((f: { id: string; site_id: string; drawing: Inmueble | null }) => {
    const d = f.drawing;
    if (!d || typeof d !== "object" || !d.id || !Array.isArray(d.perimetro)) return [];
    return [{ ...d, nube: { sitioId: f.site_id, planoId: f.id, subido: d.actualizado } }];
  });
}

/** Objeto de estudio del proyecto; si no tiene, lo crea con los datos del proyecto y lo liga. */
async function objetoDelProyecto(sb: SupabaseClient, pr: ProyectoPlano): Promise<string> {
  const { data, error } = await sb.from("project_study_objects").select("study_object_id, is_primary").eq("project_id", pr.id);
  if (error) throw error;
  const filas = (data ?? []) as { study_object_id: string; is_primary: boolean }[];
  const existente = filas.find((f) => f.is_primary) ?? filas[0];
  if (existente) return existente.study_object_id;
  // Sin .select(): la fila se puede leer hasta que queda ligada al proyecto.
  const id = crypto.randomUUID();
  const alta = await sb.from("study_objects").insert({
    id,
    client_id: pr.client_id,
    name: pr.name,
    object_type: TIPO_OBJETO[pr.sector_module] ?? "otro",
    sector_module: pr.sector_module,
    is_demo: pr.is_demo,
  });
  if (alta.error) throw alta.error;
  const liga = await sb.from("project_study_objects").insert({ project_id: pr.id, study_object_id: id, is_primary: true });
  if (liga.error) throw liga.error;
  return id;
}

/** Sube un inmueble de un proyecto: crea o actualiza su sitio y su plano. Devuelve la copia en la base. */
export async function subirInmueble(sb: SupabaseClient, inm: Inmueble, pr: ProyectoPlano): Promise<NonNullable<Inmueble["nube"]>> {
  let { sitioId, planoId } = inm.nube ?? { sitioId: "", planoId: "" };
  const objeto = await objetoDelProyecto(sb, pr);
  if (sitioId) {
    const { data, error } = await sb.from("sites").update(filaSitio(inm)).eq("id", sitioId).select("id, study_object_id");
    if (error) throw error;
    const fila = (data ?? [])[0] as { id: string; study_object_id: string } | undefined;
    // Si se borró en la base, se vuelve a crear; si el inmueble cambió de proyecto, se mueve.
    if (!fila) sitioId = planoId = "";
    else if (fila.study_object_id !== objeto) {
      const mover = await sb.from("sites").update({ study_object_id: objeto }).eq("id", sitioId);
      if (mover.error) throw mover.error;
    }
  }
  if (!sitioId) {
    sitioId = crypto.randomUUID();
    const { error } = await sb.from("sites").insert({ id: sitioId, study_object_id: objeto, ...filaSitio(inm) });
    if (error) throw error;
    planoId = "";
  }
  if (planoId) {
    const { data, error } = await sb.from("site_plans").update(filaPlano(inm)).eq("id", planoId).select("id");
    if (error) throw error;
    if (!data?.length) planoId = "";
  }
  if (!planoId) {
    planoId = crypto.randomUUID();
    const { error } = await sb.from("site_plans").insert({ id: planoId, site_id: sitioId, ...filaPlano(inm) });
    if (error) throw error;
  }
  return { sitioId, planoId, subido: inm.actualizado };
}

/** Borra de la base el sitio del inmueble (su plano se va con él). */
export async function borrarDeNube(sb: SupabaseClient, inm: Inmueble): Promise<void> {
  if (!inm.nube) return;
  const { error } = await sb.from("sites").delete().eq("id", inm.nube.sitioId);
  if (error) throw error;
}

/** Mensaje entendible para un error de la base. */
export function mensajeNube(e: unknown): string {
  const code = (e as { code?: string })?.code;
  if (code === "42501") return "Tu usuario no tiene permiso para guardar planos en ese proyecto.";
  if (sinTabla(e as { code?: string })) return "La base todavía no tiene dónde guardar planos.";
  const msg = (e as { message?: string })?.message;
  return msg ? `No se pudo guardar en la base: ${msg}` : "No se pudo guardar en la base.";
}
