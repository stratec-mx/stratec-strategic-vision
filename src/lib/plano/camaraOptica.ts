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
  return { angulo: angulo !== undefined ? Math.round(angulo) : undefined, origenAngulo, px, distancias, ir };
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

/**
 * Aplica un cambio de la ficha a una cámara:
 * - si se eligió un perfil, llena los datos técnicos con él;
 * - si cambió la óptica, ajusta la apertura del cono y su alcance a la detección (máx. 60 m).
 */
export function aplicarFichaCamara<T extends ConCamara>(x: T, c: Partial<DatosElemento>): T {
  const nuevo = { ...x, ...c } as T;
  if (!nuevo.camara || !c.ficha) return nuevo;
  let ficha = c.ficha;
  const perfil = perfilCamara(ficha.perfil);
  if (perfil && ficha.perfil !== x.ficha?.perfil) {
    const limpia: Ficha = { perfil: ficha.perfil, apertura_h: undefined, alcance_identificacion_m: undefined, alcance_reconocimiento_m: undefined, lpr: undefined };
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
  if (ahora.distancias) camara.alcance = Math.min(ALCANCE_MAXIMO_DIBUJO, Math.max(2, Math.ceil(ahora.distancias.deteccion)));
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
