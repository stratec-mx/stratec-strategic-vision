// Imágenes para el documento del plano (Documento 04 §7): lámina exterior sobre OpenStreetMap y croquis por nivel.
// La lámina NUNCA usa Google ni Esri: solo OpenStreetMap (licencia que permite reproducirla en documentos).

import * as maplibregl from "maplibre-gl";
import urlWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { cono, lados, sectorAnular, type LngLat } from "./geo";
import { alcanceVisible, bandasCamara, NIVELES_DORI, opticaCamara, type ModoVision } from "./camaraOptica";
import { CON_FRANJAS, COLOR_PUNTO_REUNION, RELLENO_ESPACIO, claseAbertura, largoMuro, poligonoEspacio, posicionAbertura, puntoInterior, superficie, type Nivel, type P } from "./croquis";
import type { ElementoMapa, Inmueble } from "./inmuebles";
import { COLOR_RUTA, defSimbolo } from "./simbolos";
import { bandaVisible, obstaculosNivel, rayosVisibles, trazoAnillos } from "./visibilidad";

// Documentos arma el anexo sin abrir el mapa: el motor necesita su worker también aquí.
maplibregl.setWorkerUrl(urlWorker);

/** Conos de las cámaras: bandas de detalle (DORI) si la ficha permite calcularlas; si no, el cono azul. */
export function featuresConos(elementos: ElementoMapa[], vision: ModoVision, elementoSel?: string | null): GeoJSON.Feature[] {
  const out: GeoJSON.Feature[] = [];
  for (const e of elementos) {
    if (!e.camara) continue;
    const c = e.camara;
    const o = opticaCamara(e.ficha);
    const sel = e.id === elementoSel;
    const bandas = bandasCamara(c, o, vision);
    const alcance = alcanceVisible(c, o, vision);
    for (const b of bandas) out.push({ type: "Feature", properties: { sel, color: b.color }, geometry: { type: "Polygon", coordinates: sectorAnular([e.lng, e.lat], c.direccion, c.angulo, b.desde, b.hasta) } });
    if (alcance > 0) out.push({ type: "Feature", properties: { sel, borde: bandas.length > 0 }, geometry: { type: "Polygon", coordinates: [cono([e.lng, e.lat], c.direccion, c.angulo, alcance)] } });
  }
  return out;
}

const ESTILO_OSM = "https://tiles.openfreemap.org/styles/liberty";

export interface Imagen {
  dataUrl: string;
  ancho: number;
  alto: number;
}

export interface LaminaExterior extends Imagen {
  /** Metros que representa un píxel de la imagen (para la escala gráfica). */
  metrosPorPx: number;
}

/**
 * Capas del entregable, para no saturar un solo mapa: protección civil (equipo y rutas), lo que ya está
 * instalado con lo que cubre, y la propuesta con lo que cubriría. Sin capa: todo junto y sin conos.
 */
export type CapaLamina = "pc" | "existente" | "propuesta";
export const CAPAS_LAMINA: { id: CapaLamina; titulo: string }[] = [
  { id: "pc", titulo: "Protección civil: equipo y rutas de evacuación" },
  { id: "existente", titulo: "Lo instalado y su cobertura" },
  { id: "propuesta", titulo: "Propuesta y su cobertura" },
];

/** Capa de un elemento: el equipo de protección civil va aparte; lo demás, según esté o se proponga. */
export function capaDe(e: { tipo: string; situacion?: string }): CapaLamina {
  if (defSimbolo(e.tipo).categoria === "proteccion_civil") return "pc";
  return e.situacion === "propuesto" ? "propuesta" : "existente";
}

const esperar = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_, mal) => setTimeout(() => mal(new Error("tiempo agotado")), ms))]);

/** Marcador ya colocado en la imagen: dónde está el elemento y dónde quedó su círculo. */
export interface Marca {
  x: number;
  y: number;
  /** Centro del círculo (se aparta si choca con otro). */
  cx: number;
  cy: number;
}

/**
 * Separa los marcadores que se enciman: los empuja entre sí hasta que quedan a `distancia` o más,
 * sin salir del cuadro. El elemento sigue marcado en su lugar real y una línea lo une con su círculo.
 */
