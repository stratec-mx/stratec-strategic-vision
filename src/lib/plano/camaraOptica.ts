// Óptica de una cámara: apertura horizontal según lente y sensor, y alcances de detalle (DORI, IEC 62676-4).
// Funciones puras: las usan el mapa, el croquis, la ficha y la lámina del PDF.

import { perfilCamara, RESOLUCIONES, SENSOR_POR_OMISION, SENSORES } from "./camaraCatalogo";
import { OJO_DE_PEZ, type DatosCamara, type DatosElemento, type Ficha } from "./simbolos";

/** Niveles de detalle, del más exigente al menos. ppm = píxeles por metro necesarios (IEC 62676-4). */
export const NIVELES_DORI = [
  { nivel: "identificacion", etiqueta: "Identificación", ppm: 250, color: "#DC2626", ayuda: "reconocer sin duda a una persona" },
  { nivel: "reconocimiento", etiqueta: "Reconocimiento", ppm: 125, color: "#F97316", ayuda: "saber si es alguien conocido" },
  { nivel: "observacion", etiqueta: "Observación", ppm: 62, color: "#EAB308", ayuda: "ver qué hace" },
  { nivel: "deteccion", etiqueta: "Detección", ppm: 25, color: "#16A34A", ayuda: "saber que hay alguien" },
] as const;
export type NivelDori = (typeof NIVELES_DORI)[number]["nivel"];
export type ModoVision = "dia" | "noche";

/** Alcance máximo que se dibuja al calcular (más lejos el cono solo estorba en el plano). */
export const ALCANCE_MAXIMO_DIBUJO = 60;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined);
const redondea = (n: number) => Math.round(n * 10) / 10;

export const pixelesDe = (megapixeles: unknown) => RESOLUCIONES.find((r) => r.etiqueta === megapixeles)?.px;

/** Apertura horizontal en grados: 2·atan(ancho del sensor / 2·focal). */
export const aperturaHorizontal = (focalMm: number, sensorMm: number) => (2 * Math.atan(sensorMm / (2 * focalMm)) * 180) / Math.PI;

/** Distancia a la que la cámara entrega `ppm` píxeles por metro. */
export function distanciaPara(ppm: number, px: number, angulo: number): number {
  // Ojo de pez: el círculo de imagen (≈ 3/4 del ancho) se reparte en 360° → ppm ≈ 0.375·px / d.
  if (angulo >= 360) return (0.375 * px) / ppm;
  return px / (ppm * 2 * Math.tan(((Math.min(angulo, 170) / 2) * Math.PI) / 180));
}

export interface Optica {
  /** Apertura horizontal (grados); undefined si faltan lente o apertura. */
  angulo?: number;
  /** De dónde sale la apertura. */
  origenAngulo?: "fabricante" | "calculada" | "ojo_de_pez";
  px?: number;
  /** Distancia máxima de cada nivel, en metros. */
  distancias?: Record<NivelDori, number>;
  /** Alcance del infrarrojo; 0 = sin visión nocturna. */
  ir?: number;
  /** Lee placas (LPR). */
  lpr?: boolean;
}

export function opticaCamara(ficha: Ficha | undefined): Optica {
  const f = ficha ?? {};
  const ojo = f.tipo_camara === OJO_DE_PEZ;
  const px = pixelesDe(f.megapixeles);
  const sensor = SENSORES[String(f.sensor ?? SENSOR_POR_OMISION)] ?? SENSORES[SENSOR_POR_OMISION];
  const fabricante = num(f.apertura_h);
  const focal = num(f.lente_mm);
  const angulo = ojo ? 360 : fabricante ?? (focal ? aperturaHorizontal(focal, sensor) : undefined);
  const origenAngulo = ojo ? "ojo_de_pez" : fabricante ? "fabricante" : focal ? "calculada" : undefined;
  let distancias: Optica["distancias"];
  if (px && angulo) {
    distancias = Object.fromEntries(NIVELES_DORI.map((n) => [n.nivel, redondea(distanciaPara(n.ppm, px, angulo))])) as Record<NivelDori, number>;
    // Si la ficha del fabricante da los alcances, mandan sobre el cálculo.
    const idf = num(f.alcance_identificacion_m);
    const rec = num(f.alcance_reconocimiento_m);
    if (idf) distancias.identificacion = idf;
    if (rec) distancias.reconocimiento = rec;
  }
  const ir = f.vision_nocturna === false ? 0 : num(f.alcance_ir_m);
  return { angulo: angulo !== undefined ? Math.round(angulo) : undefined, origenAngulo, px, distancias, ir, lpr: f.lpr === true };
}

export interface Banda {
  nivel: NivelDori;
  color: string;
  desde: number;
  hasta: number;
}

