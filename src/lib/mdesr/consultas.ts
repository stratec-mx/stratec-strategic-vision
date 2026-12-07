// Lecturas y escrituras de M-DESR (tablas del 10, columnas y biblioteca del 15).
// Todas reciben el cliente sin tipos y lanzan MdesrError con el mensaje en
// español. Las altas generan el id en el navegador y no piden la fila de
// vuelta cuando la RLS de lectura podría no dejar verla todavía.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { ACCIONES_FLUJO, MINIMO_COMENTARIO, PREFIJO_SIN_DATOS_PROBABILIDAD } from "./catalogos";
import { codigoDiagnostico } from "./codigos";
import { codigosInstrumentos, instrumentosPara, ordenarMatriz, perfilDe } from "./derivados";
import { MENSAJE_FALTA_15, MENSAJE_SIN_PERMISO, MdesrError, errorMdesr, faltaColumna, faltaObjeto, lanzar } from "./errores";
import { minimoJustificacion } from "./escala";
import {
  COLUMNAS, columnas,
  type Accion, type AccionFlujo, type Amenaza, type AmenazaCatalogo, type Area, type Banda, type Biblioteca, type Comentario,
  type Control, type Diagnostico, type DiagnosticoResumen, type Escenario, type EstadoDiagnostico, type EvaluacionRiesgo,
  type Evidencia, type Expediente, type Extras15, type FactorPestel, type Fuente, type Giro, type Hallazgo, type Indicador,
  type InstrumentoPublicado, type Liga, type Medicion, type ModuloIntegral, type NivelEscala, type ObjetoEstudio,
  type ParteExpediente, type PerfilIntegral, type Pregunta, type ProyectoVisible, type Recomendacion, type RegistroAprobacion,
  type Respuesta, type RevisionEficacia, type SeccionInstrumento, type Sede, type Seguimiento, type TablaMdesr,
  type Tratamiento, type Visita, type Vulnerabilidad, type FilaMatriz,
} from "./tipos";

type Sb = SupabaseClient;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Consulta = PromiseLike<{ data: any; error: any; count?: number | null }>;

/** Cliente sin tipos: las tablas de M-DESR aún no están en los tipos generados. */
export const clienteMdesr = (): Sb => supabase as unknown as Sb;

const nuevoId = () => crypto.randomUUID();

async function leer<T>(q: Consulta, msg: string): Promise<T[]> {
  const { data, error } = await q;
  if (error) lanzar(error, msg);
  return (data ?? []) as T[];
}

async function uno<T>(q: Consulta, msg: string): Promise<T | null> {
  const filas = await leer<T>(q, msg);
  return filas[0] ?? null;
}

async function ejecutar(q: Consulta, msg: string): Promise<void> {
  const { error } = await q;
  if (error) lanzar(error, msg);
}

/** Update o delete que debe tocar al menos una fila; si no, la RLS lo impidió. */
async function tocar(q: Consulta, msg: string): Promise<void> {
  const { data, error } = await q;
  if (error) lanzar(error, msg);
  if (!data || (Array.isArray(data) && data.length === 0)) throw new MdesrError(MENSAJE_SIN_PERMISO, "42501");
}

const unicos = <T>(xs: (T | null | undefined)[]) => [...new Set(xs.filter((x): x is T => x != null))];

/** .in() con lista vacía: no consulta. */
async function enLista<T>(sb: Sb, tabla: string, cols: string, columna: string, ids: string[], msg: string): Promise<T[]> {
  if (!ids.length) return [];
  return leer<T>(sb.from(tabla).select(cols).in(columna, ids), msg);
}

// ── Columnas del script 15 ──────────────────────────────────────────────────
let extrasMemo: Extras15 | null = null;

/** ¿Existen las columnas del script 15? Se revisa una vez. */
export async function detectarExtras(sb: Sb): Promise<Extras15> {
  if (extrasMemo) return extrasMemo;
  const { error } = await sb.from("assessments").select("site_id, integral_profile").limit(0);
  if (!error) return (extrasMemo = { columnas: true });
  if (faltaColumna(error) || faltaObjeto(error)) return (extrasMemo = { columnas: false });
  return { columnas: false }; // error de red: se vuelve a revisar después
}
export function reiniciarExtras(): void {
  extrasMemo = null;
}

const SOLO_LECTURA = new Set([
  "created_at", "updated_at", "score", "evaluated_by", "evaluated_at", "measured_at", "reviewed_by", "captured_by",
  "is_current", "assessment_revision_no", "calculated_level", "escalation_applied", "client_name",
]);

/** Solo las columnas que la tabla tiene (y que se escriben); sin las del 15 si no existen. */
function filaPara(tabla: TablaMdesr, datos: Record<string, unknown>, extras?: Extras15 | null): Record<string, unknown> {
  const permitidas = new Set(columnas(tabla, extras).split(",").map((c) => c.trim()));
  const fila: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(datos)) {
    if (v === undefined || !permitidas.has(k) || SOLO_LECTURA.has(k)) continue;
    fila[k] = typeof v === "string" && k !== "id" ? (v.trim() === "" ? null : v.trim()) : v;
  }
  return fila;
}

/** Alta (sin id) o cambio (con id) de una fila de contenido. Devuelve el id. */
async function guardarFila(sb: Sb, tabla: TablaMdesr, datos: Record<string, unknown>, msg: string, extras?: Extras15 | null): Promise<string> {
  const fila = filaPara(tabla, datos, extras);
  const id = typeof datos.id === "string" && datos.id ? datos.id : null;
  if (id) {
    delete fila.id;
    await tocar(sb.from(tabla).update(fila).eq("id", id).select("id"), msg);
    return id;
  }
  const nuevo = nuevoId();
  await ejecutar(sb.from(tabla).insert({ ...fila, id: nuevo }), msg);
  return nuevo;
}

