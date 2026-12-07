// Datos del módulo Inmuebles y plano.
//
// Cada inmueble se guarda en este navegador (localStorage) al instante. Si pertenece a un proyecto
// y la base ya tiene la columna site_plans.drawing (propuesta 14), además se sube a la base
// (sites + site_plans, ver nube.ts) para verlo desde cualquier equipo.

import { destino, type LngLat, type Orientacion } from "./geo";
import { agregarMuro, cambiarEspacio, nivelVacio, nuevoId, type Croquis, type Nivel, type P } from "./croquis";
import type { FotoRef } from "./fotos";
import { ejemploTemixco, elementosTecnologiaBodega } from "./ejemplos";
import { registrarPersonalizados, tipoSimbolo, type DatosCamara, type DatosElemento, type SimboloPersonal, type TipoSimbolo } from "./simbolos";

export const ESTADOS = ["prospecto", "en_curso", "entregado", "suspendido"] as const;
export type EstadoProyecto = (typeof ESTADOS)[number];

export const ESTADO_INFO: Record<EstadoProyecto, { etiqueta: string; color: string }> = {
  prospecto: { etiqueta: "Prospecto", color: "#B7791F" },
  en_curso: { etiqueta: "En curso", color: "#1D4ED8" },
  entregado: { etiqueta: "Entregado", color: "#287A59" },
  suspendido: { etiqueta: "Suspendido", color: "#667085" },
};

export const TIPOS_COLINDANCIA = ["calle", "casa_habitacion", "comercio", "baldio", "industria", "escuela", "area_verde", "otro"] as const;
export type TipoColindancia = (typeof TIPOS_COLINDANCIA)[number];
export const TIPO_COLINDANCIA_ETIQUETA: Record<TipoColindancia, string> = {
  calle: "Calle", casa_habitacion: "Casa habitación", comercio: "Comercio", baldio: "Baldío",
  industria: "Industria", escuela: "Escuela", area_verde: "Área verde", otro: "Otro",
};

/**
 * Lo que dice un documento de una colindancia: solo contra qué da esa cara y lo que hay enseguida.
 * Manda lo que escribió el consultor; si no escribió nada, el tipo; si tampoco, "por precisar".
 */
export const textoColindancia = (c: { tipo?: TipoColindancia; descripcion?: string }): string =>
  c.descripcion?.trim() || (c.tipo ? TIPO_COLINDANCIA_ETIQUETA[c.tipo] : "Por precisar");

/** Origen de la medida (site_plans.measurement_method). */
export type MetodoMedicion = "gps_campo" | "levantamiento_campo" | "plano_cliente";
export const METODO_ETIQUETA: Record<MetodoMedicion, string> = {
  gps_campo: "Recorrido GPS en campo",
  levantamiento_campo: "Vértices colocados en campo",
  plano_cliente: "Plano del cliente",
};

export interface VerticePredio {
  lng: number;
  lat: number;
  /** Precisión que reportó el GPS, en metros (solo si el vértice salió del GPS). */
  precision?: number;
  origen: "gps" | "manual";
}

export interface Colindancia {
  orientacion?: Orientacion; // vacío = la calculada por el sistema
  tipo?: TipoColindancia;
  descripcion?: string;
  /** Este lado va junto con el anterior: comparten orientación y "colinda con" (se captura una sola vez). */
  unidaAnterior?: boolean;
}

/** Varios lados seguidos que dan al mismo lugar (p. ej. una calle con quiebres) y se describen una vez. */
export interface GrupoColindancia {
  /** Lados del grupo, en orden (base 0). */
  indices: number[];
  /** Lado que guarda los datos del grupo (el primero). */
  cabeza: number;
  orientacion: Orientacion;
  colindancia: Colindancia;
}

type LadoBasico = { indice: number; orientacion: Orientacion };

/** Agrupa los lados: cada lado marcado "unido al anterior" se suma al grupo del lado previo. */
export function gruposColindancias(ls: LadoBasico[], cols: Colindancia[]): GrupoColindancia[] {
  const grupos: GrupoColindancia[] = [];
  for (const l of ls) {
    const c = cols[l.indice] ?? {};
    const g = grupos[grupos.length - 1];
    if (c.unidaAnterior && g) {
      g.indices.push(l.indice);
      continue;
    }
    grupos.push({ indices: [l.indice], cabeza: l.indice, orientacion: c.orientacion ?? l.orientacion, colindancia: c });
  }
  return grupos;
}

