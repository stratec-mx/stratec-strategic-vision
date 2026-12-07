// Proyecto por pasos: los seis pasos del trabajo dentro de cada proyecto,
// su estado (derivado de project_phases, de las omisiones y de los datos que
// ya hay) y sus rutas. Navegación libre: el orden no se impone, solo se avisa.
import type { ClaveOmision, Omisiones } from "@/lib/mdesr/omisiones";

export const PASOS = [
  { id: "datos", n: 1, label: "Datos del proyecto y equipo", corto: "Datos y equipo", fases: [] as number[], omitibles: [] as ClaveOmision[] },
  { id: "inmueble", n: 2, label: "Inmueble y plano", corto: "Inmueble y plano", fases: [1], omitibles: ["inmueble"] as ClaveOmision[] },
  { id: "diagnostico", n: 3, label: "Diagnóstico", corto: "Diagnóstico", fases: [1, 2, 3, 4], omitibles: [] as ClaveOmision[] },
  { id: "riesgos", n: 4, label: "Riesgos", corto: "Riesgos", fases: [5, 6], omitibles: ["riesgos"] as ClaveOmision[] },
  {
    id: "tratamiento", n: 5, label: "Tratamiento y seguimiento", corto: "Tratamiento y seguimiento", fases: [7, 8],
    omitibles: ["tratamiento", "seguimiento"] as ClaveOmision[],
  },
  { id: "informe", n: 6, label: "Informe", corto: "Informe", fases: [] as number[], omitibles: [] as ClaveOmision[] },
] as const;
export type IdPaso = (typeof PASOS)[number]["id"];
export const PASO_INICIAL: IdPaso = "datos";
export const esPaso = (x: string | undefined | null): x is IdPaso => PASOS.some((p) => p.id === x);
export const pasoDe = (id: IdPaso) => PASOS.find((p) => p.id === id)!;

export type EstadoPaso = "completo" | "en_curso" | "pendiente" | "omitido";
export const ETIQUETA_ESTADO_PASO: Record<EstadoPaso, string> = {
  completo: "Completo", en_curso: "En curso", pendiente: "Pendiente", omitido: "Omitido",
};

/** Fase 5 → "riesgos", etc. Qué omisión pone cada fase en "No aplica". */
export const OMISION_DE_FASE: Record<number, ClaveOmision> = { 5: "riesgos", 6: "riesgos", 7: "tratamiento", 8: "seguimiento" };

/** /app/proyectos/:id/:paso?diagnostico=... (el paso 1 no lleva segmento). */
export function rutaPaso(proyectoId: string, paso: IdPaso, diagnosticoId?: string | null, extra?: Record<string, string>): string {
  const q = new URLSearchParams();
  if (diagnosticoId) q.set("diagnostico", diagnosticoId);
  for (const [k, v] of Object.entries(extra ?? {})) q.set(k, v);
  const qs = q.toString();
  return `/app/proyectos/${encodeURIComponent(proyectoId)}${paso === PASO_INICIAL ? "" : `/${paso}`}${qs ? `?${qs}` : ""}`;
}

/** Paso que corresponde a cada módulo viejo del menú (/app/inspecciones, /app/riesgos, /app/tratamiento). */
export const PASO_DE_MODULO: Record<"inspecciones" | "riesgos" | "tratamiento", IdPaso> = {
  inspecciones: "diagnostico", riesgos: "riesgos", tratamiento: "tratamiento",
};

export interface DatosEstado {
  proyecto: { status: string } | null;
  equipo: number;
  /** Estado de cada fase (1 a 8) según project_phases. */
  fases: Record<number, string | undefined>;
  omisiones: Omisiones;
  diagnosticos: number;
  /** Del diagnóstico elegido. */
  escenarios: number;
  inmuebles: number;
  /** Estados de los documentos del proyecto (draft, review, final, delivered). */
  documentos: string[];
}

/**
 * Estado de un grupo de fases: todas completadas o "No aplica" → completo
 * (si todas son "No aplica", omitido); alguna en curso o completada → en
 * curso; si siguen pendientes pero ya hay datos capturados → en curso.
 */
export function estadoFases(estados: (string | undefined)[], hayDatos: boolean): EstadoPaso {
  const conocidas = estados.filter((e): e is string => !!e);
  if (conocidas.length && conocidas.length === estados.length) {
    if (conocidas.every((e) => e === "no_aplica")) return "omitido";
    if (conocidas.every((e) => e === "completada" || e === "no_aplica")) return "completo";
  }
  if (conocidas.some((e) => e === "en_curso" || e === "completada")) return "en_curso";
  return hayDatos ? "en_curso" : "pendiente";
}

/** Estado de los seis pasos. */
export function estadoPasos(d: DatosEstado): Record<IdPaso, EstadoPaso> {
  const f = (ns: number[]) => ns.map((n) => d.fases[n]);
  const o = d.omisiones;

  // Paso 1: sin fase propia. Completo con el proyecto Activo y equipo asignado.
  const datos: EstadoPaso = d.proyecto?.status === "activo" && d.equipo > 0 ? "completo" : d.proyecto ? "en_curso" : "pendiente";

  const inmueble: EstadoPaso = o.inmueble ? "omitido" : estadoFases(f([1]), d.inmuebles > 0);

  const diagnostico: EstadoPaso = d.diagnosticos === 0 ? "pendiente" : estadoFases(f([1, 2, 3, 4]), true);

  const riesgos: EstadoPaso = o.riesgos ? "omitido" : estadoFases(f([5, 6]), d.escenarios > 0);

  let tratamiento: EstadoPaso;
  if (o.tratamiento && o.seguimiento) tratamiento = "omitido";
  else if (o.tratamiento) tratamiento = estadoFases(f([8]), false);
  else if (o.seguimiento) tratamiento = estadoFases(f([7]), false);
  else tratamiento = estadoFases(f([7, 8]), false);

  const informe: EstadoPaso = d.documentos.some((s) => s === "final" || s === "delivered") ? "completo"
    : d.documentos.length ? "en_curso" : "pendiente";

  return { datos, inmueble, diagnostico, riesgos, tratamiento, informe };
}

/** Pasos anteriores al actual que siguen pendientes (para el aviso suave). */
export function pendientesAntes(estados: Record<IdPaso, EstadoPaso>, actual: IdPaso): (typeof PASOS)[number][] {
  const n = pasoDe(actual).n;
  return PASOS.filter((p) => p.n < n && estados[p.id] === "pendiente");
}

/**
 * Liga de regreso a un paso del proyecto (?volver=), solo si apunta a
 * /app/proyectos/... dentro del panel. Devuelve la ruta y el paso, o null.
 */
export function volverAlPaso(volver: string | null | undefined): { ruta: string; paso: (typeof PASOS)[number] } | null {
  if (!volver) return null;
  const m = /^\/app\/proyectos\/[^/?#\\]+(?:\/([a-z]+))?(?:\?[^#]*)?$/.exec(volver);
  if (!m) return null;
  const id = m[1] ?? PASO_INICIAL;
  if (!esPaso(id)) return null;
  return { ruta: volver, paso: pasoDe(id) };
}