// ── Biblioteca ──────────────────────────────────────────────────────────────
export async function cargarBiblioteca(sb: Sb): Promise<Biblioteca> {
  const msg = "No se pudo leer la biblioteca de M-DESR";
  const [met, escalas, insts, amenazas] = await Promise.all([
    uno<{ id: string; label: string }>(
      sb.from("methodology_versions").select("id, label, published_at").eq("status", "publicada")
        .order("published_at", { ascending: false }).limit(1), msg),
    leer<{ id: string }>(sb.from("risk_scales").select("id").eq("code", "MDESR-5X5"), msg),
    leer<{ id: string; code: string; name: string }>(sb.from("instruments").select("id, code, name").like("code", "DIS%").eq("active", true), msg),
    leer<AmenazaCatalogo>(sb.from("threat_catalog").select(COLUMNAS.threat_catalog).eq("active", true).order("code"), msg),
  ]);

  let escala: Biblioteca["escala"] = null;
  if (escalas[0]) {
    const v = await uno<{ id: string; version_label: string }>(
      sb.from("risk_scale_versions").select("id, version_label, published_at").eq("risk_scale_id", escalas[0].id)
        .eq("status", "publicada").order("published_at", { ascending: false }).limit(1), msg);
    if (v) {
      const [niveles, bandas] = await Promise.all([
        leer<NivelEscala>(sb.from("risk_scale_levels").select("axis, value, label, descriptor").eq("scale_version_id", v.id), msg),
        leer<Banda>(sb.from("risk_level_bands").select("level_code, label, min_score, max_score, color_hex, required_response")
          .eq("scale_version_id", v.id).order("min_score"), msg),
      ]);
      escala = {
        versionId: v.id, label: v.version_label,
        niveles: [...niveles].sort((a, b) => a.axis.localeCompare(b.axis) || a.value - b.value),
        bandas: [...bandas].sort((a, b) => a.min_score - b.min_score),
      };
    }
  }

  const versiones = await enLista<{ id: string; instrument_id: string; version_label: string; published_at: string | null; status: string }>(
    sb, "instrument_versions", "id, instrument_id, version_label, published_at, status", "instrument_id", insts.map((i) => i.id), msg);
  const instrumentos: InstrumentoPublicado[] = [];
  for (const i of insts) {
    const v = versiones
      .filter((x) => x.instrument_id === i.id && x.status === "publicada")
      .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))[0];
    if (v) instrumentos.push({ instrumentId: i.id, code: i.code, name: i.name, versionId: v.id, versionLabel: v.version_label });
  }
  instrumentos.sort((a, b) => a.code.localeCompare(b.code));

  return {
    metodologia: met ? { id: met.id, label: met.label } : null,
    escala,
    instrumentos,
    amenazas: amenazas.map((a) => ({ ...a, sector_modules: a.sector_modules ?? [] })),
  };
}

// ── Proyectos, equipo y diagnósticos ────────────────────────────────────────
export async function listarProyectos(sb: Sb): Promise<ProyectoVisible[]> {
  return leer<ProyectoVisible>(sb.from("mdesr_project_overview").select(COLUMNAS.mdesr_project_overview).order("code"),
    "No se pudieron leer los proyectos");
}

/** Funciones activas del usuario por proyecto. */
export async function misFunciones(sb: Sb, userId: string): Promise<Record<string, string[]>> {
  if (!userId) return {};
  const filas = await leer<{ project_id: string; project_function: string }>(
    sb.from("project_members").select("project_id, project_function").eq("user_id", userId).is("removed_at", null),
    "No se pudieron leer tus asignaciones");
  const out: Record<string, string[]> = {};
  for (const f of filas) (out[f.project_id] ??= []).push(f.project_function);
  return out;
}

export async function hayRevisor(sb: Sb, projectId: string): Promise<boolean> {
  const filas = await leer<{ id: string }>(
    sb.from("project_members").select("id").eq("project_id", projectId).eq("project_function", "revisor").is("removed_at", null).limit(1),
    "No se pudo revisar el equipo del proyecto");
  return filas.length > 0;
}

/** Nombres de las personas (función del 13; sin ella, lo que deje leer profiles). */
export async function nombresEquipo(sb: Sb): Promise<Record<string, string>> {
  const g = await sb.rpc("mdesr_project_people");
  if (!g.error) {
    return Object.fromEntries(((g.data ?? []) as { user_id: string; full_name: string }[]).map((x) => [x.user_id, x.full_name]));
  }
  const r = await sb.from("profiles").select("id, full_name, email");
  if (r.error) return {};
  return Object.fromEntries(((r.data ?? []) as { id: string; full_name: string | null; email: string | null }[])
    .map((x) => [x.id, x.full_name?.trim() || x.email || "Usuario sin nombre"]));
}

export async function listarDiagnosticos(sb: Sb, f?: { projectId?: string }): Promise<DiagnosticoResumen[]> {
  const extras = await detectarExtras(sb);
  const sede = extras.columnas ? ", sede:sites(name)" : "";
  let q = sb.from("assessments").select(`${columnas("assessments", extras)}, findings(count), risk_scenarios(count)${sede}`);
  if (f?.projectId) q = q.eq("project_id", f.projectId);
  const filas = await leer<Diagnostico & { findings?: { count: number }[]; risk_scenarios?: { count: number }[]; sede?: { name: string } | null }>(
    q.order("created_at", { ascending: false }), "No se pudieron leer los diagnósticos");
  return filas.map(({ findings, risk_scenarios, sede: s, ...d }) => ({
    ...d,
    hallazgos: findings?.[0]?.count ?? 0,
    escenarios: risk_scenarios?.[0]?.count ?? 0,
    sede_nombre: s?.name ?? null,
  }));
}

// ── Objeto de estudio, sedes y áreas ────────────────────────────────────────
const TIPO_OBJETO: Record<string, string> = {
  residencial: "residencia",
  empresarial_institucional: "empresa",
  eventos_masivos: "evento_masivo",
  instalaciones_estrategicas: "instalacion_estrategica",
};

export async function objetosDelProyecto(sb: Sb, projectId: string): Promise<ObjetoEstudio[]> {
  const ligas = await leer<{ study_object_id: string; is_primary: boolean }>(
    sb.from("project_study_objects").select("study_object_id, is_primary").eq("project_id", projectId),
    "No se pudo leer el objeto de estudio");
  const objetos = await enLista<ObjetoEstudio>(sb, "study_objects", COLUMNAS.study_objects, "id",
    ligas.map((l) => l.study_object_id), "No se pudo leer el objeto de estudio");
  const primario = ligas.find((l) => l.is_primary)?.study_object_id;
  return objetos.sort((a, b) => Number(b.id === primario) - Number(a.id === primario));
}

/** Objeto de estudio primario del proyecto (mismo criterio que nube.ts); si no hay, lo crea y lo liga. */
export async function asegurarObjetoEstudio(sb: Sb, p: ProyectoVisible): Promise<string> {
  const msg = "No se pudo preparar el objeto de estudio del proyecto";
  const filas = await leer<{ study_object_id: string; is_primary: boolean }>(
    sb.from("project_study_objects").select("study_object_id, is_primary").eq("project_id", p.id), msg);
  const existente = filas.find((f) => f.is_primary) ?? filas[0];
  if (existente) return existente.study_object_id;
  // Sin .select(): la fila se puede leer hasta que queda ligada al proyecto.
  const id = nuevoId();
  await ejecutar(sb.from("study_objects").insert({
    id, client_id: p.client_id, name: p.name, object_type: TIPO_OBJETO[p.sector_module] ?? "otro",
    sector_module: p.sector_module, is_demo: p.is_demo,
  }), msg);
  await ejecutar(sb.from("project_study_objects").insert({ project_id: p.id, study_object_id: id, is_primary: true }), msg);
  return id;
}

export async function listarSedes(sb: Sb, objetoIds: string[]): Promise<Sede[]> {
  const sedes = await enLista<Sede>(sb, "sites", COLUMNAS.sites, "study_object_id", unicos(objetoIds), "No se pudieron leer las sedes");
  return sedes.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name, "es"));
}

