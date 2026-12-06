// Lo que ve una cámara en el croquis, como una luz: el cono se corta donde topa con un muro.
// Las ventanas y los barandales dejan ver; las puertas se toman como cerradas; las líneas divisorias no estorban.
import { claseMuro, polar, type Nivel, type P } from "./croquis";

export type Segmento = [P, P];

/** Tramos que tapan la vista en un nivel: muros físicos, sin los huecos de ventanas y barandales. */
export function obstaculosNivel(n: Nivel): Segmento[] {
  const vs = new Map(n.vertices.map((v) => [v.id, v]));
  const out: Segmento[] = [];
  for (const m of n.muros) {
    if (claseMuro(m) !== "muro") continue;
    const a = vs.get(m.a);
    const b = vs.get(m.b);
    if (!a || !b) continue;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-6) continue;
    // Huecos transparentes a lo largo del muro (fracciones 0..1), ordenados.
    const huecos = n.aberturas
      .filter((ab) => ab.muro === m.id && (ab.tipo === "ventana" || ab.tipo === "barandal"))
      .map((ab) => [Math.max(0, ab.t - ab.ancho / 2 / L), Math.min(1, ab.t + ab.ancho / 2 / L)] as const)
      .sort((x, y) => x[0] - y[0]);
    const punto = (t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    let t0 = 0;
    for (const [h0, h1] of huecos) {
      if (h0 > t0) out.push([punto(t0), punto(h0)]);
      t0 = Math.max(t0, h1);
    }
    if (t0 < 1) out.push([punto(t0), punto(1)]);
  }
  return out;
}

/** Distancia desde c, en la dirección (grados, 0 = arriba, horario), al primer obstáculo; Infinity si no hay. */
function choque(c: P, grados: number, segs: Segmento[], ignorarCerca: number): number {
  const a = (grados * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  let mejor = Infinity;
  for (const [p, q] of segs) {
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = p.x - c.x;
    const wy = p.y - c.y;
    const t = (wx * ey - wy * ex) / den; // distancia a lo largo del rayo
    const u = (wx * dy - wy * dx) / den; // posición en el tramo
    if (u < -1e-9 || u > 1 + 1e-9 || t <= ignorarCerca) continue;
    if (t < mejor) mejor = t;
  }
  return mejor;
}

export interface Rayo {
  angulo: number;
  /** Hasta dónde llega la vista en ese rayo (ya acotada al alcance). */
  d: number;
}

/**
 * Rayos de la vista de una cámara: uno cada grado más los que rozan las esquinas de los muros,
 * para que la sombra quede bien recortada. Lo pegado a la cámara (menos de 20 cm) no tapa:
 * así una cámara colgada en un muro mira hacia fuera de él.
 */
export function rayosVisibles(c: P, direccion: number, angulo: number, alcance: number, segs: Segmento[]): Rayo[] {
  const abre = Math.max(1, Math.min(360, angulo));
  const ini = direccion - abre / 2;
  const pasos = Math.max(12, Math.ceil(abre));
  const angulos: number[] = [];
  for (let i = 0; i <= pasos; i++) angulos.push((abre * i) / pasos);
  // Esquinas cercanas: un rayo justo antes y otro justo después de cada una.
  for (const s of segs) {
    for (const p of s) {
      if (Math.hypot(p.x - c.x, p.y - c.y) > alcance + 0.01) continue;
      const g = (Math.atan2(p.x - c.x, -(p.y - c.y)) * 180) / Math.PI;
      let rel = (((g - ini) % 360) + 360) % 360;
      if (abre >= 360) rel = rel % 360;
      for (const e of [-0.05, 0.05]) if (rel + e > 0 && rel + e < abre) angulos.push(rel + e);
    }
  }
  angulos.sort((x, y) => x - y);
  return angulos.map((rel) => {
    const g = ini + rel;
    return { angulo: g, d: Math.min(alcance, choque(c, g, segs, 0.2)) };
  });
}

/**
 * Banda de la vista entre dos distancias como anillos de puntos (el primero es el borde de fuera).
 * Donde un muro corta antes de `desde`, la banda desaparece en ese rayo.
 */
export function bandaVisible(c: P, rayos: Rayo[], desde: number, hasta: number, completo: boolean): P[][] {
  const fuera = rayos.map((r) => polar(c, r.angulo, Math.min(hasta, r.d)));
  if (completo) {
    const anillos = [fuera];
    if (desde > 0) anillos.push(rayos.map((r) => polar(c, r.angulo, Math.min(desde, r.d))).reverse());
    return anillos;
  }
  const dentro = desde > 0 ? rayos.map((r) => polar(c, r.angulo, Math.min(desde, r.d))).reverse() : [c];
  return [[...fuera, ...dentro]];
}

/** Anillos a trazo SVG (usar con fill-rule evenodd). */
export const trazoAnillos = (anillos: P[][]) =>
  anillos.map((a) => a.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(" ") + " Z").join(" ");
