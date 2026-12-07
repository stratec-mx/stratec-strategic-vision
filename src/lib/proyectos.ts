// Proyectos de M-DESR (tablas del script 10; ayudas del 13 y del 16).
// Etapa = projects.current_phase (catálogo C-01) y projects.status.
// Avance = fases completadas o que no aplican, entre 8 (project_phases).
// Los permisos repiten la RLS del 10 para mostrar u ocultar botones; quien
// decide es la base.
import type { Capability } from "@/lib/capabilities";

export const FASES = [
  "Caracterización",
  "Análisis contextual",
  "Diagnóstico situacional",
  "Identificación",
  "Análisis y valoración",
  "Priorización",
  "Diseño estratégico",
  "Seguimiento",
] as const;
export const nombreFase = (n: number) => FASES[n - 1] ?? `Fase ${n}`;

export const ESTADOS = [
  { id: "propuesta", label: "Propuesta" },
  { id: "activo", label: "Activo" },
  { id: "suspendido", label: "Suspendido" },
  { id: "cerrado", label: "Cerrado" },
  { id: "cancelado", label: "Cancelado" },
] as const;
export type EstadoProyecto = (typeof ESTADOS)[number]["id"];
export const etiquetaEstado = (s: string) => ESTADOS.find((e) => e.id === s)?.label ?? s;
export const ESTADOS_ABIERTOS: readonly string[] = ["propuesta", "activo", "suspendido"];

export const MODULOS_SECTOR = [
  { id: "residencial", label: "Residencial" },
  { id: "empresarial_institucional", label: "Empresarial e institucional" },
  { id: "eventos_masivos", label: "Eventos masivos" },
  { id: "instalaciones_estrategicas", label: "Instalaciones estratégicas" },
] as const;
export const etiquetaSector = (s: string) => MODULOS_SECTOR.find((m) => m.id === s)?.label ?? s;

export const ESTADOS_FASE = [
  { id: "pendiente", label: "Pendiente" },
  { id: "en_curso", label: "En curso" },
  { id: "completada", label: "Completada" },
  { id: "no_aplica", label: "No aplica" },
] as const;
export type EstadoFase = (typeof ESTADOS_FASE)[number]["id"];
export const etiquetaEstadoFase = (s: string) => ESTADOS_FASE.find((e) => e.id === s)?.label ?? s;

export const FUNCIONES = [
  { id: "consultor_validador", label: "Consultor validador" },
  { id: "elaborador", label: "Elaborador" },
  { id: "revisor", label: "Revisor" },
  { id: "apoyo_campo", label: "Apoyo de campo" },
  { id: "observador", label: "Observador" },
] as const;
export type FuncionProyecto = (typeof FUNCIONES)[number]["id"];
export const etiquetaFuncion = (f: string) => FUNCIONES.find((x) => x.id === f)?.label ?? f;

export type Proyecto = {
  id: string;
  code: string;
  name: string;
  client_id: string;
  sector_module: string;
  objective: string | null;
  scope: string | null;
  status: string;
  current_phase: number;
  requires_independence: boolean;
  start_date: string | null;
  target_end_date: string | null;
  closed_at: string | null;
  owner_id: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
};
export const COLUMNAS_PROYECTO =
  "id, code, name, client_id, sector_module, objective, scope, status, current_phase, requires_independence, start_date, target_end_date, closed_at, owner_id, is_demo, created_at, updated_at";

export type Fase = {
  project_id: string; phase: number; status: string; started_at: string | null; completed_at: string | null;
  completed_by: string | null; notes: string | null;
  /** Responsable de la fase (script 16). Sin el 16 no viene. */
  assigned_to?: string | null;
};
export const COLUMNAS_FASE = "project_id, phase, status, started_at, completed_at, completed_by, notes";
/** Con el script 16 se lee también el responsable de cada fase. */
export const COLUMNAS_FASE_16 = `${COLUMNAS_FASE}, assigned_to`;

/** Proyecto cuyo cliente no llega en la vista mdesr_project_overview (no debería pasar). */
export const CLIENTE_NO_VISIBLE = "Cliente no visible";
export type Miembro = {
  id: string; project_id: string; user_id: string; project_function: string;
  assigned_at: string; reason: string | null;
};

/** Porcentaje de avance: fases completadas o que no aplican, entre 8. Sin fases, 0. */
export function avance(fases: Pick<Fase, "status">[]): number {
  if (!fases.length) return 0;
  const hechas = fases.filter((f) => f.status === "completada" || f.status === "no_aplica").length;
  return Math.round((hechas / FASES.length) * 100);
}

/** Fecha de hoy (YYYY-MM-DD) en Cuernavaca. */
export const hoyMx = (ahora = new Date()) =>
  ahora.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