export async function crearSede(sb: Sb, objetoId: string, d: { name: string; municipality?: string; state?: string }): Promise<string> {
  const msg = "No se pudo agregar la sede";
  const nombre = d.name.trim();
  if (nombre.length < 2) throw new MdesrError("Escribe el nombre de la sede.");
  const primarias = await leer<{ id: string }>(sb.from("sites").select("id").eq("study_object_id", objetoId).eq("is_primary", true).limit(1), msg);
  const id = nuevoId();
  await ejecutar(sb.from("sites").insert({
    id, study_object_id: objetoId, name: nombre, municipality: d.municipality?.trim() || null,
    state: d.state?.trim() || "Morelos", is_primary: primarias.length === 0,
  }), msg);
  return id;
}

export async function listarAreas(sb: Sb, siteIds: string[]): Promise<Area[]> {
  const areas = await enLista<Area>(sb, "areas", COLUMNAS.areas, "site_id", unicos(siteIds), "No se pudieron leer las áreas");
  return areas.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Busca el área por nombre en la sede o la crea. */
export async function asegurarArea(sb: Sb, siteId: string, nombre: string, tipo = "otro"): Promise<string> {
  const msg = "No se pudo registrar el área";
  const n = nombre.trim();
  if (!n) throw new MdesrError("Escribe el nombre del área.");
  const hay = await uno<{ id: string }>(sb.from("areas").select("id").eq("site_id", siteId).eq("name", n).limit(1), msg);
  if (hay) return hay.id;
  const id = nuevoId();
  await ejecutar(sb.from("areas").insert({ id, site_id: siteId, name: n, area_type: tipo }), msg);
  return id;
}

// ── Diagnóstico ─────────────────────────────────────────────────────────────
export interface NuevoDiagnostico {
  proyecto: ProyectoVisible; objetoId: string; siteId: string | null; kind: Diagnostico["kind"]; previousId?: string | null;
  giro: Giro | null; modulos: ModuloIntegral[]; fieldwork_start?: string | null; fieldwork_end?: string | null;
  biblioteca: Biblioteca; codigosExistentes: string[]; extras: Extras15;
}

/** Alta del diagnóstico y de sus instrumentos (tronco, módulos y giro). Devuelve el id. */
export async function crearDiagnostico(sb: Sb, n: NuevoDiagnostico): Promise<string> {
  const b = n.biblioteca;
  if (!b.metodologia || !b.escala) throw new MdesrError(MENSAJE_FALTA_15);
  if (n.proyecto.status !== "activo") throw new MdesrError("El proyecto debe estar Activo para crear un diagnóstico.");
  if (n.kind === "rediagnostico" && !n.previousId) throw new MdesrError("Elige el diagnóstico anterior.");
  if (n.fieldwork_start && n.fieldwork_end && n.fieldwork_end < n.fieldwork_start) {
    throw new MdesrError("La fecha de fin del trabajo de campo no puede ser anterior al inicio.");
  }
  const instrumentos = instrumentosPara(n.giro, n.modulos, b);
  const faltan = codigosInstrumentos(n.giro, n.modulos).filter((c) => !instrumentos.some((i) => i.code === c));
  if (faltan.length) throw new MdesrError(`${MENSAJE_FALTA_15} (Faltan los instrumentos ${faltan.join(", ")}.)`);

  const id = nuevoId();
  const fila: Record<string, unknown> = {
    id, project_id: n.proyecto.id, study_object_id: n.objetoId, code: codigoDiagnostico(n.proyecto.code, n.codigosExistentes),
    kind: n.kind, previous_assessment_id: n.previousId || null, methodology_version_id: b.metodologia.id,
    risk_scale_version_id: b.escala.versionId, fieldwork_start: n.fieldwork_start || null, fieldwork_end: n.fieldwork_end || null,
  };
  if (n.extras.columnas) {
    const perfil: PerfilIntegral = { version: 1, giro: n.giro, modulos: n.modulos, ficha: {}, metodo: {}, perfil: {} };
    fila.site_id = n.siteId || null;
    fila.integral_profile = perfil;
  }
  // Sin .select(): la lectura la decide la RLS y no hace falta.
  await ejecutar(sb.from("assessments").insert(fila), "No se pudo crear el diagnóstico");
  await ejecutar(
    sb.from("assessment_instruments").insert(instrumentos.map((i) => ({ assessment_id: id, instrument_version_id: i.versionId }))),
    "Se creó el diagnóstico, pero no se pudieron agregar sus instrumentos",
  );
  return id;
}

export async function actualizarDiagnostico(
  sb: Sb, id: string,
  cambios: Partial<Pick<Diagnostico, "summary" | "fieldwork_start" | "fieldwork_end" | "overall_level" | "site_id" | "integral_profile">>,
  extras: Extras15,
  /** "escribir" solo lo usa guardarOmision: es el único que cambia integral_profile.omisiones. */
  opciones: { omisiones?: "conservar" | "escribir" } = {},
): Promise<void> {
  // Las omisiones (pasos o partes que no se revisan) se guardan aparte: la ficha
  // y la percepción escriben el perfil completo desde la copia que abrieron, así
  // que aquí se conservan las omisiones guardadas para no borrar una más reciente.
  if (cambios.integral_profile && extras.columnas && opciones.omisiones !== "escribir") {
    const { data, error } = await sb.from("assessments").select("integral_profile").eq("id", id).limit(1);
    if (!error) {
      const guardado = (data as { integral_profile: PerfilIntegral | null }[] | null)?.[0]?.integral_profile;
      const { omisiones: _ignoradas, ...resto } = cambios.integral_profile;
      void _ignoradas;
      cambios = { ...cambios, integral_profile: { ...resto, ...(guardado?.omisiones ? { omisiones: guardado.omisiones } : {}) } as PerfilIntegral };
    }
  }
  const fila = filaPara("assessments", cambios as Record<string, unknown>, extras);
  if (!Object.keys(fila).length) return;
  await tocar(sb.from("assessments").update(fila).eq("id", id).select("id"), "No se pudo guardar el diagnóstico");
}

/** Agrega o quita instrumentos según el giro y los módulos. Al quitar, borra antes las respuestas de esas preguntas. */
export async function cambiarModulos(sb: Sb, exp: Expediente, giro: Giro | null, modulos: ModuloIntegral[], b: Biblioteca): Promise<void> {
  const msg = "No se pudieron cambiar los módulos";
  const id = exp.diagnostico.id;
  const destino = instrumentosPara(giro, modulos, b);
  const actuales = new Set(exp.instrumentos.map((i) => i.versionId));
  const quedan = new Set(destino.map((i) => i.versionId));
  const quitar = [...actuales].filter((v) => !quedan.has(v));
  const agregar = destino.filter((i) => !actuales.has(i.versionId));

  if (quitar.length) {
    const preguntas = await enLista<{ id: string }>(sb, "questions", "id", "instrument_version_id", quitar, msg);
    if (preguntas.length) {
      await ejecutar(sb.from("responses").delete().eq("assessment_id", id).in("question_id", preguntas.map((p) => p.id)), msg);
    }
    await ejecutar(sb.from("assessment_instruments").delete().eq("assessment_id", id).in("instrument_version_id", quitar), msg);
  }
  if (agregar.length) {
    await ejecutar(sb.from("assessment_instruments").insert(agregar.map((i) => ({ assessment_id: id, instrument_version_id: i.versionId }))), msg);
  }
  if (exp.extras.columnas) {
    const perfil = { ...perfilDe(exp.diagnostico, exp.instrumentos), giro, modulos };
    await actualizarDiagnostico(sb, id, { integral_profile: perfil }, exp.extras);
  }
}

// ── Expediente completo ─────────────────────────────────────────────────────
const DEPENDENCIAS: Record<ParteExpediente, ParteExpediente[]> = {
  cuestionario: [],
  pestel: [],
  amenazas: ["pestel"],
  hallazgos: ["amenazas", "riesgos", "tratamiento", "evidencias"],
  riesgos: ["amenazas", "hallazgos"],
  tratamiento: ["riesgos", "hallazgos"],
  evidencias: [],
  flujo: ["cuestionario", "pestel", "amenazas", "hallazgos", "riesgos", "tratamiento"],
};

function expandir(partes?: ParteExpediente[]): Set<ParteExpediente> {
  const todas = Object.keys(DEPENDENCIAS) as ParteExpediente[];
  const out = new Set<ParteExpediente>();
  const pila = [...(partes ?? todas)];
  while (pila.length) {
    const p = pila.pop()!;
    if (out.has(p)) continue;
    out.add(p);
    pila.push(...DEPENDENCIAS[p]);
  }
  return out;
}

const ligas = (filas: Record<string, unknown>[], a: string, b: string, detalle?: string): Liga[] =>
  filas.map((f) => ({ a: String(f[a]), b: String(f[b]), ...(detalle ? { detalle: (f[detalle] as string | null) ?? null } : {}) }));

/** Todo lo de un diagnóstico. Sin partes = todo; lo que no se pide (ni hace falta para lo pedido) queda vacío. */
export async function cargarExpediente(sb: Sb, assessmentId: string, partes?: ParteExpediente[]): Promise<Expediente> {
  const msg = "No se pudo leer el diagnóstico";
  const q = expandir(partes);
  const extras = await detectarExtras(sb);
  const d = await uno<Diagnostico>(sb.from("assessments").select(columnas("assessments", extras)).eq("id", assessmentId).limit(1), msg);
  if (!d) throw new MdesrError("No se encontró el diagnóstico o no tienes acceso a él.");
  const vacio = <T>() => Promise.resolve([] as T[]);
  const porDiag = <T>(tabla: TablaMdesr, cond: boolean, orden?: string) =>
    cond ? leer<T>((() => { const x = sb.from(tabla).select(columnas(tabla, extras)).eq("assessment_id", d.id); return orden ? x.order(orden) : x; })(), msg) : vacio<T>();

  // Etapa 1: lo que cuelga directo del diagnóstico o del proyecto.
  const [
    proyecto, objeto, sedes, ai, respuestas, factores, amenazas, hallazgos, vulnerabilidades, controles, escenarios,
    evaluaciones, recomendaciones, evidencias, aprobaciones, comentarios, visitas, indicadores, seguimientos, fuentesProyecto,
  ] = await Promise.all([
    uno<ProyectoVisible>(sb.from("mdesr_project_overview").select(COLUMNAS.mdesr_project_overview).eq("id", d.project_id).limit(1), msg),
    uno<ObjetoEstudio>(sb.from("study_objects").select(COLUMNAS.study_objects).eq("id", d.study_object_id).limit(1), msg),
    leer<Sede>(sb.from("sites").select(COLUMNAS.sites).eq("study_object_id", d.study_object_id), msg),
    leer<{ instrument_version_id: string }>(sb.from("assessment_instruments").select("instrument_version_id").eq("assessment_id", d.id), msg),
    porDiag<Respuesta>("responses", q.has("cuestionario")),
    porDiag<FactorPestel>("pestel_factors", q.has("pestel")),
    porDiag<Amenaza>("threats", q.has("amenazas")),
    porDiag<Hallazgo>("findings", q.has("hallazgos"), "code"),
    porDiag<Vulnerabilidad>("vulnerabilities", q.has("hallazgos"), "code"),
    porDiag<Control>("controls", q.has("riesgos"), "code"),
    porDiag<Escenario>("risk_scenarios", q.has("riesgos"), "code"),
    porDiag<EvaluacionRiesgo>("risk_evaluations", q.has("riesgos"), "evaluated_at"),
    porDiag<Recomendacion>("recommendations", q.has("tratamiento"), "code"),
    porDiag<Evidencia>("evidence", q.has("evidencias"), "created_at"),
    q.has("flujo") ? leer<RegistroAprobacion>(sb.from("approval_records").select(COLUMNAS.approval_records).eq("assessment_id", d.id).order("id"), msg) : vacio<RegistroAprobacion>(),
    q.has("flujo") ? leer<Comentario>(sb.from("review_comments").select(COLUMNAS.review_comments).eq("assessment_id", d.id).order("created_at"), msg) : vacio<Comentario>(),
    q.has("flujo") ? listarVisitas(sb, d.id) : vacio<Visita>(),
    q.has("tratamiento") ? leer<Indicador>(sb.from("indicators").select(COLUMNAS.indicators).eq("project_id", d.project_id).order("code"), msg) : vacio<Indicador>(),
    q.has("tratamiento")
      ? leer<Seguimiento>(sb.from("followup_reviews").select(COLUMNAS.followup_reviews).eq("project_id", d.project_id)
        .or(`assessment_id.eq.${d.id},assessment_id.is.null`).order("review_date", { ascending: false }), msg)
      : vacio<Seguimiento>(),
    q.has("pestel") || q.has("amenazas")
      ? leer<Fuente>(sb.from("information_sources").select(COLUMNAS.information_sources).eq("project_id", d.project_id), msg)
      : vacio<Fuente>(),
  ]);

  const versionIds = ai.map((x) => x.instrument_version_id);
  const siteIds = sedes.map((s) => s.id);
  const recIds = recomendaciones.map((r) => r.id);
  const escIds = escenarios.map((e) => e.id);

  // Etapa 2: ligas y tablas hijas.
  const [
    versiones, areas, secciones, preguntas, factorFuentesF, amenazaFuentesF, vulnHallazgosF, hallazgoEvidenciasF,
    eficacias, escHallazgosF, escVulnsF, escControlesF, evalControles, tratamientos, tratRecsF, recHallazgosF, acciones, mediciones,
  ] = await Promise.all([
    enLista<{ id: string; version_label: string; instrument_id: string; instruments: { id: string; code: string; name: string } | null }>(
      sb, "instrument_versions", "id, version_label, instrument_id, instruments(id, code, name)", "id", versionIds, msg),
    listarAreas(sb, siteIds),
    q.has("cuestionario") ? enLista<SeccionInstrumento>(sb, "instrument_sections", COLUMNAS.instrument_sections, "instrument_version_id", versionIds, msg) : vacio<SeccionInstrumento>(),
    q.has("cuestionario") ? enLista<Pregunta>(sb, "questions", COLUMNAS.questions, "instrument_version_id", versionIds, msg) : vacio<Pregunta>(),
    enLista<Record<string, unknown>>(sb, "pestel_factor_sources", "pestel_factor_id, source_id, citation_detail", "pestel_factor_id", factores.map((f) => f.id), msg),
    enLista<Record<string, unknown>>(sb, "threat_sources", "threat_id, source_id, citation_detail", "threat_id", amenazas.map((t) => t.id), msg),
    enLista<Record<string, unknown>>(sb, "vulnerability_findings", "vulnerability_id, finding_id", "vulnerability_id", vulnerabilidades.map((v) => v.id), msg),
    enLista<Record<string, unknown>>(sb, "finding_evidence", "finding_id, evidence_id", "finding_id", hallazgos.map((h) => h.id), msg),
    enLista<RevisionEficacia>(sb, "control_effectiveness_reviews", COLUMNAS.control_effectiveness_reviews, "control_id", controles.map((c) => c.id), msg),
    enLista<Record<string, unknown>>(sb, "risk_scenario_findings", "risk_scenario_id, finding_id", "risk_scenario_id", escIds, msg),
    enLista<Record<string, unknown>>(sb, "risk_scenario_vulnerabilities", "risk_scenario_id, vulnerability_id", "risk_scenario_id", escIds, msg),
    enLista<Record<string, unknown>>(sb, "risk_scenario_controls", "risk_scenario_id, control_id", "risk_scenario_id", escIds, msg),
    enLista<{ risk_evaluation_id: string; control_id: string; effectiveness_review_id: string | null }>(
      sb, "risk_evaluation_controls", "risk_evaluation_id, control_id, effectiveness_review_id", "risk_evaluation_id", evaluaciones.map((e) => e.id), msg),
    q.has("tratamiento") ? enLista<Tratamiento>(sb, "treatments", COLUMNAS.treatments, "risk_scenario_id", escIds, msg) : vacio<Tratamiento>(),
    enLista<Record<string, unknown>>(sb, "treatment_recommendations", "treatment_id, recommendation_id", "recommendation_id", recIds, msg),
    enLista<Record<string, unknown>>(sb, "recommendation_findings", "recommendation_id, finding_id", "recommendation_id", recIds, msg),
    enLista<Accion>(sb, "action_items", columnas("action_items", extras), "recommendation_id", recIds, msg),
    enLista<Medicion>(sb, "indicator_measurements", COLUMNAS.indicator_measurements, "indicator_id", indicadores.map((i) => i.id), msg),
  ]);

  const factorFuentes = ligas(factorFuentesF, "pestel_factor_id", "source_id", "citation_detail");
  const amenazaFuentes = ligas(amenazaFuentesF, "threat_id", "source_id", "citation_detail");

  // Etapa 3: evidencias de cierre de acciones y fuentes ligadas que no son del proyecto.
  const [accionEvidenciasF, fuentesExtra] = await Promise.all([
    q.has("tratamiento")
      ? enLista<Record<string, unknown>>(sb, "action_item_evidence", "action_item_id, evidence_id", "action_item_id", acciones.map((a) => a.id), msg)
      : vacio<Record<string, unknown>>(),
    (() => {
      const conocidas = new Set(fuentesProyecto.map((f) => f.id));
      const faltan = unicos([...factorFuentes, ...amenazaFuentes].map((l) => l.b)).filter((id) => !conocidas.has(id));
      return enLista<Fuente>(sb, "information_sources", COLUMNAS.information_sources, "id", faltan, msg);
    })(),
  ]);
  const accionEvidencias = ligas(accionEvidenciasF, "action_item_id", "evidence_id");
  const conocidas = new Set(evidencias.map((e) => e.id));
  const evidenciasCierre = await enLista<Evidencia>(sb, "evidence", COLUMNAS.evidence, "id",
    unicos(accionEvidencias.map((l) => l.b)).filter((id) => !conocidas.has(id)), msg);

  const instrumentos: InstrumentoPublicado[] = versiones
    .filter((v) => v.instruments)
    .map((v) => ({ instrumentId: v.instrument_id, code: v.instruments!.code, name: v.instruments!.name, versionId: v.id, versionLabel: v.version_label }))
    .sort((a, b) => a.code.localeCompare(b.code));

  return {
    diagnostico: d,
    proyecto,
    objeto,
    sede: sedes.find((s) => s.id === d.site_id) ?? null,
    sedes,
    areas,
    instrumentos,
    secciones,
    preguntas,
    respuestas,
    factores,
    fuentes: [...fuentesProyecto, ...fuentesExtra],
    factorFuentes,
    amenazas,
    amenazaFuentes,
    hallazgos,
    vulnerabilidades,
    vulnHallazgos: ligas(vulnHallazgosF, "vulnerability_id", "finding_id"),
    evidencias: [...evidencias, ...evidenciasCierre],
    hallazgoEvidencias: ligas(hallazgoEvidenciasF, "finding_id", "evidence_id"),
    controles,
    eficacias: [...eficacias].sort((a, b) => a.evaluated_at.localeCompare(b.evaluated_at)),
    escenarios,
    escHallazgos: ligas(escHallazgosF, "risk_scenario_id", "finding_id"),
    escVulns: ligas(escVulnsF, "risk_scenario_id", "vulnerability_id"),
    escControles: ligas(escControlesF, "risk_scenario_id", "control_id"),
    evaluaciones,
    evalControles,
    tratamientos,
    recomendaciones,
    tratRecs: ligas(tratRecsF, "treatment_id", "recommendation_id"),
    recHallazgos: ligas(recHallazgosF, "recommendation_id", "finding_id"),
    acciones,
    accionEvidencias,
    indicadores,
    mediciones,
    seguimientos,
    aprobaciones,
    comentarios,
    visitas,
    extras,
  };
}

// ── Cuestionario y visitas ──────────────────────────────────────────────────
/** Guarda la respuesta (una por diagnóstico, pregunta y área). Devuelve el id. */
export async function guardarRespuesta(
  sb: Sb, r: Omit<Respuesta, "id" | "origin" | "review_status"> & { id?: string },
): Promise<string> {
  const msg = "No se pudo guardar la respuesta";
  const fila = {
    answer_value: r.answer_value ?? null,
    answer_numeric: r.answer_numeric ?? null,
    answer_options: r.answer_options ?? null,
    not_applicable: !!r.not_applicable,
    comment: r.comment?.trim() || null,
  };
  let id = r.id ?? null;
  if (!id) {
    let b = sb.from("responses").select("id").eq("assessment_id", r.assessment_id).eq("question_id", r.question_id);
    b = r.area_id ? b.eq("area_id", r.area_id) : b.is("area_id", null);
    id = (await uno<{ id: string }>(b.limit(1), msg))?.id ?? null;
  }
  if (id) {
    await tocar(sb.from("responses").update(fila).eq("id", id).select("id"), msg);
    return id;
  }
  const nuevo = nuevoId();
  await ejecutar(sb.from("responses").insert({
    id: nuevo, assessment_id: r.assessment_id, question_id: r.question_id, area_id: r.area_id ?? null, ...fila,
  }), msg);
  return nuevo;
}

export async function listarVisitas(sb: Sb, assessmentId: string): Promise<Visita[]> {
  return leer<Visita>(sb.from("project_log_entries").select(COLUMNAS.project_log_entries).eq("assessment_id", assessmentId)
    .order("occurred_at", { ascending: false }), "No se pudieron leer las visitas");
}

export async function registrarVisita(
  sb: Sb, v: { project_id: string; assessment_id: string; occurred_at: string; summary: string; details?: string; author_id?: string },
): Promise<void> {
  if (v.summary.trim().length < 3) throw new MdesrError("Escribe un resumen de la visita.");
  // author_id: si no viene, lo pone la base (default auth.uid()), que es lo que exige la RLS.
  await ejecutar(sb.from("project_log_entries").insert({
    project_id: v.project_id, assessment_id: v.assessment_id, entry_type: "visita", occurred_at: v.occurred_at,
    summary: v.summary.trim(), details: v.details?.trim() || null, ...(v.author_id ? { author_id: v.author_id } : {}),
  }), "No se pudo registrar la visita");
}

// ── Contenido del diagnóstico ───────────────────────────────────────────────
export async function guardarFactor(
  sb: Sb, f: Partial<FactorPestel> & Pick<FactorPestel, "assessment_id" | "dimension" | "title" | "description">, extras: Extras15,
): Promise<string> {
  return guardarFila(sb, "pestel_factors", f, "No se pudo guardar el factor PESTEL", extras);
}

export async function registrarFuente(sb: Sb, f: Omit<Fuente, "id">): Promise<string> {
  if (!f.institution?.trim() || !f.document_title?.trim()) throw new MdesrError("Escribe la institución y el título del documento.");
  return guardarFila(sb, "information_sources", f, "No se pudo registrar la fuente");
}

export async function guardarAmenaza(
  sb: Sb, a: Partial<Amenaza> & Pick<Amenaza, "assessment_id" | "name" | "phenomenon">, extras: Extras15,
): Promise<string> {
  return guardarFila(sb, "threats", a, "No se pudo guardar la amenaza", extras);
}

export async function guardarHallazgo(
  sb: Sb, h: Partial<Hallazgo> & Pick<Hallazgo, "assessment_id" | "code" | "title" | "description" | "finding_type">, extras: Extras15,
): Promise<string> {
  if (h.finding_type !== "buena_practica" && !h.severity) throw new MdesrError("Indica el nivel de riesgo del hallazgo.");
  return guardarFila(sb, "findings", h, "No se pudo guardar el hallazgo", extras);
}

export async function guardarVulnerabilidad(
  sb: Sb, v: Partial<Vulnerabilidad> & Pick<Vulnerabilidad, "assessment_id" | "code" | "description" | "vulnerability_type">,
): Promise<string> {
  return guardarFila(sb, "vulnerabilities", v, "No se pudo guardar la vulnerabilidad");
}

export async function guardarControl(
  sb: Sb, c: Partial<Control> & Pick<Control, "assessment_id" | "code" | "name" | "control_nature" | "control_line">,
): Promise<string> {
  return guardarFila(sb, "controls", c, "No se pudo guardar el control");
}

export async function registrarEficacia(sb: Sb, r: Omit<RevisionEficacia, "id" | "evaluated_by" | "evaluated_at">): Promise<string> {
  if ((r.justification ?? "").trim().length < 10) throw new MdesrError("La justificación de la eficacia debe tener al menos 10 letras.");
  return guardarFila(sb, "control_effectiveness_reviews", r, "No se pudo registrar la eficacia del control");
}

export async function guardarEscenario(
  sb: Sb, e: Partial<Escenario> & Pick<Escenario, "assessment_id" | "code" | "title" | "threat_id" | "consequence">,
): Promise<string> {
  return guardarFila(sb, "risk_scenarios", e, "No se pudo guardar el escenario");
}

/** Prioridad 1…n en el orden dado. */
export async function ordenarEscenarios(sb: Sb, idsEnOrden: string[]): Promise<void> {
  for (const [i, id] of idsEnOrden.entries()) {
    await tocar(sb.from("risk_scenarios").update({ priority_rank: i + 1 }).eq("id", id).select("id"), "No se pudo cambiar la prioridad");
  }
}

export interface NuevaEvaluacion {
  risk_scenario_id: string; assessment_id: string; evaluation_type: "inherente" | "residual"; probability: number; impact: number;
  affects_life: boolean; requires_evacuation: boolean; structural_integrity: boolean; legal_compliance: boolean;
  justification: string; sinDatosProbabilidad?: boolean; controles: { control_id: string; effectiveness_review_id?: string | null }[];
}

/** Agrega una evaluación (no se editan). La base calcula el nivel y el escalamiento. */
export async function evaluarRiesgo(sb: Sb, e: NuevaEvaluacion): Promise<EvaluacionRiesgo> {
  const msg = "No se pudo guardar la evaluación";
  const texto = (e.justification ?? "").trim();
  const minimo = minimoJustificacion(e.evaluation_type);
  if (texto.length < minimo) {
    throw new MdesrError(`La justificación debe tener al menos ${minimo} letras (${e.evaluation_type === "inherente" ? "inherente" : "residual"}).`);
  }
  for (const v of [e.probability, e.impact]) {
    if (!Number.isInteger(v) || v < 1 || v > 5) throw new MdesrError("La probabilidad y el impacto van de 1 a 5.");
  }
  const anterior = await uno<{ id: string }>(
    sb.from("risk_evaluations").select("id").eq("risk_scenario_id", e.risk_scenario_id).eq("evaluation_type", e.evaluation_type)
      .eq("is_current", true).limit(1), msg);
  const id = nuevoId();
  const { data, error } = await sb.from("risk_evaluations").insert({
    id, risk_scenario_id: e.risk_scenario_id, assessment_id: e.assessment_id, evaluation_type: e.evaluation_type,
    probability: e.probability, impact: e.impact, affects_life: !!e.affects_life, requires_evacuation: !!e.requires_evacuation,
    structural_integrity: !!e.structural_integrity, legal_compliance: !!e.legal_compliance,
    justification: (e.sinDatosProbabilidad ? PREFIJO_SIN_DATOS_PROBABILIDAD : "") + texto,
    supersedes_id: anterior?.id ?? null,
  }).select(COLUMNAS.risk_evaluations);
  if (error) lanzar(error, msg);
  const fila = (Array.isArray(data) ? data[0] : data) as EvaluacionRiesgo | undefined;
  const controles = unicos(e.controles.map((c) => c.control_id)).map((cid) => ({
    risk_evaluation_id: id, control_id: cid,
    effectiveness_review_id: e.controles.find((c) => c.control_id === cid)?.effectiveness_review_id ?? null,
  }));
  if (controles.length) {
    await ejecutar(sb.from("risk_evaluation_controls").insert(controles),
      "Se guardó la evaluación, pero no se pudieron registrar los controles considerados");
  }
  if (fila) return fila;
  const leida = await uno<EvaluacionRiesgo>(sb.from("risk_evaluations").select(COLUMNAS.risk_evaluations).eq("id", id).limit(1), msg);
  if (!leida) throw new MdesrError("Se guardó la evaluación, pero no se pudo leer el nivel calculado. Actualiza la página.");
  return leida;
}

export async function guardarTratamiento(
  sb: Sb, t: Partial<Tratamiento> & Pick<Tratamiento, "risk_scenario_id" | "strategy" | "description">,
): Promise<string> {
  if (t.strategy === "aceptar" && (t.justification ?? "").trim().length < 10) {
    throw new MdesrError("Para aceptar el riesgo, escribe una justificación de al menos 10 letras.");
  }
  return guardarFila(sb, "treatments", t, "No se pudo guardar el tratamiento");
}

export async function guardarRecomendacion(
  sb: Sb, r: Partial<Recomendacion> & Pick<Recomendacion, "assessment_id" | "code" | "title" | "description" | "solution_line">,
): Promise<string> {
  if (r.service_code && !/^STR-[0-9]{2}(\.[0-9]{1,2})?$/.test(r.service_code.trim())) {
    throw new MdesrError("El código de servicio va como STR-01 o STR-01.2.");
  }
  return guardarFila(sb, "recommendations", r, "No se pudo guardar la recomendación");
}

/** Completada: fecha de término y avance 100 %; en otro estado, sin fecha de término. */
export async function guardarAccion(
  sb: Sb, a: Partial<Accion> & Pick<Accion, "project_id" | "recommendation_id" | "title">, extras: Extras15,
): Promise<string> {
  const datos: Record<string, unknown> = { ...a };
  if (a.status === "completada") {
    datos.completed_at = a.completed_at ?? new Date().toISOString();
    datos.progress_pct = 100;
  } else if (a.status) {
    datos.completed_at = null;
  }
  if (datos.progress_pct != null) {
    const p = Math.round(Number(datos.progress_pct));
    datos.progress_pct = Number.isFinite(p) ? Math.min(100, Math.max(0, p)) : 0;
  }
  return guardarFila(sb, "action_items", datos, "No se pudo guardar la acción", extras);
}

export async function guardarIndicador(sb: Sb, i: Partial<Indicador> & Pick<Indicador, "project_id" | "code" | "name">): Promise<string> {
  return guardarFila(sb, "indicators", i, "No se pudo guardar el indicador");
}

export async function registrarMedicion(sb: Sb, m: Omit<Medicion, "id" | "measured_at">): Promise<string> {
  if (m.period_end < m.period_start) throw new MdesrError("El fin del periodo no puede ser anterior al inicio.");
  return guardarFila(sb, "indicator_measurements", m, "No se pudo registrar la medición");
}

export async function registrarSeguimiento(sb: Sb, s: Omit<Seguimiento, "id" | "reviewed_by" | "created_at">): Promise<string> {
  if (!s.summary?.trim()) throw new MdesrError("Escribe el resumen de la revisión.");
  return guardarFila(sb, "followup_reviews", s, "No se pudo registrar la revisión de seguimiento");
}

export type TablaContenido =
  | "pestel_factors" | "threats" | "findings" | "vulnerabilities" | "controls" | "risk_scenarios" | "treatments"
  | "recommendations" | "action_items" | "indicators";

export async function borrar(sb: Sb, tabla: TablaContenido, id: string): Promise<void> {
  await tocar(sb.from(tabla).delete().eq("id", id).select("id"), "No se pudo borrar");
}

export type TablaLiga =
  | "pestel_factor_sources" | "threat_sources" | "vulnerability_findings" | "finding_evidence" | "response_evidence"
  | "risk_scenario_findings" | "risk_scenario_vulnerabilities" | "risk_scenario_controls" | "risk_scenario_assets"
  | "treatment_recommendations" | "recommendation_findings" | "action_item_evidence";

/** Columnas (a, b y detalle opcional) de cada tabla de liga. */
export const COLUMNAS_LIGA: Record<TablaLiga, [string, string, string?]> = {
  pestel_factor_sources: ["pestel_factor_id", "source_id", "citation_detail"],
  threat_sources: ["threat_id", "source_id", "citation_detail"],
  vulnerability_findings: ["vulnerability_id", "finding_id"],
  finding_evidence: ["finding_id", "evidence_id"],
  response_evidence: ["response_id", "evidence_id"],
  risk_scenario_findings: ["risk_scenario_id", "finding_id"],
  risk_scenario_vulnerabilities: ["risk_scenario_id", "vulnerability_id"],
  risk_scenario_controls: ["risk_scenario_id", "control_id"],
  risk_scenario_assets: ["risk_scenario_id", "asset_id"],
  treatment_recommendations: ["treatment_id", "recommendation_id"],
  recommendation_findings: ["recommendation_id", "finding_id"],
  action_item_evidence: ["action_item_id", "evidence_id"],
};

/** Liga dos registros; si ya estaban ligados, no hace nada. */
export async function ligar(sb: Sb, tabla: TablaLiga, a: string, b: string, detalle?: string): Promise<void> {
  const [ca, cb, cd] = COLUMNAS_LIGA[tabla];
  const fila: Record<string, unknown> = { [ca]: a, [cb]: b };
  if (cd && detalle?.trim()) fila[cd] = detalle.trim();
  const { error } = await sb.from(tabla).insert(fila);
  if (error && error.code !== "23505") lanzar(error, "No se pudo ligar");
}

export async function desligar(sb: Sb, tabla: TablaLiga, a: string, b: string): Promise<void> {
  if (tabla === "action_item_evidence") {
    throw new MdesrError("La evidencia de cierre no se desliga de la acción. Si no corresponde, retira la evidencia.");
  }
  const [ca, cb] = COLUMNAS_LIGA[tabla];
  await tocar(sb.from(tabla).delete().eq(ca, a).eq(cb, b).select(ca), "No se pudo quitar la liga");
}

// ── Evidencias ──────────────────────────────────────────────────────────────
export const BUCKET_EVIDENCIAS = "mdesr-evidencias";

export interface NuevaEvidencia {
  projectId: string; assessmentId: string | null; file: File; evidence_type: Evidencia["evidence_type"];
  description?: string; contains_personal_data: boolean; captured_at?: string | null;
}

async function huella(file: File): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle || typeof file.arrayBuffer !== "function") return null;
    const buf = await subtle.digest("SHA-256", await file.arrayBuffer());
    return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