/**
 * Bandas de color del cono, recortadas al alcance dibujado y, de noche, al infrarrojo.
 * Sin distancias calculadas no hay bandas (se dibuja el cono azul de siempre).
 */
export function bandasCamara(camara: DatosCamara, optica: Optica, modo: ModoVision = "dia"): Banda[] {
  if (!optica.distancias) return [];
  let limite = camara.alcance;
  if (modo === "noche" && optica.ir !== undefined) limite = Math.min(limite, optica.ir);
  const bandas: Banda[] = [];
  let desde = 0;
  for (const n of NIVELES_DORI) {
    const hasta = Math.min(optica.distancias[n.nivel], limite);
    if (hasta > desde) bandas.push({ nivel: n.nivel, color: n.color, desde, hasta });
    desde = Math.max(desde, optica.distancias[n.nivel]);
    if (desde >= limite) break;
  }
  return bandas;
}

/** Alcance de noche para el cono sin bandas: el IR, si se conoce. */
export function alcanceVisible(camara: DatosCamara, optica: Optica, modo: ModoVision): number {
  return modo === "noche" && optica.ir !== undefined ? Math.min(camara.alcance, optica.ir) : camara.alcance;
}

type ConCamara = DatosElemento & { camara?: DatosCamara };

/** Datos técnicos de la ficha de una cámara (los que llena un perfil). */
const CLAVES_TECNICAS = [
  "tipo_camara", "megapixeles", "lente", "lente_mm", "lente_mm_max", "sensor", "apertura_h", "vision_nocturna",
  "alcance_ir_m", "alcance_identificacion_m", "alcance_reconocimiento_m", "ia", "lpr", "reconocimiento_facial",
];

/**
 * Aplica un cambio de la ficha a una cámara:
 * - si se eligió un perfil, llena los datos técnicos con él;
 * - si cambió la óptica, ajusta la apertura del cono y su alcance a la detección (máx. 60 m);
 *   con `conservarAlcance` (modelo elegido para lo dibujado) el alcance se queda como estaba.
 */
export function aplicarFichaCamara<T extends ConCamara>(x: T, c: Partial<DatosElemento>, opciones: { conservarAlcance?: boolean } = {}): T {
  const nuevo = { ...x, ...c } as T;
  if (!nuevo.camara || !c.ficha) return nuevo;
  let ficha = c.ficha;
  const perfil = perfilCamara(ficha.perfil);
  if (perfil && ficha.perfil !== x.ficha?.perfil) {
    // Un perfil reemplaza todos los datos técnicos: nada del modelo anterior (p. ej. su sensor) se queda.
    const limpia: Ficha = { perfil: ficha.perfil, ...Object.fromEntries(CLAVES_TECNICAS.map((k) => [k, undefined])) };
    ficha = { ...ficha, ...limpia, ...perfil.ficha };
    nuevo.ficha = ficha;
  }
  const antes = opticaCamara(x.ficha);
  const ahora = opticaCamara(ficha);
  const cambio = antes.angulo !== ahora.angulo || antes.distancias?.deteccion !== ahora.distancias?.deteccion;
  if (!cambio) return nuevo;
  const camara = { ...nuevo.camara };
  if (ahora.angulo !== undefined) camara.angulo = ahora.angulo;
  else if (antes.angulo === 360) camara.angulo = 90; // dejó de ser ojo de pez
  if (ahora.distancias && !opciones.conservarAlcance) camara.alcance = Math.min(ALCANCE_MAXIMO_DIBUJO, Math.max(2, Math.ceil(ahora.distancias.deteccion)));
  nuevo.camara = camara;
  return nuevo;
}

/** Texto corto para fichas y PDF: "Apertura 92° · Identificación 5.3 m · Reconocimiento 10.6 m…". */
export function resumenOptica(o: Optica): string {
  const partes: string[] = [];
  if (o.angulo !== undefined) partes.push(`Apertura ${o.angulo}°`);
  if (o.distancias) for (const n of NIVELES_DORI) partes.push(`${n.etiqueta} ${o.distancias[n.nivel].toLocaleString("es-MX", { maximumFractionDigits: 1 })} m`);
  if (o.ir) partes.push(`IR ${o.ir} m`);
  return partes.join(" · ");
}

// ── Del cono dibujado al modelo ──
// El consultor dibuja lo que necesita ver (apertura y distancia) y el nivel de detalle que pide el trabajo;
// estas funciones dicen si el modelo actual lo cumple y qué modelos del catálogo sí.

export const NIVEL_REQUERIDO_POR_OMISION: NivelDori = "reconocimiento";

export const nivelRequerido = (ficha: Ficha | undefined): NivelDori =>
  NIVELES_DORI.some((n) => n.nivel === ficha?.nivel_requerido) ? (ficha!.nivel_requerido as NivelDori) : NIVEL_REQUERIDO_POR_OMISION;