export function separarMarcas(puntos: { x: number; y: number }[], distancia: number, ancho: number, alto: number, margen = 20): Marca[] {
  const m: Marca[] = puntos.map((p) => ({ x: p.x, y: p.y, cx: p.x, cy: p.y }));
  for (let vuelta = 0; vuelta < 200; vuelta++) {
    let movio = false;
    for (let i = 0; i < m.length; i++) {
      for (let j = i + 1; j < m.length; j++) {
        let dx = m[j].cx - m[i].cx;
        let dy = m[j].cy - m[i].cy;
        let d = Math.hypot(dx, dy);
        if (d >= distancia - 0.01) continue;
        if (d < 0.01) {
          // Mismo lugar: se abren en abanico según el orden.
          const a = (j * 2.399963) % (2 * Math.PI);
          dx = Math.cos(a);
          dy = Math.sin(a);
          d = 1;
        }
        const empuje = (distancia - d) / 2 + 0.5;
        m[i].cx -= (dx / d) * empuje;
        m[i].cy -= (dy / d) * empuje;
        m[j].cx += (dx / d) * empuje;
        m[j].cy += (dy / d) * empuje;
        movio = true;
      }
    }
    for (const k of m) {
      k.cx = Math.min(ancho - margen, Math.max(margen, k.cx));
      k.cy = Math.min(alto - margen, Math.max(margen, k.cy));
    }
    if (!movio) break;
  }
  return m;
}

/** Deja el mapa base en tonos tranquilos: sin íconos de comercios, sin números de casa ni letreros, salvo nombres de calles. */
function aquietarMapaBase(map: maplibregl.Map) {
  for (const capa of map.getStyle().layers ?? []) {
    const id = capa.id;
    const quitar = (capa.type === "symbol" && !/highway-name|road_label|street/i.test(id)) || capa.type === "fill-extrusion";
    if (quitar) map.setLayoutProperty(id, "visibility", "none");
  }
}

/**
 * Dibuja el exterior en un mapa oculto y devuelve la imagen (JPEG). `elementos` ya viene filtrado (sensibles);
 * el número de cada marcador es su lugar en esa lista (igual que el inventario).
 */