/** Extensión segura del nombre del archivo (sin punto); vacía si no tiene. */
export const extensionDe = (nombre: string) => {
  const m = /\.([a-z0-9]{1,8})$/i.exec(nombre ?? "");
  return m ? m[1].toLowerCase() : "";
};

/** Registra la evidencia y sube el archivo. Si la subida falla, la fila queda retirada. */
export async function subirEvidencia(sb: Sb, n: NuevaEvidencia): Promise<Evidencia> {
  const msg = "No se pudo registrar la evidencia";
  const id = nuevoId();
  const ext = extensionDe(n.file.name);
  const storage_path = `${n.projectId}/${id}${ext ? `.${ext}` : ""}`;
  const fila = {
    id, project_id: n.projectId, assessment_id: n.assessmentId, storage_path,
    original_filename: n.file.name || null, mime_type: n.file.type || "application/octet-stream",
    size_bytes: n.file.size > 0 ? n.file.size : null, sha256: await huella(n.file), evidence_type: n.evidence_type,
    captured_at: n.captured_at || null, description: n.description?.trim() || null, contains_personal_data: !!n.contains_personal_data,
  };
  await ejecutar(sb.from("evidence").insert(fila), msg);
  const subida = await sb.storage.from(BUCKET_EVIDENCIAS).upload(storage_path, n.file, { contentType: fila.mime_type, upsert: false });
  if (subida.error) {
    await sb.from("evidence").update({
      status: "retirada", description: [fila.description, "No se pudo subir el archivo"].filter(Boolean).join(" · "),
    }).eq("id", id);
    throw new MdesrError(`No se pudo subir el archivo: ${errorMdesr(subida.error as { message?: string }, "error de almacenamiento")}`);
  }
  const leida = await uno<Evidencia>(sb.from("evidence").select(COLUMNAS.evidence).eq("id", id).limit(1), msg).catch(() => null);
  return leida ?? { ...fila, captured_by: "", status: "activa", created_at: new Date().toISOString() };
}