export interface Requisito {
  /** Apertura que debe cubrir, en grados. */
  angulo: number;
  /** Distancia a la que debe dar el nivel pedido, en metros. */
  alcance: number;
  nivel: NivelDori;
  /** Alcance mínimo de visión nocturna, en metros (0 o sin valor = no se pide). */
  ir?: number;
  /** Debe leer placas. */
  lpr?: boolean;
}

/** Holgura de apertura: 2° menos no se notan en campo. */
const HOLGURA_ANGULO = 2;

/** Qué le falta a una óptica para cumplir el requisito (vacío = cumple). */
export function faltantes(o: Optica, req: Requisito): string[] {
  if (!o.distancias || o.angulo === undefined) return ["faltan datos de resolución y lente"];
  const f: string[] = [];
  if (o.angulo + HOLGURA_ANGULO < req.angulo) f.push(`abre ${o.angulo}° y se necesitan ${Math.round(req.angulo)}°`);
  const d = o.distancias[req.nivel];
  if (d < req.alcance) {
    const etiqueta = NIVELES_DORI.find((n) => n.nivel === req.nivel)!.etiqueta.toLowerCase();
    f.push(`da ${etiqueta} hasta ${d.toLocaleString("es-MX", { maximumFractionDigits: 1 })} m y se necesitan ${req.alcance} m`);
  }
  if (req.ir && (o.ir ?? 0) < req.ir) f.push(o.ir ? `de noche ve hasta ${o.ir} m y se necesitan ${req.ir} m` : "no ve de noche");
  if (req.lpr && !o.lpr) f.push("no lee placas");
  return f;
}

/** Quita los datos del fabricante que valen solo en la posición más abierta del lente. */
const SIN_DATOS_DE_GRAN_ANGULAR: Ficha = { apertura_h: undefined, alcance_identificacion_m: undefined, alcance_reconocimiento_m: undefined };

/**
 * Varifocal o PTZ: la focal más abierta que da el nivel pedido a la distancia pedida, si cabe en su rango.
 * Devuelve la ficha con esa focal, o undefined si el lente no es de zoom o no alcanza.
 */
export function ajustarZoom(ficha: Ficha | undefined, req: Requisito): Ficha | undefined {
  const f = ficha ?? {};
  const min = num(f.lente_mm);
  const max = num(f.lente_mm_max);
  const px = pixelesDe(f.megapixeles);
  if (!min || !max || max <= min || !px || f.tipo_camara === OJO_DE_PEZ) return undefined;
  const sensor = SENSORES[String(f.sensor ?? SENSOR_POR_OMISION)] ?? SENSORES[SENSOR_POR_OMISION];
  const ppm = NIVELES_DORI.find((n) => n.nivel === req.nivel)!.ppm;
  // d = px·f / (ppm·sensor)  →  f = d·ppm·sensor / px
  const focal = Math.ceil(((req.alcance * ppm * sensor) / px) * 10) / 10;
  if (focal > max) return undefined;
  if (focal <= min) return f; // ya cumple en la posición más abierta
  return { ...f, ...SIN_DATOS_DE_GRAN_ANGULAR, lente_mm: focal };
}

export interface Sugerencia {
  nombre: string;
  optica: Optica;
  /** Focal a la que hay que ajustar el zoom (solo varifocales y PTZ). */
  lenteMm?: number;
}

/**
 * Modelos que cumplen el requisito, del más justo al más sobrado: primero menos resolución
 * (suele ser lo más económico) y luego la apertura más cercana a la pedida.
 * Los varifocales y PTZ se evalúan con el zoom que haga falta. El ojo de pez solo se sugiere con más de 180°.
 */
export function sugerirModelos(req: Requisito, perfiles: { nombre: string; ficha: Ficha }[], maximo = 4): Sugerencia[] {
  const lista: Sugerencia[] = [];
  for (const p of perfiles) {
    let optica = opticaCamara(p.ficha);
    if (optica.angulo === undefined) continue;
    if (optica.angulo >= 360 && req.angulo <= 180) continue;
    let lenteMm: number | undefined;
    if (faltantes(optica, req).length > 0) {
      const z = ajustarZoom(p.ficha, req);
      if (!z || z === p.ficha) continue;
      optica = opticaCamara(z);
      if (faltantes(optica, req).length > 0) continue;
      lenteMm = Number(z.lente_mm);
    }
    lista.push({ nombre: p.nombre, optica, lenteMm });
  }
  // Una lectora de placas es especializada: si no se piden placas, va al final.
  const especial = (x: Sugerencia) => (!req.lpr && x.optica.lpr ? 1 : 0);
  lista.sort((a, b) => especial(a) - especial(b) || (a.optica.px ?? 0) - (b.optica.px ?? 0) || a.optica.angulo! - req.angulo - (b.optica.angulo! - req.angulo));
  return lista.slice(0, maximo);
}