/** "Lado 3" o "Lados 1 a 6". */
export const etiquetaLados = (indices: number[]) =>
  indices.length === 1
    ? `Lado ${indices[0] + 1}`
    : `Lados ${indices[0] + 1} ${indices.length === 2 ? "y" : "a"} ${indices[indices.length - 1] + 1}`;
/** "L3" o "L1–L6" (tablas). */
export const etiquetaLadosCorta = (indices: number[]) =>
  indices.length === 1 ? `L${indices[0] + 1}` : `L${indices[0] + 1}–L${indices[indices.length - 1] + 1}`;

/**
 * Caras del predio, como en las escrituras: cada lado va a la cara hacia la que apunta (rosa de los vientos),
 * aunque el predio tenga cortes o quiebres. Norte 315°–45°, Oriente 45°–135°, Sur 135°–225°, Poniente 225°–315°.
 */
export const CARAS = ["norte", "sur", "oriente", "poniente"] as const;
export type Cara = (typeof CARAS)[number];
export const CARA_ETIQUETA: Record<Cara, string> = { norte: "Norte", sur: "Sur", oriente: "Oriente", poniente: "Poniente" };
export const CARA_CORTA: Record<Cara, string> = { norte: "N", sur: "S", oriente: "O", poniente: "P" };

export function caraDeRumbo(r: number): Cara {
  const g = ((r % 360) + 360) % 360;
  return g >= 315 || g < 45 ? "norte" : g < 135 ? "oriente" : g < 225 ? "sur" : "poniente";
}
const RUMBO_ORIENTACION: Record<Orientacion, number> = { norte: 0, noreste: 45, oriente: 90, sureste: 135, sur: 180, suroeste: 225, poniente: 270, noroeste: 315 };

export interface CaraColindancia {
  cara: Cara;
  /** Lados del predio que dan a esta cara (base 0, en orden). */
  indices: number[];
  /** Suma de los largos de esos lados, en metros (0 si no se conocen). */
  largo: number;
  colindancia: { tipo?: TipoColindancia; descripcion?: string };
}

/** "L1–L3" o "L1–L2, L5" (lados de una cara, que pueden no ir seguidos). */
export function etiquetaLadosLista(indices: number[]): string {
  const orden = [...indices].sort((a, b) => a - b);
  const tramos: string[] = [];
  for (let i = 0; i < orden.length; ) {
    let j = i;
    while (j + 1 < orden.length && orden[j + 1] === orden[j] + 1) j++;
    tramos.push(j === i ? `L${orden[i] + 1}` : `L${orden[i] + 1}–L${orden[j] + 1}`);
    i = j + 1;
  }
  return tramos.join(", ");
}

/** "A", "A y B", "A, B y C". */
const enumerar = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/**
 * Colindancias por cara: máximo 4 renglones (Norte, Sur, Oriente, Poniente), solo las caras que tienen lados.
 * Cada lado va a la cara de su orientación (la corregida a mano si la tiene; si iba unido a otro lado, la del grupo).
 * Lo capturado por cara manda; si no hay, se juntan sin repetir los colindantes que tenían sus lados.
 */