/** Entrega vencida: tiene fecha, ya pasó y el proyecto sigue abierto. */
export const entregaVencida = (p: Pick<Proyecto, "target_end_date" | "status">, hoy = hoyMx()) =>
  !!p.target_end_date && ESTADOS_ABIERTOS.includes(p.status) && p.target_end_date < hoy;

/** "12 dic 2026" a partir de YYYY-MM-DD, sin que la zona horaria la mueva un día. */
export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return "—";
  return new Date(Date.UTC(a, m - 1, d)).toLocaleDateString("es-MX", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

/** "12 dic 2026" de un momento (timestamptz), con el día de Cuernavaca. */
export function fechaDeMomento(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", year: "numeric" });
}

/** Folio sugerido PRY-AAAA-NNN con los folios que uno ve (si falta el script 13). */
export function folioSugerido(codigos: string[], anio = Number(hoyMx().slice(0, 4))): string {
  const prefijo = `PRY-${anio}-`;
  const max = codigos
    .filter((c) => c.startsWith(prefijo))
    .map((c) => Number(c.slice(prefijo.length)))
    .filter((n) => Number.isInteger(n))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefijo}${String(max + 1).padStart(3, "0")}`;
}

export type Filtros = { texto: string; estado: "abiertos" | "todos" | EstadoProyecto; demo: boolean };
export const FILTROS_INICIALES: Filtros = { texto: "", estado: "abiertos", demo: false };

/** Filtra por estado, demostración y texto (folio, nombre o cliente). */
export function filtrar<T extends Proyecto & { cliente: string }>(filas: T[], f: Filtros): T[] {
  const t = f.texto.trim().toLocaleLowerCase("es");
  return filas.filter((p) => {
    if (!f.demo && p.is_demo) return false;
    if (f.estado === "abiertos" && !ESTADOS_ABIERTOS.includes(p.status)) return false;
    if (f.estado !== "abiertos" && f.estado !== "todos" && p.status !== f.estado) return false;
    if (!t) return true;
    return [p.code, p.name, p.cliente].some((x) => x.toLocaleLowerCase("es").includes(t));
  });
}

// ── Permisos (espejo de la RLS del 10, del 13 y del 16) ─────────────────────
export type Sesion = { roles: readonly string[]; hasCapability: (c: Capability) => boolean };

/** Alta: Administrador o Consultor ("mdesr alta" en projects). */
export const puedeCrear = (s: Sesion) => s.roles.includes("admin") || s.roles.includes("consultant");

/** Editar datos del proyecto: admin o el consultor validador del proyecto ("mdesr editar"). */
export const puedeEditar = (s: Sesion, funciones: readonly string[]) =>
  s.roles.includes("admin") || funciones.includes("consultor_validador");

/**
 * Marcar fases (y, con el 16, elegir su responsable): elaborador o consultor
 * validador del proyecto; el admin con el script 13 (o el 16); el Consultor
 * con el 16 en los proyectos que la RLS le deja ver (mdesr_can_manage_phases:
 * los de sus clientes asignados, o todos mientras sea el único Consultor).
 * Solo se evalúa para proyectos ya visibles, así que no hace falta repetir
 * aquí la regla de asignación.
 */
export const puedeMarcarFases = (s: Sesion, funciones: readonly string[], hay13: boolean, hay16 = false) =>
  funciones.includes("elaborador") || funciones.includes("consultor_validador")
  || ((hay13 || hay16) && s.roles.includes("admin"))
  || (hay16 && s.roles.includes("consultant"));

/** Ve todos los proyectos sin excepción: solo el Administrador. */
export const veTodosLosProyectos = (s: Sesion) => s.roles.includes("admin");

/**
 * Elige como responsable de fase a cualquier persona con rol: admin siempre;
 * el Consultor con el 16 (mdesr_project_people le da a todos).
 */
export const eligeCualquierResponsable = (s: Sesion, hay16: boolean) =>
  s.roles.includes("admin") || (hay16 && s.roles.includes("consultant"));

/** Qué proyectos ve cada quien, para el encabezado de Proyectos (espejo de la RLS). */
export const alcanceProyectos = (s: Sesion, hay16: boolean) =>
  veTodosLosProyectos(s)
    ? "Ves todos los proyectos."
    : hay16 && s.roles.includes("consultant")
      ? "Ves los proyectos de los clientes que te asignó el Administrador y aquellos en los que participas (mientras seas el único Consultor, todos)."
      : "Solo ves los proyectos a los que estás asignado (el Administrador ve todos).";

/**
 * Leer el contenido del proyecto y escribir en su bitácora (mdesr_can_read):
 * miembros y admin; con el 16 también el Consultor en los proyectos de sus
 * clientes asignados (o todos, mientras sea el único). Como solo se evalúa
 * con proyectos que la RLS ya dejó ver, basta con el rol.
 */
export const puedeLeerContenido = (s: Sesion, funciones: readonly string[], hay16 = false) =>
  s.roles.includes("admin") || funciones.length > 0 || (hay16 && s.roles.includes("consultant"));

/** Asignar y dar de baja personas, y cambiar el responsable: facultad admin.reassign_clients_projects. */
export const puedeAsignar = (s: Sesion) => s.hasCapability("admin.reassign_clients_projects");

/** Funciones activas de una persona en un proyecto. */
export const funcionesDe = (miembros: Miembro[], proyecto: string, usuario: string | undefined) =>
  usuario ? miembros.filter((m) => m.project_id === proyecto && m.user_id === usuario).map((m) => m.project_function) : [];

// ── Validación del formulario ───────────────────────────────────────────────
export type Formulario = {
  code: string; name: string; client_id: string; sector_module: string; status: string;
  current_phase: number; start_date: string; target_end_date: string; objective: string; scope: string;
  owner_id: string | null; requires_independence: boolean; is_demo: boolean;
};

export function validar(f: Formulario): string | null {
  if (!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(f.code.trim())) return "El folio debe tener entre 3 y 30 letras mayúsculas, números o guiones (por ejemplo PRY-2026-001).";
  if (f.name.trim().length < 3) return "Escribe el nombre del proyecto (al menos 3 letras).";
  if (!f.client_id) return "Elige el cliente.";
  if (!MODULOS_SECTOR.some((m) => m.id === f.sector_module)) return "Elige el módulo sectorial.";
  if (!ESTADOS.some((e) => e.id === f.status)) return "Elige el estado.";
  if (!(f.current_phase >= 1 && f.current_phase <= 8)) return "La fase actual va de 1 a 8.";
  if (f.start_date && f.target_end_date && f.target_end_date < f.start_date) return "La fecha de entrega no puede ser anterior al inicio.";
  return null;
}

/** Fila para insert/update: vacíos a null y textos recortados. */
export const aFila = (f: Formulario) => ({
  code: f.code.trim(),
  name: f.name.trim(),
  client_id: f.client_id,
  sector_module: f.sector_module,
  status: f.status,
  current_phase: f.current_phase,
  start_date: f.start_date || null,
  target_end_date: f.target_end_date || null,
  objective: f.objective.trim() || null,
  scope: f.scope.trim() || null,
  owner_id: f.owner_id,
  requires_independence: f.requires_independence,
  is_demo: f.is_demo,
});

/** Personas para elegir, ordenadas por nombre, a partir del mapa id → nombre. */
export const personasDe = (nombres: Record<string, string>) =>
  Object.entries(nombres)
    .map(([id, nombre]) => ({ id, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

/** Error de "esa columna no existe" (p. ej. assigned_to sin el script 16). */
export const faltaColumna = (e: { code?: string } | null | undefined) =>
  !!e && ["42703", "PGRST204"].includes(e.code ?? "");

/** Errores de "falta la función o la tabla" (script sin aplicar). */
export const faltaObjeto = (e: { code?: string } | null | undefined) =>
  !!e && ["42P01", "PGRST205", "42883", "PGRST202"].includes(e.code ?? "");

export const MENSAJE_FALTA_10 =
  "Falta ejecutar supabase/setup/propuestas/10-m-desr-modelo.sql en esta base: las tablas de proyectos todavía no existen.";

/** Mensaje claro para los errores que manda la base en este módulo. */
export function errorProyecto(e: { code?: string; message?: string } | null | undefined, porDefecto: string): string {
  if (!e) return porDefecto;
  const m = e.message ?? "";
  if (e.code === "23505") return "Ya existe un proyecto con ese folio. Usa otro.";
  if (e.code === "42501" || /row-level security|permission denied/i.test(m)) return "Tu usuario no tiene permiso para este cambio en este proyecto.";
  if (/responsable de la fase debe estar asignado/i.test(m)) return "El responsable de la fase debe estar asignado al proyecto.";
  if (/responsable de la fase/i.test(m)) return "El responsable de la fase debe ser una persona con rol en el panel.";
  if (/facultad que requiere/i.test(m)) return "Esa persona no tiene la facultad que pide esa función (ver Usuarios → Facultades).";
  if (/admin\.reassign_clients_projects/.test(m)) return "Se requiere la facultad de reasignar clientes y proyectos.";
  if (/Escribe el motivo/i.test(m)) return "Escribe el motivo (al menos 5 letras).";
  if (/no_aplica|notes/i.test(m) || e.code === "23514") return "Revisa los datos: si una fase no aplica, escribe por qué.";
  if (faltaObjeto(e)) return MENSAJE_FALTA_10;
  return `${porDefecto} (${e.code || "error"})`;
}