/** Pone un modelo (y, si hace falta, su zoom) en la cámara sin mover el alcance dibujado. */
export function usarModelo<T extends ConCamara>(x: T, perfil: string | undefined, lenteMm?: number): T {
  let r = perfil && perfil !== x.ficha?.perfil ? aplicarFichaCamara(x, { ficha: { ...x.ficha, perfil } }, { conservarAlcance: true }) : x;
  if (lenteMm !== undefined) r = aplicarFichaCamara(r, { ficha: { ...r.ficha, ...SIN_DATOS_DE_GRAN_ANGULAR, lente_mm: lenteMm } }, { conservarAlcance: true });
  return r;
}

// ── Lo que pide el mapa ──
// La necesidad sale de lo que queda dentro del cono: un acceso vehicular o una pluma piden leer placas;
// un acceso peatonal, un torniquete o un lector piden identificar el rostro; si no hay nada de eso,
// basta con observar la zona. En el exterior, además, ver de noche hasta esa distancia.

/** Algo del plano que puede quedar dentro del cono (en metros, x al oriente, y al sur). */
export interface ObjetivoPlano {
  tipo: string;
  etiqueta: string;
  x: number;
  y: number;
}

export interface Necesidad {
  nivel: NivelDori;
  /** Distancia a la que se necesita ese nivel (al objetivo o al final del cono). */
  distancia: number;
  lpr: boolean;
  /** Visión nocturna mínima (0 = no se pide). */
  ir: number;
  /** Por qué, en palabras: "leer las placas en Acceso vehicular a 12 m". */
  motivo: string;
}

const PIDE_PLACAS = new Set(["acceso_vehicular", "pluma_vehicular"]);
const PIDE_ROSTRO = new Set(["acceso_peatonal", "torniquete", "control_acceso", "caseta_vigilancia"]);

/** Objetivos que caen dentro del cono, con su distancia a la cámara. */
export function dentroDelCono(cam: { x: number; y: number }, c: DatosCamara, objetivos: ObjetivoPlano[]) {
  return objetivos.flatMap((o) => {
    const dx = o.x - cam.x;
    const dy = o.y - cam.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.3 || d > c.alcance + 0.5) return [];
    if (c.angulo < 360) {
      const rumbo = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
      const dif = Math.abs(((rumbo - c.direccion + 540) % 360) - 180);
      if (dif > c.angulo / 2 + 3) return [];
    }
    return [{ ...o, distancia: Math.round(d * 10) / 10 }];
  });
}

/** Qué debe lograr la cámara según lo que está dibujado dentro de su cono. */
export function necesidadCamara(cam: { x: number; y: number }, c: DatosCamara, objetivos: ObjetivoPlano[], exterior: boolean): Necesidad {
  const dentro = dentroDelCono(cam, c, objetivos);
  const placas = dentro.filter((o) => PIDE_PLACAS.has(o.tipo)).sort((a, b) => b.distancia - a.distancia)[0];
  const rostro = dentro.filter((o) => PIDE_ROSTRO.has(o.tipo)).sort((a, b) => b.distancia - a.distancia)[0];
  const alcance = Math.round(c.alcance * 10) / 10;
  const m = (n: number) => `${n.toLocaleString("es-MX", { maximumFractionDigits: 1 })} m`;
  let n: Omit<Necesidad, "ir">;
  if (placas) n = { nivel: "identificacion", distancia: Math.max(1, placas.distancia), lpr: true, motivo: `leer las placas en ${placas.etiqueta} a ${m(placas.distancia)}` };
  else if (rostro) n = { nivel: "identificacion", distancia: Math.max(1, rostro.distancia), lpr: false, motivo: `identificar a quien pasa por ${rostro.etiqueta} a ${m(rostro.distancia)}` };
  else n = { nivel: "observacion", distancia: alcance, lpr: false, motivo: `ver qué pasa en la zona hasta ${m(alcance)}` };
  return { ...n, ir: exterior ? Math.min(ALCANCE_MAXIMO_DIBUJO, Math.ceil(n.distancia)) : 0 };
}

/** Requisito de la cámara: lo que pide el mapa, con el nivel que haya fijado el consultor (si lo fijó). */
export function requisitoCamara(ficha: Ficha | undefined, c: DatosCamara, nec: Necesidad): Requisito {
  const fijado = NIVELES_DORI.some((n) => n.nivel === ficha?.nivel_requerido) ? (ficha!.nivel_requerido as NivelDori) : undefined;
  return { angulo: c.angulo, alcance: nec.distancia, nivel: fijado ?? nec.nivel, ir: nec.ir || undefined, lpr: nec.lpr };
}