export function carasColindancias(
  ls: { indice: number; rumboExterior: number; orientacion: Orientacion; largo?: number }[],
  cols: Colindancia[],
  porCara?: Inmueble["colindanciasCara"],
): CaraColindancia[] {
  const caraDe = new Map<number, Cara>();
  const datosDe = new Map<number, Colindancia>();
  for (const g of gruposColindancias(ls, cols)) {
    const manual = g.colindancia.orientacion;
    for (const i of g.indices) {
      const l = ls.find((x) => x.indice === i)!;
      caraDe.set(i, caraDeRumbo(manual ? RUMBO_ORIENTACION[manual] : l.rumboExterior));
      datosDe.set(i, g.colindancia);
    }
  }
  return CARAS.flatMap((cara) => {
    const delaCara = ls.filter((l) => caraDe.get(l.indice) === cara);
    if (!delaCara.length) return [];
    const indices = delaCara.map((l) => l.indice);
    const largo = delaCara.reduce((s, l) => s + (l.largo ?? 0), 0);
    const propia = porCara?.[cara];
    if (tieneDatos(propia)) return [{ cara, indices, largo, colindancia: { tipo: propia!.tipo, descripcion: propia!.descripcion } }];
    // Datos de antes, por lado: se juntan sin repetir.
    const conDatos = indices.map((i) => datosDe.get(i)).filter((c): c is Colindancia => tieneDatos(c));
    const textos: string[] = [];
    for (const c of conDatos) {
      const t = textoColindancia(c).trim().replace(/\.$/, "");
      if (!textos.some((x) => x.toLowerCase() === t.toLowerCase())) textos.push(t);
    }
    const tipos = [...new Set(conDatos.map((c) => c.tipo).filter(Boolean))];
    const soloTipo = textos.length === 1 && !conDatos.some((c) => c.descripcion?.trim());
    const colindancia: CaraColindancia["colindancia"] = !textos.length
      ? {}
      : soloTipo
        ? { tipo: conDatos[0].tipo }
        : { ...(tipos.length === 1 ? { tipo: tipos[0] } : {}), descripcion: enumerar(textos) };
    return [{ cara, indices, largo, colindancia }];
  });
}

const tieneDatos = (c: Colindancia | undefined) => !!(c?.tipo || c?.descripcion?.trim());

/**
 * Une los lados seguidos que dan hacia la misma orientación. Si el primero del grupo no tiene datos,
 * toma los del primer lado del grupo que sí tenga.
 */
export function unirMismaOrientacion(ls: LadoBasico[], cols: Colindancia[]): Colindancia[] {
  const res: Colindancia[] = ls.map((l) => ({ ...(cols[l.indice] ?? {}) }));
  let cabeza = -1;
  let oriCabeza: Orientacion | undefined;
  for (const l of ls) {
    const c = res[l.indice];
    const ori = c.orientacion ?? l.orientacion;
    if (cabeza >= 0 && ori === oriCabeza) {
      c.unidaAnterior = true;
      if (!tieneDatos(res[cabeza]) && tieneDatos(c)) res[cabeza] = { ...res[cabeza], tipo: c.tipo, descripcion: c.descripcion };
    } else {
      delete c.unidaAnterior;
      cabeza = l.indice;
      oriCabeza = ori;
    }
  }
  return res;
}


export interface ElementoMapa extends DatosElemento {
  id: string;
  tipo: TipoSimbolo;
  lng: number;
  lat: number;
  camara?: DatosCamara;
}

export const SEVERIDADES = ["baja", "media", "alta", "critica"] as const;
export type Severidad = (typeof SEVERIDADES)[number];
export const SEVERIDAD_INFO: Record<Severidad, { etiqueta: string; color: string }> = {
  baja: { etiqueta: "Bajo", color: "#287A59" },
  media: { etiqueta: "Medio", color: "#B7791F" },
  alta: { etiqueta: "Alto", color: "#C2410C" },
  critica: { etiqueta: "Crítico", color: "#B42318" },
};

/**
 * Hallazgo capturado en campo (Documento 04 F-09 y §13 D-P7): rápido (foto, título y ubicación);
 * se completa después en cualquier equipo. Queda "propuesta" hasta que el elaborador lo revisa.
 */
export interface Hallazgo {
  id: string;
  titulo: string;
  fecha: string;
  /** Elemento del mapa o del croquis al que se liga (puede haber varios hallazgos por elemento). */
  elementoId?: string;
  lng?: number;
  lat?: number;
  fotos: FotoRef[];
  estado: "propuesta" | "revisado";
  severidad?: Severidad;
  descripcion?: string;
}

export interface RutaMapa {
  id: string;
  coords: LngLat[];
}

