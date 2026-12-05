// Datos técnicos de referencia para cámaras: formatos de sensor, resoluciones y perfiles genéricos.
// Los perfiles son de mercado (sin marca) y sirven de punto de partida; los datos del fabricante mandan.
// Sin dependencias: lo usan simbolos.ts (opciones de la ficha) y camaraOptica.ts (cálculo).

/** Ancho útil del sensor en mm (imagen 16:9 o 4:3 según el formato habitual en CCTV). */
export const SENSORES: Record<string, number> = {
  '1/3"': 4.8,
  '1/2.9"': 5.1,
  '1/2.8"': 5.6,
  '1/2.7"': 5.8,
  '1/2.5"': 6.0,
  '1/1.8"': 7.2,
  '1/1.2"': 10.7,
};
export const SENSOR_POR_OMISION = '1/2.8"';

/** Resoluciones de la ficha y sus píxeles horizontales. */
export const RESOLUCIONES: { etiqueta: string; px: number }[] = [
  { etiqueta: "1 MP", px: 1280 },
  { etiqueta: "2 MP (1080p)", px: 1920 },
  { etiqueta: "3 MP", px: 2304 },
  { etiqueta: "4 MP", px: 2560 },
  { etiqueta: "5 MP", px: 2880 },
  { etiqueta: "6 MP", px: 3072 },
  { etiqueta: "8 MP (4K)", px: 3840 },
  { etiqueta: "12 MP", px: 4000 },
];

export interface PerfilCamara {
  nombre: string;
  ficha: Record<string, string | number | boolean>;
}

const P = (nombre: string, tipo: string, mp: string, mm: number | undefined, ir: number, extra: Record<string, string | number | boolean> = {}): PerfilCamara => ({
  nombre,
  ficha: {
    tipo_camara: tipo,
    megapixeles: mp,
    lente: extra.lente ?? "Fija",
    ...(mm ? { lente_mm: mm } : {}),
    sensor: SENSOR_POR_OMISION,
    vision_nocturna: true,
    alcance_ir_m: ir,
    ...extra,
  },
});

/** Perfiles genéricos frecuentes en el mercado. */
const PERFILES_BASE: PerfilCamara[] = [
  P("Bullet 2 MP · 2.8 mm", "Bullet", "2 MP (1080p)", 2.8, 30),
  P("Bullet 2 MP · 3.6 mm", "Bullet", "2 MP (1080p)", 3.6, 30),
  P("Bullet 4 MP · 2.8 mm", "Bullet", "4 MP", 2.8, 30),
  P("Bullet 4 MP · 4 mm", "Bullet", "4 MP", 4, 40),
  P("Bullet 4 MP · 6 mm", "Bullet", "4 MP", 6, 50),
  P("Bullet 8 MP · 4 mm", "Bullet", "8 MP (4K)", 4, 40),
  P("Bullet 4 MP · 8 mm", "Bullet", "4 MP", 8, 60),
  P("Bullet varifocal 8 MP · 2.8–12 mm", "Bullet", "8 MP (4K)", 2.8, 60, { lente: "Varifocal", lente_mm_max: 12 }),
  P("Bullet varifocal 4 MP · 2.8–12 mm", "Bullet", "4 MP", 2.8, 60, { lente: "Varifocal", lente_mm_max: 12 }),
  P("Domo 2 MP · 2.8 mm", "Domo", "2 MP (1080p)", 2.8, 20),
  P("Domo 4 MP · 2.8 mm", "Domo", "4 MP", 2.8, 30),
  P("Domo varifocal 4 MP · 2.8–12 mm", "Domo", "4 MP", 2.8, 40, { lente: "Varifocal", lente_mm_max: 12 }),
  P("Turret 4 MP · 2.8 mm", "Turret", "4 MP", 2.8, 30),
  P("Turret 8 MP · 2.8 mm", "Turret", "8 MP (4K)", 2.8, 30),
  P("PTZ 4 MP · 25x (4.8–120 mm)", "PTZ (motorizada)", "4 MP", 4.8, 150, { lente: "Varifocal", lente_mm_max: 120 }),
  P("Ojo de pez 12 MP", "Ojo de pez (360°)", "12 MP", undefined, 15),
  P("LPR 2 MP · 8–32 mm", "Bullet", "2 MP (1080p)", 8, 50, { lente: "Varifocal", lente_mm_max: 32, lpr: true }),
];

// ── Catálogo de un proveedor ──
// Los modelos de marca no viven en el código (el repositorio es público): se cargan desde un archivo
// JSON que el consultor guarda en su equipo y quedan en este navegador.

export interface CatalogoCamaras {
  catalogo: string;
  perfiles: PerfilCamara[];
}

const CLAVE_CATALOGO = "stratec.plano.catalogoCamaras.v1";
const MAX_PERFILES = 3000;