/** URL firmada temporal para ver el archivo (5 minutos por omisión). */
export async function urlEvidencia(sb: Sb, storagePath: string, segundos = 300): Promise<string> {
  const { data, error } = await sb.storage.from(BUCKET_EVIDENCIAS).createSignedUrl(storagePath, segundos);
  if (error || !data?.signedUrl) lanzar(error ?? { code: "" }, "No se pudo abrir el archivo");
  return data.signedUrl;
}

/** La evidencia no se borra: se retira con un motivo. */
export async function retirarEvidencia(sb: Sb, id: string, motivo: string): Promise<void> {
  const msg = "No se pudo retirar la evidencia";
  if (motivo.trim().length < 5) throw new MdesrError("Escribe el motivo (al menos 5 letras).");
  const actual = await uno<{ description: string | null }>(sb.from("evidence").select("description").eq("id", id).limit(1), msg);
  const description = [actual?.description, `Retirada: ${motivo.trim()}`].filter(Boolean).join(" · ");
  await tocar(sb.from("evidence").update({ status: "retirada", description }).eq("id", id).select("id"), msg);
}

// ── Flujo y comentarios ─────────────────────────────────────────────────────
export async function transicion(
  sb: Sb, assessmentId: string, accion: AccionFlujo, comentario?: string, decision?: "favorable" | "con_observaciones",
): Promise<EstadoDiagnostico> {
  const def = ACCIONES_FLUJO.find((a) => a.id === accion);
  const texto = comentario?.trim() || null;
  if (def?.pideComentario && (texto?.length ?? 0) < MINIMO_COMENTARIO) {
    throw new MdesrError(`Escribe un comentario de al menos ${MINIMO_COMENTARIO} letras.`);
  }
  if (def?.pideDecision && !decision) throw new MdesrError("Indica la decisión de la revisión: favorable o con observaciones.");
  const { data, error } = await sb.rpc("mdesr_transition", {
    _assessment: assessmentId, _action: accion, _comments: texto, _decision: decision ?? null,
  });
  if (error) lanzar(error, "No se pudo cambiar el estado del diagnóstico");
  return data as EstadoDiagnostico;
}