export async function laminaExterior(inm: Inmueble, elementos: ElementoMapa[], capa?: CapaLamina, ancho = 1400, alto = 1000): Promise<LaminaExterior> {
  const caja = document.createElement("div");
  caja.style.cssText = `position:fixed;left:-20000px;top:0;width:${ancho}px;height:${alto}px;`;
  document.body.appendChild(caja);
  const per: LngLat[] = inm.perimetro.map((v) => [v.lng, v.lat]);
  const visibles = elementos.map((e, i) => ({ e, n: i + 1 })).filter(({ e }) => !capa || capaDe(e) === capa);
  const conRutas = !capa || capa === "pc";
  const conos = capa && capa !== "pc" ? featuresConos(visibles.map((v) => v.e), "dia") : [];
  // Encuadre: el predio, lo que sale en la capa y lo que cubren sus cámaras.
  const pts: LngLat[] = [...per, ...visibles.map(({ e }) => [e.lng, e.lat] as LngLat), ...(conRutas ? inm.rutas.flatMap((r) => r.coords) : [])];
  for (const f of conos) if (f.geometry.type === "Polygon") pts.push(...(f.geometry.coordinates[0] as LngLat[]));
  if (!pts.length && inm.ubicacion) pts.push([inm.ubicacion.lng, inm.ubicacion.lat]);
  const map = new maplibregl.Map({
    container: caja,
    style: ESTILO_OSM,
    interactive: false,
    attributionControl: false,
    pixelRatio: 1,
    fadeDuration: 0,
    canvasContextAttributes: { preserveDrawingBuffer: true },
    center: pts[0] ?? [-99.2342, 18.9186],
    zoom: 17,
  });
  try {
    await esperar(new Promise<void>((ok) => map.once("load", () => ok())), 20000);
    aquietarMapaBase(map);
    const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });
    map.addSource("predio", { type: "geojson", data: fc(per.length >= 3 ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...per, per[0]]] } }] : []) });
    map.addLayer({ id: "predio-f", type: "fill", source: "predio", paint: { "fill-color": "#FFFFFF", "fill-opacity": 0.55 } });
    map.addLayer({ id: "predio-l", type: "line", source: "predio", paint: { "line-color": "#0B1F3A", "line-width": 3 } });
    if (conos.length) {
      map.addSource("conos", { type: "geojson", data: fc(conos) });
      map.addLayer({ id: "conos", type: "fill", source: "conos", filter: ["!=", ["get", "borde"], true], paint: { "fill-color": ["coalesce", ["get", "color"], "#1D4ED8"], "fill-opacity": ["case", ["has", "color"], 0.22, 0.14] } });
      map.addLayer({ id: "conos-l", type: "line", source: "conos", filter: ["!", ["has", "color"]], paint: { "line-color": "#1D4ED8", "line-width": 1.6, "line-opacity": 0.85 } });
    }
    if (conRutas) {
      map.addSource("rutas", { type: "geojson", data: fc(inm.rutas.map((r) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: r.coords } }))) });
      map.addLayer({ id: "rutas", type: "line", source: "rutas", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": COLOR_RUTA, "line-width": 5 } });
    }
    // Lados del predio: número de lado (para el cuadro de colindancias), por fuera del predio.
    const ls = per.length >= 3 ? lados(per) : [];
    map.addSource("lados", { type: "geojson", data: fc(ls.map((l) => ({ type: "Feature", properties: { t: `L${l.indice + 1}` }, geometry: { type: "Point", coordinates: l.medio } }))) });
    map.addLayer({ id: "lados", type: "symbol", source: "lados", layout: { "text-field": ["get", "t"], "text-font": ["Noto Sans Bold"], "text-size": 15, "text-allow-overlap": true }, paint: { "text-color": "#0B1F3A", "text-halo-color": "#FFFFFF", "text-halo-width": 2.5 } });

    if (pts.length > 1) {
      const b = pts.reduce((acc, p) => acc.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
      // Margen arriba a la derecha para la rosa de los vientos y abajo a la izquierda para la escala.
      map.fitBounds(b, { padding: { top: 100, right: 100, bottom: 90, left: 70 }, maxZoom: 21.5, duration: 0 });
    }
    await esperar(new Promise<void>((ok) => map.once("idle", () => ok())), 25000).catch(() => undefined);
    const lat = map.getCenter().lat;
    const metrosPorPx = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());

    // Marcadores encima del mapa, dibujados aparte para poder separarlos y que ninguno tape a otro.
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho;
    lienzo.height = alto;
    const g = lienzo.getContext("2d")!;
    g.drawImage(map.getCanvas(), 0, 0, ancho, alto);
    const R = 16;
    const marcas = separarMarcas(
      visibles.map(({ e }) => map.project([e.lng, e.lat])),
      R * 2 + 6,
      ancho,
      alto,
      R + 4,
    );
    // Primero las líneas guía y el punto real; después los círculos, para que las líneas no crucen encima.
    marcas.forEach((m) => {
      if (Math.hypot(m.cx - m.x, m.cy - m.y) < 2) return;
      g.strokeStyle = "#0B1F3A";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(m.x, m.y);
      g.lineTo(m.cx, m.cy);
      g.stroke();
      g.fillStyle = "#0B1F3A";
      g.beginPath();
      g.arc(m.x, m.y, 3, 0, Math.PI * 2);
      g.fill();
    });
    marcas.forEach((m, k) => {
      const { e, n } = visibles[k];
      const d = defSimbolo(e.tipo);
      const borde = e.situacion === "propuesto" ? "#C4A04A" : e.situacion === "retirar" ? "#B42318" : "#FFFFFF";
      g.beginPath();
      g.arc(m.cx, m.cy, R + 2, 0, Math.PI * 2);
      g.fillStyle = "#FFFFFF";
      g.fill();
      g.beginPath();
      g.arc(m.cx, m.cy, R, 0, Math.PI * 2);
      g.fillStyle = d.color;
      g.fill();
      g.lineWidth = 3.5;
      g.strokeStyle = borde;
      g.stroke();
      g.fillStyle = "#FFFFFF";
      g.font = `bold ${n > 9 ? 14 : 16}px Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), m.cx, m.cy + 1);
    });
    return { dataUrl: lienzo.toDataURL("image/jpeg", 0.9), ancho, alto, metrosPorPx };
  } finally {
    map.remove();
    caja.remove();
  }
}

interface Caja {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Croquis de un nivel como SVG (texto). `incluirSensibles` = false quita cámaras, accesos, etc. */
export function svgCroquis(n: Nivel, incluirSensibles: boolean, capa?: CapaLamina): { svg: string; ancho: number; alto: number } {
  const simbolos = n.simbolos.filter((s) => incluirSensibles || !defSimbolo(s.tipo).sensible);
  // Lo que sale en esta capa, con su número del inventario del nivel. El encuadre es el mismo en todas las capas.
  const enCapa = simbolos.map((s, i) => ({ s, i })).filter(({ s }) => !capa || capaDe(s) === capa);
  const obstaculos = obstaculosNivel(n);
  const todos: P[] = [...n.vertices, ...simbolos, ...n.escaleras, ...n.rutas.flatMap((r) => r.puntos)];
  if (!todos.length) todos.push({ x: 0, y: 0 }, { x: 10, y: 10 });
  const m = 1;
  const x0 = Math.min(...todos.map((p) => p.x)) - m;
  const y0 = Math.min(...todos.map((p) => p.y)) - m;
  const w = Math.max(...todos.map((p) => p.x)) - x0 + m;
  const h = Math.max(...todos.map((p) => p.y)) - y0 + m;
  // 2400 px por el lado largo: en media carta da unos 330 puntos por pulgada, para que la letra chica se lea.
  const LADO = 2400;
  const u = LADO / 1600;
  const k = LADO / Math.max(w, h);
  const ancho = Math.round(w * k);
  const alto = Math.round(h * k);
  const X = (x: number) => ((x - x0) * k).toFixed(1);
  const Y = (y: number) => ((y - y0) * k).toFixed(1);
  // Letra: entre unos 5.5 y 9 puntos en la hoja. Cada rótulo se ajusta a su espacio; si no cabe, va su número (E1, E2…).
  const FS_MIN = 26;
  const FS_MAX = 42;
  // Ancho aproximado en Arial: las mayúsculas ocupan más que las minúsculas.
  const anchoTexto = (t: string, f: number) => [...t].reduce((s, ch) => s + (ch === " " ? 0.3 : ch >= "A" && ch <= "Z" ? 0.7 : 0.56), 0) * f;
  /** Rótulos ya puestos (cajas en px), para que ninguno tape a otro. */
  const ocupado: Caja[] = [];
  const choca = (c: Caja) => ocupado.some((o) => c.x0 < o.x1 && c.x1 > o.x0 && c.y0 < o.y1 && c.y1 > o.y0);
  const rotulos: string[] = [];
  const texto = (x: number, y: number, t: string, f: number, color: string, negrita: boolean) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="Arial" font-size="${f.toFixed(1)}"${negrita ? ' font-weight="bold"' : ""} fill="${color}" text-anchor="middle" stroke="#FFFFFF" stroke-width="${(f * 0.22).toFixed(1)}" stroke-opacity="0.85" paint-order="stroke">${esc(t)}</text>`;
  const vs = new Map(n.vertices.map((v) => [v.id, v]));
  const fr = (1.2 * k).toFixed(1);
  const partes: string[] = [
    `<defs><pattern id="franjas-vehiculares" width="${fr}" height="${fr}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${(0.35 * k).toFixed(1)}" height="${fr}" fill="#FFFFFF" fill-opacity="0.55"/></pattern></defs>`,
    `<rect width="${ancho}" height="${alto}" fill="#FFFFFF"/>`,
  ];
  const candidatos: { num: number; nombre: string; area: number; c: P; pts: P[] }[] = [];
  for (const [iEsp, e] of n.espacios.entries()) {
    const pts = poligonoEspacio(n, e);
    if (pts.length < 3) continue;
    const c = puntoInterior(pts);
    const puntos = pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ");
    const borde = e.tipo === "punto_reunion" ? ` stroke="${COLOR_PUNTO_REUNION}" stroke-width="6"` : "";
    partes.push(`<polygon points="${puntos}" fill="${RELLENO_ESPACIO[e.tipo] ?? RELLENO_ESPACIO.otro}"${borde}/>`);
    if (CON_FRANJAS.has(e.tipo)) partes.push(`<polygon points="${puntos}" fill="url(#franjas-vehiculares)"/>`);
    candidatos.push({ num: iEsp + 1, nombre: e.nombre, area: superficie(pts), c, pts });
  }
  // Rótulos de los espacios: primero los grandes. Nombre y superficie si caben; si no, solo el nombre; si no, el número.
  candidatos.sort((a, b) => b.area - a.area);
  for (const e of candidatos) {
    const xs = e.pts.map((p) => (p.x - x0) * k);
    const ys = e.pts.map((p) => (p.y - y0) * k);
    const libreW = (Math.max(...xs) - Math.min(...xs)) * 0.88;
    const libreH = (Math.max(...ys) - Math.min(...ys)) * 0.88;
    const cx = (e.c.x - x0) * k;
    const cy = (e.c.y - y0) * k;
    const sup = `≈ ${e.area.toFixed(1)} m²`;
    const f = Math.min(FS_MAX, libreW / anchoTexto(e.nombre, 1), libreW / anchoTexto(sup, 0.8));
    const caja = (wpx: number, hpx: number): Caja => ({ x0: cx - wpx / 2, x1: cx + wpx / 2, y0: cy - hpx / 2, y1: cy + hpx / 2 });
    const opciones: (() => { caja: Caja; svg: string } | null)[] = [
      () => (f >= FS_MIN && f * 2.3 <= libreH ? { caja: caja(Math.max(anchoTexto(e.nombre, f), anchoTexto(sup, f * 0.8)), f * 2.2), svg: texto(cx, cy - f * 0.15, e.nombre, f, "#172333", true) + texto(cx, cy + f * 0.95, sup, f * 0.8, "#5E646E", false) } : null),
      () => {
        const g = Math.min(FS_MAX, libreW / anchoTexto(e.nombre, 1));
        return g >= FS_MIN && g * 1.15 <= libreH ? { caja: caja(anchoTexto(e.nombre, g), g * 1.15), svg: texto(cx, cy + g * 0.35, e.nombre, g, "#172333", true) } : null;
      },
    ];
    let puesto = false;
    for (const op of opciones) {
      const r = op();
      if (r && !choca(r.caja)) {
        ocupado.push(r.caja);
        rotulos.push(r.svg);
        puesto = true;
        break;
      }
    }
    if (!puesto) {
      const t = `E${e.num}`;
      ocupado.push(caja(anchoTexto(t, FS_MIN), FS_MIN * 1.1));
      rotulos.push(texto(cx, cy + FS_MIN * 0.35, t, FS_MIN, "#172333", true));
    }
  }
  // Conos de las cámaras (solo si la versión del documento incluye lo sensible): bandas DORI de día.
  // Van debajo de muros y símbolos; lo que sale del cuadro se recorta solo.
  let conBandas = false;
  const conos: string[] = [];
  for (const { s } of capa === "pc" ? [] : enCapa) {
    if (!s.camara) continue;
    const cam = s.camara;
    const bandas = bandasCamara(cam, opticaCamara(s.ficha), "dia");
    if (bandas.length) conBandas = true;
    // Como una luz: los muros cortan la vista.
    const completo = cam.angulo >= 360;
    const rayos = rayosVisibles(s, cam.direccion, cam.angulo, Math.max(cam.alcance, ...bandas.map((b) => b.hasta)), obstaculos);
    for (const b of bandas) conos.push(`<path d="${trazoAnillos(bandaVisible(s, rayos, b.desde, b.hasta, completo))}" fill="${b.color}" fill-opacity="0.3" fill-rule="evenodd"/>`);
    conos.push(`<path d="${trazoAnillos(bandaVisible(s, rayos, 0, cam.alcance, completo))}" fill-rule="evenodd" fill="${bandas.length ? "none" : "#1D4ED8"}" fill-opacity="0.16" stroke="#1D4ED8" stroke-opacity="0.7" stroke-width="2" vector-effect="non-scaling-stroke"/>`);
  }
  if (conos.length) partes.push(`<g transform="translate(${(-x0 * k).toFixed(1)} ${(-y0 * k).toFixed(1)}) scale(${k.toFixed(4)})">${conos.join("")}</g>`);
  for (const r of !capa || capa === "pc" ? n.rutas : []) {
    partes.push(`<polyline points="${r.puntos.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")}" fill="none" stroke="${COLOR_RUTA}" stroke-width="${Math.max(5, k * 0.12)}" stroke-linejoin="round" opacity="0.9"/>`);
  }
  for (const mu of n.muros) {
    const a = vs.get(mu.a);
    const b = vs.get(mu.b);
    if (!a || !b) continue;
    const virtual = (mu as { virtual?: boolean }).virtual;
    const linea = `x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}"`;
    partes.push(
      virtual
        ? `<line ${linea} stroke="#5E646E" stroke-width="2" stroke-dasharray="10 8"/>`
        : mu.barandal
        ? `<line ${linea} stroke="#172333" stroke-width="5" stroke-dasharray="1.5 4.5"/><line ${linea} stroke="#172333" stroke-width="1.2"/>`
        : `<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" stroke="#172333" stroke-width="${Math.max(3, mu.grosor * k)}" stroke-linecap="square"/>`,
    );
    const L = largoMuro(n, mu);
    // Medida del muro solo si cabe holgada y no tapa un rótulo.
    const tm = `${L.toFixed(2)} m`;
    const fm = FS_MIN * 0.9;
    if (!virtual && L * k > anchoTexto(tm, fm) * 1.8) {
      const am = anchoTexto(tm, fm);
      const mx = Math.min(ancho - am / 2 - 4, Math.max(am / 2 + 4, ((a.x + b.x) / 2 - x0) * k));
      const my = ((a.y + b.y) / 2 - y0) * k - fm * 0.45;
      const cm: Caja = { x0: mx - anchoTexto(tm, fm) / 2, x1: mx + anchoTexto(tm, fm) / 2, y0: my - fm, y1: my + fm * 0.2 };
      if (!choca(cm)) {
        ocupado.push(cm);
        rotulos.push(texto(mx, my, tm, fm, "#3C4350", false));
      }
    }
  }
  for (const ab of n.aberturas) {
    const mu = n.muros.find((x) => x.id === ab.muro);
    const c = posicionAbertura(n, ab);
    if (!mu || !c) continue;
    const a = vs.get(mu.a)!;
    const b = vs.get(mu.b)!;
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const ux = (b.x - a.x) / L;
    const uy = (b.y - a.y) / L;
    const p1 = { x: c.x - (ux * ab.ancho) / 2, y: c.y - (uy * ab.ancho) / 2 };
    const p2 = { x: c.x + (ux * ab.ancho) / 2, y: c.y + (uy * ab.ancho) / 2 };
    partes.push(`<line x1="${X(p1.x)}" y1="${Y(p1.y)}" x2="${X(p2.x)}" y2="${Y(p2.y)}" stroke="#FFFFFF" stroke-width="${Math.max(5, mu.grosor * k + 3)}"/>`);
    const ventana = ab.tipo === "ventana";
    const barandal = ab.tipo === "barandal";
    const clase = claseAbertura(ab);
    partes.push(
      `<line x1="${X(p1.x)}" y1="${Y(p1.y)}" x2="${X(p2.x)}" y2="${Y(p2.y)}" stroke="${ventana ? "#2563EB" : barandal ? "#475467" : "#B45309"}" stroke-width="3" ${clase === "cortina" ? 'stroke-dasharray="8 6"' : barandal ? 'stroke-dasharray="2 5"' : ""}/>`,
    );
  }
  for (const s of n.escaleras) {
    const ancho2 = (s.ancho ?? 1.2) * k;
    const largo2 = (s.largo ?? 3) * k;
    partes.push(
      `<g transform="translate(${X(s.x)} ${Y(s.y)}) rotate(${s.giro})"><rect x="${-ancho2 / 2}" y="${-largo2 / 2}" width="${ancho2}" height="${largo2}" fill="#FFFFFF" stroke="#172333" stroke-width="2"/><line x1="0" y1="${largo2 / 2 - 8}" x2="0" y2="${-largo2 / 2 + 8}" stroke="#172333" stroke-width="2"/></g>`,
    );
  }
  partes.push(...rotulos);
  // Elementos: círculo con su número del inventario (C1, C2… en la tabla) y el color de su tipo.
  // Tamaño según la escala del dibujo; si se enciman, se apartan y una línea los une con su lugar real.
  const r = Math.min(30, Math.max(17, 0.38 * k));
  const marcas = separarMarcas(enCapa.map(({ s }) => ({ x: (s.x - x0) * k, y: (s.y - y0) * k })), r * 2 + 6, ancho, alto, r + 2);
  marcas.forEach((mk) => {
    if (Math.hypot(mk.cx - mk.x, mk.cy - mk.y) < 2) return;
    partes.push(`<line x1="${mk.x.toFixed(1)}" y1="${mk.y.toFixed(1)}" x2="${mk.cx.toFixed(1)}" y2="${mk.cy.toFixed(1)}" stroke="#0B1F3A" stroke-width="2.5"/><circle cx="${mk.x.toFixed(1)}" cy="${mk.y.toFixed(1)}" r="4.5" fill="#0B1F3A"/>`);
  });
  marcas.forEach((mk, j) => {
    const { s, i } = enCapa[j];
    const d = defSimbolo(s.tipo);
    const borde = s.situacion === "propuesto" ? "#C4A04A" : s.situacion === "retirar" ? "#B42318" : "#FFFFFF";
    const t = String(i + 1);
    partes.push(`<circle cx="${mk.cx.toFixed(1)}" cy="${mk.cy.toFixed(1)}" r="${(r + 2.5).toFixed(1)}" fill="#FFFFFF"/>`);
    partes.push(`<circle cx="${mk.cx.toFixed(1)}" cy="${mk.cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${d.color}" stroke="${borde}" stroke-width="${(r * 0.2).toFixed(1)}"/>`);
    partes.push(`<text x="${mk.cx.toFixed(1)}" y="${(mk.cy + r * 0.36).toFixed(1)}" font-family="Arial" font-weight="bold" font-size="${(t.length > 1 ? r * 0.95 : r * 1.05).toFixed(1)}" fill="#FFFFFF" text-anchor="middle">${t}</text>`);
  });
  // Leyenda de las zonas de las cámaras, en la esquina inferior izquierda.
  if (conBandas) {
    const fl = 24 * u;
    const alto2 = NIVELES_DORI.length * fl * 1.4 + fl;
    const y1 = alto - alto2 - 12;
    partes.push(`<rect x="12" y="${y1.toFixed(1)}" width="${fl * 12}" height="${alto2.toFixed(1)}" fill="#FFFFFF" fill-opacity="0.92" stroke="#DCE1E6"/>`);
    NIVELES_DORI.forEach((nv, i) => {
      const y = y1 + fl * 0.7 + i * fl * 1.4;
      partes.push(`<rect x="${12 + fl * 0.6}" y="${y.toFixed(1)}" width="${fl}" height="${fl}" fill="${nv.color}" fill-opacity="0.6"/>`);
      partes.push(`<text x="${12 + fl * 2}" y="${(y + fl * 0.8).toFixed(1)}" font-family="Arial" font-size="${fl}" fill="#172333">${nv.etiqueta}</text>`);
    });
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${partes.join("")}</svg>`, ancho, alto };
}

/** Convierte una imagen (URL, SVG o blob) a JPEG en data URL, con el ancho máximo indicado. */
export async function aJpeg(fuente: string | Blob, anchoMax = 1600): Promise<Imagen | null> {
  const url = typeof fuente === "string" ? fuente : URL.createObjectURL(fuente);
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((ok, mal) => {
      img.onload = () => ok();
      img.onerror = () => mal(new Error("imagen"));
      img.src = url;
    });
    const k = Math.min(1, anchoMax / (img.naturalWidth || anchoMax));
    const w = Math.round((img.naturalWidth || anchoMax) * k);
    const h = Math.round((img.naturalHeight || anchoMax * 0.75) * k);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = "#FFFFFF";
    g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    return { dataUrl: c.toDataURL("image/jpeg", 0.85), ancho: w, alto: h };
  } catch {
    return null;
  } finally {
    if (typeof fuente !== "string") URL.revokeObjectURL(url);
  }
}

export const svgADataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