/** Perfiles disponibles: los genéricos y, después, los del catálogo cargado. Se actualiza en su lugar. */
export const PERFILES_CAMARA: PerfilCamara[] = [...PERFILES_BASE];
/** Nombres de los perfiles (opciones de la ficha). El mismo arreglo se actualiza al cargar un catálogo. */
export const OPCIONES_PERFIL: string[] = PERFILES_BASE.map((p) => p.nombre);

let catalogoActual: { catalogo: string; modelos: number } | null = null;
let version = 0;
const avisar = new Set<() => void>();

const primitivo = (v: unknown) => typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));

/** Valida un JSON de catálogo. Devuelve el catálogo limpio o un mensaje de error. */
export function validarCatalogo(datos: unknown): CatalogoCamaras | string {
  if (!datos || typeof datos !== "object") return "El archivo no es un catálogo de cámaras.";
  const d = datos as { catalogo?: unknown; perfiles?: unknown };
  if (!Array.isArray(d.perfiles) || d.perfiles.length === 0) return "El archivo no trae modelos de cámara.";
  if (d.perfiles.length > MAX_PERFILES) return `El catálogo trae más de ${MAX_PERFILES} modelos.`;
  const vistos = new Set(PERFILES_BASE.map((p) => p.nombre));
  const perfiles: PerfilCamara[] = [];
  for (const p of d.perfiles as { nombre?: unknown; ficha?: unknown }[]) {
    if (!p || typeof p.nombre !== "string" || !p.nombre.trim() || p.nombre.length > 140 || !p.ficha || typeof p.ficha !== "object") continue;
    const ficha: PerfilCamara["ficha"] = {};
    for (const [k, v] of Object.entries(p.ficha as Record<string, unknown>)) if (/^[a-z_]{1,40}$/.test(k) && primitivo(v)) ficha[k] = v as string | number | boolean;
    const nombre = p.nombre.trim();
    if (vistos.has(nombre) || !ficha.megapixeles) continue;
    vistos.add(nombre);
    perfiles.push({ nombre, ficha });
  }
  if (perfiles.length === 0) return "Ningún modelo del archivo tiene datos técnicos suficientes.";
  const catalogo = typeof d.catalogo === "string" && d.catalogo.trim() ? d.catalogo.trim().slice(0, 80) : "Catálogo de cámaras";
  return { catalogo, perfiles };
}

function aplicar(cat: CatalogoCamaras | null) {
  const lista = cat ? [...PERFILES_BASE, ...cat.perfiles] : PERFILES_BASE;
  PERFILES_CAMARA.splice(0, PERFILES_CAMARA.length, ...lista);
  OPCIONES_PERFIL.splice(0, OPCIONES_PERFIL.length, ...lista.map((p) => p.nombre));
  catalogoActual = cat ? { catalogo: cat.catalogo, modelos: cat.perfiles.length } : null;
  version++;
  avisar.forEach((f) => f());
}

/** Carga un catálogo (ya leído del archivo) y lo guarda en este navegador. */
export function cargarCatalogoCamaras(datos: unknown): { ok: true; catalogo: string; modelos: number } | { ok: false; error: string } {
  const cat = validarCatalogo(datos);
  if (typeof cat === "string") return { ok: false, error: cat };
  try {
    localStorage.setItem(CLAVE_CATALOGO, JSON.stringify(cat));
  } catch {
    /* sin almacenamiento: queda solo en esta sesión */
  }
  aplicar(cat);
  return { ok: true, catalogo: cat.catalogo, modelos: cat.perfiles.length };
}

export function quitarCatalogoCamaras() {
  try {
    localStorage.removeItem(CLAVE_CATALOGO);
  } catch {
    /* nada que borrar */
  }
  aplicar(null);
}

export const catalogoCamarasCargado = () => catalogoActual;
/** Solo los modelos del catálogo cargado (sin los genéricos). */
export const perfilesDelCatalogo = () => PERFILES_CAMARA.slice(PERFILES_BASE.length);
export const PERFILES_GENERICOS: readonly PerfilCamara[] = PERFILES_BASE;
export const versionCatalogo = () => version;
export function suscribirCatalogo(f: () => void) {
  avisar.add(f);
  return () => avisar.delete(f);
}

// Al abrir el panel, recupera el catálogo guardado en este navegador.
try {
  const guardado = typeof localStorage !== "undefined" ? localStorage.getItem(CLAVE_CATALOGO) : null;
  if (guardado) {
    const cat = validarCatalogo(JSON.parse(guardado));
    if (typeof cat !== "string") aplicar(cat);
  }
} catch {
  /* catálogo dañado: se ignora */
}

export const perfilCamara = (nombre: unknown) => PERFILES_CAMARA.find((p) => p.nombre === nombre);