export async function comentar(
  sb: Sb, c: { assessment_id: string; subject_revision_no: number; body: string; target_table?: string; target_id?: string },
): Promise<void> {
  if (!c.body.trim()) throw new MdesrError("Escribe el comentario.");
  await ejecutar(sb.from("review_comments").insert({
    id: nuevoId(), assessment_id: c.assessment_id, subject_revision_no: c.subject_revision_no, body: c.body.trim(),
    target_table: c.target_table ?? null, target_id: c.target_id ?? null,
  }), "No se pudo guardar el comentario");
}

export async function atenderComentario(sb: Sb, id: string, status: "atendida" | "descartada", userId?: string): Promise<void> {
  const cambios: Record<string, unknown> = { status, resolved_at: new Date().toISOString() };
  if (userId) cambios.resolved_by = userId;
  await tocar(sb.from("review_comments").update(cambios).eq("id", id).select("id"),
    "No se pudo actualizar el comentario");
}

// ── Vistas globales ─────────────────────────────────────────────────────────
/** Escenarios que la RLS deja ver, con sus evaluaciones vigentes y su diagnóstico. */
export async function cargarRiesgosVisibles(sb: Sb): Promise<FilaMatriz[]> {
  const msg = "No se pudieron leer los riesgos";
  const escenarios = (await leer<Escenario>(sb.from("risk_scenarios").select(COLUMNAS.risk_scenarios), msg))
    .filter((e) => e.review_status !== "descartada");
  if (!escenarios.length) return [];
  const ids = escenarios.map((e) => e.id);
  const [amenazas, evaluaciones, diagnosticos] = await Promise.all([
    enLista<Amenaza>(sb, "threats", COLUMNAS.threats, "id", unicos(escenarios.map((e) => e.threat_id)), msg),
    leer<EvaluacionRiesgo>(sb.from("risk_evaluations").select(COLUMNAS.risk_evaluations).eq("is_current", true).in("risk_scenario_id", ids), msg),
    enLista<{ id: string; code: string; project_id: string }>(sb, "assessments", "id, code, project_id", "id",
      unicos(escenarios.map((e) => e.assessment_id)), msg),
  ]);
  return ordenarMatriz(escenarios.map((escenario): FilaMatriz => {
    const inherente = evaluaciones.find((x) => x.risk_scenario_id === escenario.id && x.evaluation_type === "inherente") ?? null;
    const residual = evaluaciones.find((x) => x.risk_scenario_id === escenario.id && x.evaluation_type === "residual") ?? null;
    const d = diagnosticos.find((x) => x.id === escenario.assessment_id);
    return {
      escenario, amenaza: amenazas.find((t) => t.id === escenario.threat_id) ?? null, hallazgos: [], controles: [],
      inherente, residual, nivel: (residual ?? inherente)?.final_level ?? null, modulo: null,
      diagnostico: d ? { id: d.id, code: d.code, project_id: d.project_id } : undefined,
    };
  }));
}

/** Acciones que la RLS deja ver, con su recomendación. */
export async function cargarAccionesVisibles(sb: Sb): Promise<(Accion & {
  recomendacion: Pick<Recomendacion, "code" | "title" | "term" | "assessment_id"> | null;
})[]> {
  const msg = "No se pudieron leer las acciones";
  const extras = await detectarExtras(sb);
  const acciones = await leer<Accion>(sb.from("action_items").select(columnas("action_items", extras)), msg);
  const recs = await enLista<Pick<Recomendacion, "id" | "code" | "title" | "term" | "assessment_id">>(
    sb, "recommendations", "id, code, title, term, assessment_id", "id", unicos(acciones.map((a) => a.recommendation_id)), msg);
  return acciones.map((a) => {
    const r = recs.find((x) => x.id === a.recommendation_id);
    return { ...a, recomendacion: r ? { code: r.code, title: r.title, term: r.term, assessment_id: r.assessment_id } : null };
  });
}

/** Ruta de un módulo con el diagnóstico elegido. */
export const rutaModulo = (m: "inspecciones" | "riesgos" | "tratamiento", assessmentId?: string): string =>
  `/app/${m}${assessmentId ? `?diagnostico=${encodeURIComponent(assessmentId)}` : ""}`;