export interface Inmueble {
  id: string;
  nombre: string;
  municipio: string;
  estado: EstadoProyecto;
  /** Cliente existente de la tabla clients (solo lectura). */
  clienteId?: string;
  clienteNombre?: string;
  /** Proyecto del panel (tabla projects) al que pertenece. Un proyecto puede tener varios inmuebles. */
  proyectoId?: string;
  proyectoNombre?: string;
  /** Copia en la base: sitio y plano, y la fecha de `actualizado` que se subió. */
  nube?: { sitioId: string; planoId: string; subido: string };
  ubicacion?: { lng: number; lat: number; precision?: number; fecha: string };
  perimetro: VerticePredio[];
  metodo: MetodoMedicion;
  colindancias: Colindancia[];
  /**
   * Colindancia capturada por cara del predio (norte, sur, oriente, poniente). Si una cara no tiene,
   * se arma con lo capturado en sus lados (`colindancias`, datos de antes).
   */
  colindanciasCara?: Partial<Record<Cara, { tipo?: TipoColindancia; descripcion?: string }>>;
  elementos: ElementoMapa[];
  rutas: RutaMapa[];
  croquis: Croquis;
  hallazgos?: Hallazgo[];
  actualizado: string;
}

export interface Datos {
  version: 1;
  inmuebles: Inmueble[];
  /** Elementos que creó el usuario. */
  catalogo?: SimboloPersonal[];
  /** Ya se agregó una vez el ejemplo del ayuntamiento (si el usuario lo borra, no vuelve). */
  ejemploTemixco?: boolean;
}

// La clave conserva su nombre original para no perder lo ya capturado.
const CLAVE = "stratec.plano.prototipo.v1";

// ───────────────────────── Inmuebles de ejemplo (ficticios) ─────────────────────────

const ahora = () => new Date().toISOString();

function rect(o: LngLat, ancho: number, fondo: number, giro = 0): VerticePredio[] {
  const a = o;
  const b = destino(a, ancho, 90 + giro);
  const c = destino(b, fondo, giro);
  const d = destino(a, fondo, giro);
  return [a, b, c, d].map(([lng, lat]) => ({ lng, lat, origen: "manual" as const }));
}

function croquisDemo(): Croquis {
  // Planta baja de una bodega ficticia de 24 × 14 m con oficinas al frente.
  let pb: Nivel = nivelVacio("Planta baja", 0, 4);
  const pts: P[] = [{ x: 3, y: 3 }, { x: 27, y: 3 }, { x: 27, y: 17 }, { x: 3, y: 17 }];
  for (let i = 0; i < 4; i++) pb = agregarMuro(pb, pts[i], pts[(i + 1) % 4]);
  pb = agregarMuro(pb, { x: 3, y: 8 }, { x: 15, y: 8 });
  pb = agregarMuro(pb, { x: 15, y: 3 }, { x: 15, y: 8 });
  pb = agregarMuro(pb, { x: 9, y: 3 }, { x: 9, y: 8 });
  const nombres: [number, string, Nivel["espacios"][number]["tipo"]][] = [];
  for (const e of pb.espacios) {
    const vs = e.vertices.map((id) => pb.vertices.find((v) => v.id === id)!);
    const xs = vs.map((v) => v.x);
    const max = Math.max(...xs);
    const min = Math.min(...xs);
    if (max <= 9.01) nombres.push([0, "Recepción", "lobby"]);
    else if (max <= 15.01 && min >= 8.99) nombres.push([0, "Oficina administrativa", "oficina"]);
    else nombres.push([0, "Nave de almacén", "bodega"]);
  }
  pb.espacios.forEach((e, i) => (pb = cambiarEspacio(pb, e.id, { nombre: nombres[i][1], tipo: nombres[i][2] })));
  return { niveles: [pb] };
}

/** Inmuebles ficticios para probar el módulo; solo se cargan si el usuario los pide. */
export function datosIniciales(): Datos {
  const bodega: Inmueble = {
    id: nuevoId("i"),
    nombre: "Bodega de prueba (ficticia)",
    municipio: "Jiutepec",
    estado: "en_curso",
    clienteNombre: "Cliente ficticio",
    ubicacion: { lng: -99.1905, lat: 18.8935, fecha: ahora() },
    perimetro: rect([-99.19066, 18.89335], 30, 20, 0),
    metodo: "levantamiento_campo",
    colindancias: [{ tipo: "calle", descripcion: "Calle de acceso" }, {}, {}, {}],
    elementos: elementosTecnologiaBodega([-99.19066, 18.89335]),
    rutas: [],
    croquis: croquisDemo(),
    actualizado: ahora(),
  };
  const otro = (nombre: string, municipio: string, estado: EstadoProyecto, lng: number, lat: number): Inmueble => ({
    id: nuevoId("i"), nombre, municipio, estado, clienteNombre: "Cliente ficticio",
    ubicacion: { lng, lat, fecha: ahora() }, perimetro: [], metodo: "levantamiento_campo",
    colindancias: [], elementos: [], rutas: [], croquis: { niveles: [nivelVacio("Planta baja")] }, actualizado: ahora(),
  });
  return {
    version: 1,
    ejemploTemixco: true,
    inmuebles: [
      ejemploTemixco(),
      bodega,
      otro("Oficinas de prueba (ficticias)", "Cuernavaca", "entregado", -99.2342, 18.9214),
      otro("Escuela de prueba (ficticia)", "Cuautla", "prospecto", -98.9535, 18.8121),
      otro("Salón de eventos de prueba (ficticio)", "Temixco", "en_curso", -99.2295, 18.8547),
    ],
  };
}

/** Lo que tiene quien entra por primera vez: ningún inmueble. */
export const datosVacios = (): Datos => ({ version: 1, ejemploTemixco: true, inmuebles: [] });

export function nuevoInmueble(centro: LngLat, proyecto?: { id: string; nombre: string; clienteId?: string; clienteNombre?: string }): Inmueble {
  return {
    ...(proyecto ? { proyectoId: proyecto.id, proyectoNombre: proyecto.nombre, clienteId: proyecto.clienteId, clienteNombre: proyecto.clienteNombre } : {}),
    id: nuevoId("i"), nombre: "Inmueble nuevo", municipio: "", estado: "prospecto",
    ubicacion: { lng: centro[0], lat: centro[1], fecha: ahora() }, perimetro: [], metodo: "levantamiento_campo",
    colindancias: [], elementos: [], rutas: [], croquis: { niveles: [nivelVacio("Planta baja")] }, actualizado: ahora(),
  };
}

/** Punto que representa al inmueble en la cartera: el centro del predio o su ubicación. */
export const puntoInmueble = (inm: Inmueble): LngLat | null => {
  if (inm.perimetro.length >= 3) {
    const n = inm.perimetro.length;
    return [inm.perimetro.reduce((s, v) => s + v.lng, 0) / n, inm.perimetro.reduce((s, v) => s + v.lat, 0) / n];
  }
  return inm.ubicacion ? [inm.ubicacion.lng, inm.ubicacion.lat] : null;
};

// ───────────────────────── Guardado en el navegador ─────────────────────────

/**
 * Pone al día lo guardado por versiones anteriores del prototipo: los códigos `salida` y `alarma`
 * pasan a `salida_emergencia` y `alarma_emergencia` (D-P5); se descartan los símbolos que ya no existen.
 */
export function normalizarDatos(d: Datos): Datos {
  return {
    ...d,
    inmuebles: d.inmuebles.map((i) => ({
      ...i,
      elementos: (i.elementos ?? []).flatMap((e) => {
        const tipo = tipoSimbolo(e.tipo);
        return tipo ? [{ ...e, tipo }] : [];
      }),
      croquis: {
        ...i.croquis,
        niveles: (i.croquis?.niveles ?? []).map((n) => ({
          ...n,
          simbolos: (n.simbolos ?? []).flatMap((s) => {
            const tipo = tipoSimbolo(s.tipo);
            return tipo ? [{ ...s, tipo }] : [];
          }),
        })),
      },
    })),
  };
}

export function cargar(): Datos {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (crudo) {
      const d = JSON.parse(crudo) as Datos;
      if (d && d.version === 1 && Array.isArray(d.inmuebles)) {
        registrarPersonalizados(d.catalogo ?? []);
        return normalizarDatos(d);
      }
    }
  } catch {
    /* almacenamiento bloqueado o dañado: se empieza de nuevo */
  }
  return datosVacios();
}

export function guardar(d: Datos): boolean {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

export function borrarTodo(): Datos {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    /* sin acceso */
  }
  return datosIniciales();
}
