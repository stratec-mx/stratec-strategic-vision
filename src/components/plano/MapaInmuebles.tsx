// Mapa del módulo Inmuebles y plano: cartera, predio, colindancias y elementos (Documento 04 §5).
// MapLibre + OpenStreetMap (OpenFreeMap, estilo liberty) + Terra Draw para dibujar con el dedo.
// Todo es vectorial: el mapa y los trazos no pierden calidad al acercarse (F-15).

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 busca su "worker" junto a su propio archivo; en el sitio empaquetado hay que decirle dónde quedó.
import urlWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "./plano.css";
import { TerraDraw, TerraDrawLineStringMode } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { cono, destino, distancia, lados, rumbo, ORIENTACION_CORTA, type LngLat } from "@/lib/plano/geo";
import { featuresConos } from "@/lib/plano/laminas";
import { iconoSvg } from "@/lib/plano/iconos";
import type { ModoVision } from "@/lib/plano/camaraOptica";
import { CARA_CORTA, carasColindancias, ESTADO_INFO, puntoInmueble, SEVERIDAD_INFO, TIPO_COLINDANCIA_ETIQUETA, type Inmueble, type VerticePredio } from "@/lib/plano/inmuebles";
import { COLOR_RUTA, CONDICION_INFO, SIMBOLOS, type DatosCamara, type TipoSimbolo } from "@/lib/plano/simbolos";
import { agregarSatelite, llaveEsri, mostrarSatelite } from "@/lib/plano/satelite";
import { agregarGoogle, derechosGoogle, llaveGoogle, mostrarGoogle } from "@/lib/plano/google";
import { alternarSeleccion, crearVigiaArrastre } from "@/lib/plano/toque";
import type { Fondo } from "@/lib/plano/fondos";

maplibregl.setWorkerUrl(urlWorker);

const ESTILO_MAPA = "https://tiles.openfreemap.org/styles/liberty";
const MORELOS: LngLat = [-99.07, 18.75];

export type HerramientaMapa = "navegar" | "ubicar" | "vertices" | "medidas" | "editar" | "recorrido" | "ruta" | "hallazgo" | `simbolo:${TipoSimbolo}`;

export interface MapaHandle {
  volarCartera(): void;
  volarMunicipio(inm: Inmueble): void;
  volarInmueble(inm: Inmueble, viaMunicipio?: boolean): void;
  volarA(p: LngLat, zoom?: number): void;
  /** Si el punto queda tapado por la hoja inferior (los `tapadoAbajo` px de abajo de la ventana), corre el mapa lo justo para verlo. */
  mostrarPunto(p: LngLat, tapadoAbajo: number): void;
  centro(): LngLat;
}

interface Props {
  /** Botón que va debajo de acercar y alejar (eliminar lo elegido). */
  controlExtra?: ReactNode;
  /** Elemento por colocar (teléfono): se ve en el mapa hasta que se confirma. */
  pendiente?: { tipo: TipoSimbolo; lngLat: LngLat } | null;
  /** Empieza o termina el arrastre de un elemento o de la punta de una cámara (para bajar el cajón en teléfono). */
  onArrastrando?: (activo: boolean) => void;
  inmuebles: Inmueble[];
  sel: Inmueble | null;
  herramienta: HerramientaMapa;
  elementoSel: string | null;
  ladoSel: number | null;
  gps: { lng: number; lat: number; precision: number } | null;
  recorrido: VerticePredio[];
  /** Qué elementos mostrar: todos, solo el diagnóstico (lo que existe) o solo la propuesta. */
  verSituacion: "todo" | "diagnostico" | "propuesta";
  /** Fondo del mapa (los de Esri y Google, solo en pantalla). */
  fondo: Fondo;
  /** Día: bandas completas; noche: recortadas al alcance del infrarrojo. */
  vision?: ModoVision;
  onErrorFondo(mensaje: string): void;
  onElegirInmueble(id: string): void;
  onClicMapa(p: LngLat): void;
  /** Clic en el mapa vacío (sin herramienta): cierra la ficha abierta. */
  onClicVacio?(): void;
  /** Edición del predio con el dedo: mover, insertar y elegir (para borrar) un vértice. */
  verticeSel: number | null;
  onMoverVertice(i: number, p: LngLat): void;
  onInsertarVertice(i: number, p: LngLat): void;
  onElegirVertice(i: number | null): void;
  onRutaDibujada(coords: LngLat[]): void;
  onElegirElemento(id: string | null): void;
  onMoverElemento(id: string, p: LngLat): void;
  onCamara(id: string, cambios: Partial<DatosCamara>): void;
  onElegirLado(i: number): void;
  hallazgoSel: string | null;
  onElegirHallazgo(id: string | null): void;
}

const vacio: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function flechaRuta(): ImageData {
  const c = document.createElement("canvas");
  c.width = 24;
  c.height = 24;
  const g = c.getContext("2d")!;
  g.fillStyle = "#FFFFFF";
  g.beginPath();
  g.moveTo(4, 5);
  g.lineTo(20, 12);
  g.lineTo(4, 19);
  g.lineTo(8, 12);
  g.closePath();
  g.fill();
  return g.getImageData(0, 0, 24, 24);
}

const elementoMarcadorMarker = (el: HTMLElement) => new maplibregl.Marker({ element: el });

function elementoMarcador(html: string, clase: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className = clase;
  el.innerHTML = html;
  return el;
}

export const MapaInmuebles = forwardRef<MapaHandle, Props>(function MapaInmuebles(props, ref) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<maplibregl.Map | null>(null);
  const [cajaExtra, setCajaExtra] = useState<HTMLDivElement | null>(null);
  const draw = useRef<TerraDraw | null>(null);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(props);
  cb.current = props;
  const viaje = useRef(0);

  // ── Crear el mapa una sola vez ──
  useEffect(() => {
    if (!caja.current) return;
    const map = new maplibregl.Map({
      container: caja.current,
      style: ESTILO_MAPA,
      center: MORELOS,
      zoom: 8.6,
      maxZoom: 22,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    // Grupo propio justo debajo del zoom: ahí va el botón de eliminar (se pinta con un portal de React).
    const grupoExtra = document.createElement("div");
    grupoExtra.className = "maplibregl-ctrl maplibregl-ctrl-group";
    map.addControl({ onAdd: () => grupoExtra, onRemove: () => grupoExtra.remove() }, "top-right");
    setCajaExtra(grupoExtra);
    map.addControl(new maplibregl.ScaleControl({ unit: "metric", maxWidth: 120 }), "bottom-left");
    mapa.current = map;
    // Si el contenedor cambia de tamaño (pestaña oculta, giro del teléfono), el mapa se reacomoda.
    // Si solo cambió porque se abrió o cerró un panel junto al mapa (la ventana es la misma), lo que se ve
    // se queda en su lugar en la pantalla: sin moverse ni cambiar de zoom.
    let previo = caja.current.getBoundingClientRect();
    let ventana = [window.innerWidth, window.innerHeight];
    const ro = new ResizeObserver(() => {
      const r = caja.current?.getBoundingClientRect();
      const mismaVentana = window.innerWidth === ventana[0] && window.innerHeight === ventana[1];
      map.resize();
      if (r && mismaVentana && previo.width > 0 && r.width > 0) {
        const dx = r.left - previo.left + (r.width - previo.width) / 2;
        const dy = r.top - previo.top + (r.height - previo.height) / 2;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) map.panBy([dx, dy], { animate: false });
      }
      if (r) previo = r;
      ventana = [window.innerWidth, window.innerHeight];
    });
    ro.observe(caja.current);

    map.on("error", (e) => {
      const msg = String(e.error?.message ?? "");
      if (/fetch|network|tiles|style/i.test(msg)) setError("No se pudo cargar el mapa base. Revisa la conexión a internet.");
    });

    map.on("load", () => {
      map.addImage("flecha-ruta", flechaRuta(), { pixelRatio: 2 });
      for (const id of ["predio", "conos", "rutas", "recorrido", "gps"]) map.addSource(id, { type: "geojson", data: vacio });
      map.addLayer({ id: "gps-precision", type: "fill", source: "gps", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#2563EB", "fill-opacity": 0.12 } });
      map.addLayer({ id: "predio-relleno", type: "fill", source: "predio", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#0B1F3A", "fill-opacity": 0.1 } });
      map.addLayer({ id: "predio-borde", type: "line", source: "predio", paint: { "line-color": "#0B1F3A", "line-width": 3 } });
      // Franja invisible y ancha sobre el borde: para tomar un lado con el dedo o el cursor y moverlo.
      map.addLayer({ id: "predio-toque", type: "line", source: "predio", filter: ["!=", ["get", "lado"], true], paint: { "line-color": "#000000", "line-opacity": 0, "line-width": 18 } });
      map.addLayer({ id: "predio-lado-sel", type: "line", source: "predio", filter: ["==", ["get", "lado"], true], paint: { "line-color": "#F59E0B", "line-width": 6 } });
      map.addLayer({ id: "conos-relleno", type: "fill", source: "conos", filter: ["!=", ["get", "borde"], true], paint: { "fill-color": ["coalesce", ["get", "color"], "#1D4ED8"], "fill-opacity": ["case", ["has", "color"], ["case", ["get", "sel"], 0.42, 0.3], ["case", ["get", "sel"], 0.28, 0.16]] } });
      map.addLayer({ id: "conos-borde", type: "line", source: "conos", filter: ["!", ["has", "color"]], paint: { "line-color": "#1D4ED8", "line-width": 1.5, "line-opacity": 0.7 } });
      map.addLayer({ id: "rutas-linea", type: "line", source: "rutas", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": COLOR_RUTA, "line-width": 6 } });
      map.addLayer({ id: "rutas-flechas", type: "symbol", source: "rutas", layout: { "symbol-placement": "line", "symbol-spacing": 70, "icon-image": "flecha-ruta", "icon-size": 1.5, "icon-rotation-alignment": "map", "icon-allow-overlap": true } });
      map.addLayer({ id: "recorrido-linea", type: "line", source: "recorrido", paint: { "line-color": "#B7791F", "line-width": 3, "line-dasharray": [2, 1.5] } });
      map.addLayer({ id: "recorrido-puntos", type: "circle", source: "recorrido", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 6, "circle-color": "#B7791F", "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 2 } });
      map.addLayer({ id: "gps-punto", type: "circle", source: "gps", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 7, "circle-color": "#2563EB", "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 3 } });

      const td = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawLineStringMode({ styles: { lineStringColor: "#1B7F3B", lineStringWidth: 5, closingPointColor: "#1B7F3B", closingPointWidth: 8 } }),
        ],
      });
      td.start();
      td.on("finish", (id, ctx) => {
        const f = td.getSnapshotFeature(id);
        if (!f) return;
        if (ctx.mode === "linestring" && f.geometry.type === "LineString") {
          const linea = f.geometry.coordinates as LngLat[];
          td.removeFeatures([id]);
          cb.current.onRutaDibujada(linea);
        }
      });
      draw.current = td;
      // Arranca en el inmueble abierto (si la página se recargó) o mostrando toda la cartera.
      const abierto = cb.current.sel;
      const pts = cb.current.inmuebles.map(puntoInmueble).filter((p): p is LngLat => !!p);
      if (abierto && abierto.perimetro.length >= 3) {
        const b = abierto.perimetro.reduce((acc, v) => acc.extend([v.lng, v.lat]), new maplibregl.LngLatBounds([abierto.perimetro[0].lng, abierto.perimetro[0].lat], [abierto.perimetro[0].lng, abierto.perimetro[0].lat]));
        map.fitBounds(b, { padding: 90, maxZoom: 20, duration: 0 });
      } else if (abierto && puntoInmueble(abierto)) {
        map.jumpTo({ center: puntoInmueble(abierto)!, zoom: 18 });
      } else if (pts.length > 1) {
        const b = pts.reduce((acc, p) => acc.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
        map.fitBounds(b, { padding: 80, maxZoom: 11, duration: 0 });
      }
      setListo(true);
    });

    // Lejos del predio, las etiquetas de colindancias estorban: se ocultan.
    const alZoom = () => caja.current?.classList.toggle("plano-lejos", map.getZoom() < 16.5);
    map.on("zoom", alZoom);
    alZoom();

    // Mover un lado del predio (sin entrar a "Mover vértices"): doble clic sobre la línea y arrastrar;
    // se mueven sus dos esquinas. Un clic y arrastre normal desplaza el mapa.
    let ladoListo = -1;
    let listoDe = "";
    let ultimoLado: { lado: number; t: number } | null = null;
    const empezarLado = (e: maplibregl.MapLayerMouseEvent | maplibregl.MapLayerTouchEvent) => {
      const s = cb.current.sel;
      const h = cb.current.herramienta;
      if ((h !== "navegar" && h !== "editar") || !s || s.perimetro.length < 3) return;
      const oe = e.originalEvent as MouseEvent | TouchEvent;
      if ("touches" in oe && oe.touches.length > 1) return;
      if ("button" in oe && oe.button !== 0) return;
      const per = s.perimetro;
      let lado = -1;
      let mejor = Infinity;
      per.forEach((v, i) => {
        const w = per[(i + 1) % per.length];
        const a = map.project([v.lng, v.lat]);
        const b = map.project([w.lng, w.lat]);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((e.point.x - a.x) * dx + (e.point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(e.point.x - (a.x + t * dx), e.point.y - (a.y + t * dy));
        if (d < mejor) {
          mejor = d;
          lado = i;
        }
      });
      if (lado < 0 || mejor > 14) return;
      const ahora = performance.now();
      const doble = ultimoLado?.lado === lado && ahora - ultimoLado.t < 400;
      ultimoLado = doble ? null : { lado, t: ahora };
      if (listoDe !== s.id) ladoListo = -1;
      if (doble) {
        ladoListo = lado;
        listoDe = s.id;
        cb.current.onElegirLado(lado);
        map.getCanvas().style.cursor = "move";
      }
      if (ladoListo !== lado) {
        // No está listo: el mapa se desplaza; un toque sin arrastre solo elige el lado.
        ladoListo = -1;
        const p0 = e.point;
        const arriba = (ev: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
          map.off("mouseup", arriba);
          map.off("touchend", arriba);
          if (Math.hypot(ev.point.x - p0.x, ev.point.y - p0.y) < 4) cb.current.onElegirLado(lado);
        };
        map.on("mouseup", arriba);
        map.on("touchend", arriba);
        return;
      }
      e.preventDefault(); // que el mapa no se desplace
      const j = (lado + 1) % per.length;
      const ini = e.lngLat;
      const [o1, o2] = [per[lado], per[j]];
      // Los elementos pegados al lado (a menos de 12 px en pantalla: cámaras en la barda, accesos) se mueven con él.
      const pa = map.project([o1.lng, o1.lat]);
      const pb = map.project([o2.lng, o2.lat]);
      const pegados = (s.elementos ?? [])
        .filter((el) => {
          const q = map.project([el.lng, el.lat]);
          const dx = pb.x - pa.x;
          const dy = pb.y - pa.y;
          const t = Math.max(0, Math.min(1, ((q.x - pa.x) * dx + (q.y - pa.y) * dy) / (dx * dx + dy * dy || 1)));
          return Math.hypot(q.x - (pa.x + t * dx), q.y - (pa.y + t * dy)) <= 12;
        })
        .map((el) => ({ id: el.id, lng: el.lng, lat: el.lat }));
      const lienzo = map.getCanvas();
      let movio = false;
      const mover = (ev: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
        const dl = ev.lngLat.lng - ini.lng;
        const dt = ev.lngLat.lat - ini.lat;
        if (!movio && Math.hypot(ev.point.x - e.point.x, ev.point.y - e.point.y) < 4) return;
        movio = true;
        lienzo.style.cursor = "grabbing";
        cb.current.onMoverVertice(lado, [o1.lng + dl, o1.lat + dt]);
        cb.current.onMoverVertice(j, [o2.lng + dl, o2.lat + dt]);
        for (const el of pegados) cb.current.onMoverElemento(el.id, [el.lng + dl, el.lat + dt]);
      };
      const soltar = () => {
        map.off("mousemove", mover);
        map.off("touchmove", mover);
        map.off("mouseup", soltar);
        map.off("touchend", soltar);
        lienzo.style.cursor = "";
        if (!movio && !doble) cb.current.onElegirLado(lado);
      };
      map.on("mousemove", mover);
      map.on("touchmove", mover);
      map.on("mouseup", soltar);
      map.on("touchend", soltar);
    };
    // Un clic fuera de las líneas del predio desactiva la línea lista para moverse.
    const fueraDeLado = (e: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
      if (ladoListo >= 0 && map.getLayer("predio-toque") && !map.queryRenderedFeatures(e.point, { layers: ["predio-toque"] }).length) ladoListo = -1;
    };
    map.on("mousedown", fueraDeLado);
    map.on("touchstart", fueraDeLado);
    map.on("mousedown", "predio-toque", empezarLado);
    map.on("touchstart", "predio-toque", empezarLado);
    // El doble clic sobre una línea del predio la activa; no debe acercar el mapa.
    map.on("dblclick", "predio-toque", (e) => {
      const h = cb.current.herramienta;
      if (h === "navegar" || h === "editar") e.preventDefault();
    });
    map.on("mouseenter", "predio-toque", () => {
      const h = cb.current.herramienta;
      if (h === "navegar" || h === "editar") map.getCanvas().style.cursor = ladoListo >= 0 ? "move" : "pointer";
    });
    map.on("mouseleave", "predio-toque", () => {
      map.getCanvas().style.cursor = "";
    });

    map.on("click", (e) => {
      const h = cb.current.herramienta;
      if (h === "ubicar" || h === "vertices" || h === "medidas" || h === "hallazgo" || h.startsWith("simbolo:")) cb.current.onClicMapa([e.lngLat.lng, e.lngLat.lat]);
      else if (h === "editar" && e.originalEvent.target === map.getCanvas()) cb.current.onElegirVertice(null);
      else if (h === "navegar" && e.originalEvent.target === map.getCanvas()) {
        cb.current.onElegirElemento(null);
        cb.current.onElegirVertice(null);
        const enLado = map.getLayer("predio-toque") && map.queryRenderedFeatures(e.point, { layers: ["predio-toque"] }).length;
        if (!enLado) cb.current.onClicVacio?.();
      }
    });

    return () => {
      ro.disconnect();
      try {
        draw.current?.stop();
      } catch {
        /* ya detenido */
      }
      draw.current = null;
      map.remove();
      mapa.current = null;
    };
  }, []);

  // ── Fondo: OpenStreetMap, satélite de Esri o Google (solo en pantalla; Documento 04 §11 y §13) ──
  const { fondo } = props;
  const [derechos, setDerechos] = useState("");
  useEffect(() => {
    const map = mapa.current;
    if (!map || !listo) return;
    let vigente = true;
    const error = (e: Error) => vigente && cb.current.onErrorFondo(e.message);
    mostrarSatelite(map, false);
    mostrarGoogle(map, null);
    setDerechos("");
    if (fondo === "esri") {
      agregarSatelite(map, llaveEsri(), "gps-precision")
        .then(() => vigente && mostrarSatelite(map, true))
        .catch(error);
    } else if (fondo === "google_sat" || fondo === "google_mapa") {
      const llave = llaveGoogle();
      if (!llave) return;
      const tipo = fondo === "google_sat" ? "satellite" : "roadmap";
      const actualizar = () => {
        void derechosGoogle(map, llave, tipo).then((t) => vigente && setDerechos(t));
      };
      agregarGoogle(map, llave, tipo, "gps-precision")
        .then(() => {
          if (!vigente) return;
          mostrarGoogle(map, tipo);
          actualizar();
        })
        .catch(error);
      map.on("moveend", actualizar);
      return () => {
        vigente = false;
        map.off("moveend", actualizar);
      };
    }
    return () => {
      vigente = false;
    };
  }, [fondo, listo]);

  // ── Herramienta activa: modo de Terra Draw y cursor ──
  const { herramienta } = props;
  useEffect(() => {
    const td = draw.current;
    const map = mapa.current;
    if (!td || !map || !listo) return;
    map.getCanvas().style.cursor = herramienta === "ubicar" || herramienta === "vertices" || herramienta === "hallazgo" || herramienta.startsWith("simbolo:") ? "crosshair" : "";
    if (herramienta === "ruta") {
      td.setMode("linestring");
      return () => td.setMode("static");
    }
    td.setMode("static");
  }, [herramienta, listo]);

  // ── Capas del inmueble seleccionado ──
  const { sel: selCompleto, elementoSel, ladoSel, recorrido, gps, verSituacion, vision = "dia" } = props;
  // Filtro diagnóstico / propuesta: lo que no toca ver no se dibuja.
  const sel = useMemo(() => {
    if (!selCompleto || verSituacion === "todo") return selCompleto;
    const ver = (s?: string) => (verSituacion === "propuesta" ? s === "propuesto" : s !== "propuesto");
    return { ...selCompleto, elementos: selCompleto.elementos.filter((e) => ver(e.situacion)) };
  }, [selCompleto, verSituacion]);
  useEffect(() => {
    const map = mapa.current;
    if (!map || !listo) return;
    const fuente = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource | undefined;
    const per: LngLat[] = sel ? sel.perimetro.map((v) => [v.lng, v.lat]) : [];
    const featuresPredio: GeoJSON.Feature[] = [];
    if (per.length >= 3) featuresPredio.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...per, per[0]]] } });
    if (per.length >= 3 && ladoSel !== null && ladoSel < per.length) {
      featuresPredio.push({ type: "Feature", properties: { lado: true }, geometry: { type: "LineString", coordinates: [per[ladoSel], per[(ladoSel + 1) % per.length]] } });
    }
    fuente("predio")?.setData({ type: "FeatureCollection", features: featuresPredio });
    fuente("conos")?.setData({ type: "FeatureCollection", features: featuresConos(sel?.elementos ?? [], vision, elementoSel) });
    fuente("rutas")?.setData({
      type: "FeatureCollection",
      features: (sel?.rutas ?? []).map((r) => ({ type: "Feature", properties: { id: r.id }, geometry: { type: "LineString", coordinates: r.coords } })),
    });
    const rc: LngLat[] = recorrido.map((v) => [v.lng, v.lat]);
    fuente("recorrido")?.setData({
      type: "FeatureCollection",
      features: [
        ...(rc.length >= 2 ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: rc } }] : []),
        ...rc.map((c) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: c } })),
      ],
    });
    fuente("gps")?.setData(
      gps
        ? {
            type: "FeatureCollection",
            features: [
              { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [cono([gps.lng, gps.lat], 0, 360, Math.max(1, gps.precision), 40)] } },
              { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [gps.lng, gps.lat] } },
            ],
          }
        : vacio,
    );
  }, [sel, elementoSel, ladoSel, recorrido, gps, listo, herramienta, vision]);

  // ── Marcadores HTML: cartera, elementos, punta de la cámara y lados ──
  const marcadores = useRef(new Map<string, maplibregl.Marker>());
  const { verticeSel } = props;
  const arrastrando = useRef(new Set<string>());
  /** El clic que llega al soltar un arrastre no cuenta como toque (no deselecciona). */
  const vigia = useRef(crearVigiaArrastre());
  /**
   * Los toques sobre un marcador también le llegan al mapa: dos toques rápidos sobre un elemento
   * (elegir y soltar) acercarían el mapa. Mientras dura ese toque se apaga el acercamiento por doble toque.
   */
  const pausaZoom = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sinZoomPorToque = (el: HTMLElement) => {
    const pausar = () => {
      const m = mapa.current;
      if (!m) return;
      m.doubleClickZoom.disable();
      if (pausaZoom.current) clearTimeout(pausaZoom.current);
      pausaZoom.current = setTimeout(() => mapa.current?.doubleClickZoom.enable(), 600);
    };
    el.addEventListener("touchstart", pausar, { passive: true });
    el.addEventListener("dblclick", (ev) => ev.stopPropagation());
  };
  /** Mientras se arrastra un marcador, no se le cambia la posición desde el estado. */
  const vigilarArrastre = (m: maplibregl.Marker, clave: string) => {
    const deElemento = clave.startsWith("el:") || clave.startsWith("punta:");
    m.on("dragstart", () => {
      arrastrando.current.add(clave);
      if (deElemento) cb.current.onArrastrando?.(true);
    });
    m.on("dragend", () => {
      arrastrando.current.delete(clave);
      vigia.current.termino(clave);
      if (deElemento) cb.current.onArrastrando?.(false);
    });
    return m;
  };
  const { inmuebles } = props;
  useEffect(() => {
    const map = mapa.current;
    if (!map || !listo) return;
    const vivos = new Set<string>();
    const poner = (clave: string, lngLat: LngLat, crear: () => maplibregl.Marker, actualizar?: (m: maplibregl.Marker) => void) => {
      vivos.add(clave);
      let m = marcadores.current.get(clave);
      if (!m) {
        m = crear().setLngLat(lngLat).addTo(map);
        marcadores.current.set(clave, m);
      } else if (!arrastrando.current.has(clave)) {
        m.setLngLat(lngLat);
      }
      actualizar?.(m);
    };

    // Cartera: un marcador por inmueble, con el color del estado del proyecto (F-14).
    for (const inm of inmuebles) {
      const p = puntoInmueble(inm);
      if (!p) continue;
      if (sel?.id === inm.id && inm.perimetro.length >= 3) continue;
      const color = ESTADO_INFO[inm.estado].color;
      poner(
        `inm:${inm.id}`,
        p,
        () => {
          const el = elementoMarcador("", "plano-pin");
          el.addEventListener("click", (ev) => {
            ev.stopPropagation();
            cb.current.onElegirInmueble(el.dataset.id!);
          });
          return new maplibregl.Marker({ element: el, anchor: "bottom" });
        },
        (m) => {
          const el = m.getElement();
          el.dataset.id = inm.id;
          el.title = `${inm.nombre} · ${ESTADO_INFO[inm.estado].etiqueta}`;
          el.innerHTML = `<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 1C7.3 1 1 7.1 1 14.7 1 25 15 39 15 39s14-14 14-24.3C29 7.1 22.7 1 15 1z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="15" cy="15" r="5.5" fill="#fff"/></svg><span class="plano-pin-nombre">${inm.nombre.replace(/</g, "&lt;")}</span>`;
          el.classList.toggle("plano-pin-sel", sel?.id === inm.id);
        },
      );
    }

    // Elementos del inmueble seleccionado.
    for (const e of sel?.elementos ?? []) {
      const def = SIMBOLOS[e.tipo];
      poner(
        `el:${e.id}`,
        [e.lng, e.lat],
        () => {
          const el = elementoMarcador("", "plano-simbolo");
          el.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (vigia.current.esDeArrastre(`el:${e.id}`)) return;
            // Tocar el elemento ya elegido lo deselecciona (y cierra su ficha) sin mover el mapa.
            const id = alternarSeleccion(cb.current.elementoSel, el.dataset.id!);
            cb.current.onElegirElemento(id);
            if (!id) cb.current.onClicVacio?.();
          });
          // Dos toques seguidos alternan la selección; no deben acercar el mapa.
          sinZoomPorToque(el);
          const m = vigilarArrastre(new maplibregl.Marker({ element: el, draggable: true }), `el:${e.id}`);
          m.on("dragend", () => {
            const ll = m.getLngLat();
            cb.current.onMoverElemento(el.dataset.id!, [ll.lng, ll.lat]);
          });
          return m;
        },
        (m) => {
          const el = m.getElement();
          el.dataset.id = e.id;
          el.title = def.etiqueta;
          el.style.background = def.color;
          // Ícono del tipo; los personalizados llevan sus letras. Solo se reescribe si cambió el tipo.
          if (el.dataset.tipo !== e.tipo) {
            el.dataset.tipo = e.tipo;
            const svg = iconoSvg(e.tipo, 16);
            if (svg) el.innerHTML = svg;
            else el.textContent = def.glifo;
          }
          el.classList.toggle("plano-simbolo-sel", e.id === elementoSel);
          el.classList.toggle("plano-propuesto", e.situacion === "propuesto");
          el.classList.toggle("plano-retirar", e.situacion === "retirar");
          // Anillo de color si el elemento está en mal estado.
          el.style.boxShadow = e.condicion === "malo" || e.condicion === "no_funciona" ? `0 0 0 3px ${CONDICION_INFO[e.condicion].color}` : "";
          m.setDraggable(herramienta === "navegar");
        },
      );
      // Punta del cono: arrastrarla cambia dirección y alcance.
      if (e.camara && e.id === elementoSel) {
        const punta = destino([e.lng, e.lat], e.camara.alcance, e.camara.direccion);
        poner(
          `punta:${e.id}`,
          punta,
          () => {
            const el = elementoMarcador("", "plano-punta");
            el.title = "Arrastra para cambiar dirección y alcance";
            const m = vigilarArrastre(new maplibregl.Marker({ element: el, draggable: true }), `punta:${e.id}`);
            m.on("drag", () => {
              const ll = m.getLngLat();
              const cam = cb.current.sel?.elementos.find((x) => x.id === el.dataset.id);
              if (!cam) return;
              const c: LngLat = [cam.lng, cam.lat];
              cb.current.onCamara(cam.id, {
                direccion: Math.round(rumbo(c, [ll.lng, ll.lat])),
                alcance: Math.max(1, Math.round(distancia(c, [ll.lng, ll.lat]) * 10) / 10),
              });
            });
            return m;
          },
          (m) => {
            m.getElement().dataset.id = e.id;
          },
        );
      }
    }

    // Edición del predio, solo en "Editar contorno": un punto por vértice (arrastrar, o tocar para elegirlo)
    // y un "+" a la mitad de cada lado. Fuera de ese modo el contorno es solo línea, para que las manijas
    // no estorben al poner cámaras en las esquinas.
    if (sel && herramienta === "editar" && sel.perimetro.length >= 3) {
      const per = sel.perimetro;
      per.forEach((v, i) => {
        poner(
          `vert:${i}`,
          [v.lng, v.lat],
          () => {
            const el = elementoMarcador("", "plano-vertice");
            el.addEventListener("click", (ev) => {
              ev.stopPropagation();
              cb.current.onElegirVertice(Number(el.dataset.i));
            });
            const m = vigilarArrastre(new maplibregl.Marker({ element: el, draggable: true }), `vert:${i}`);
            m.on("dragstart", () => cb.current.onElegirVertice(Number(el.dataset.i)));
            m.on("drag", () => {
              const ll = m.getLngLat();
              cb.current.onMoverVertice(Number(el.dataset.i), [ll.lng, ll.lat]);
            });
            return m;
          },
          (m) => {
            const el = m.getElement();
            el.dataset.i = String(i);
            el.textContent = String(i + 1);
            el.classList.toggle("plano-vertice-sel", verticeSel === i);
          },
        );
        const w = per[(i + 1) % per.length];
        // Sin "Mover vértices", el "+" aparece solo en los dos lados del vértice elegido.
        if (herramienta !== "editar" && verticeSel !== i && verticeSel !== (i + 1) % per.length) return;
        poner(
          `medio:${i}`,
          [(v.lng + w.lng) / 2, (v.lat + w.lat) / 2],
          () => {
            const el = elementoMarcador("+", "plano-medio");
            el.title = "Agregar un vértice aquí";
            el.addEventListener("click", (ev) => {
              ev.stopPropagation();
              const k = Number(el.dataset.i);
              const vs = cb.current.sel?.perimetro ?? [];
              const a = vs[k];
              const b = vs[(k + 1) % Math.max(1, vs.length)];
              if (a && b) cb.current.onInsertarVertice(k + 1, [(a.lng + b.lng) / 2, (a.lat + b.lat) / 2]);
            });
            return new maplibregl.Marker({ element: el });
          },
          (m) => {
            m.getElement().dataset.i = String(i);
          },
        );
      });
    }

    // Hallazgos: rombo con el color de la severidad.
    for (const h of selCompleto?.hallazgos ?? []) {
      if (h.lng === undefined || h.lat === undefined) continue;
      poner(
        `hal:${h.id}`,
        [h.lng, h.lat],
        () => {
          // El rombo va en un hijo: girar el propio marcador movería su posición en el mapa.
          const el = elementoMarcador('<span class="plano-hallazgo-rombo">!</span>', "plano-hallazgo");
          el.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const id = alternarSeleccion(cb.current.hallazgoSel, el.dataset.id!);
            cb.current.onElegirHallazgo(id);
            if (!id) cb.current.onClicVacio?.();
          });
          sinZoomPorToque(el);
          return new maplibregl.Marker({ element: el, offset: [14, -14] });
        },
        (m) => {
          const el = m.getElement();
          el.dataset.id = h.id;
          el.title = h.titulo || "Hallazgo";
          (el.firstElementChild as HTMLElement).style.background = h.severidad ? SEVERIDAD_INFO[h.severidad].color : "#B42318";
          el.classList.toggle("plano-hallazgo-sel", props.hallazgoSel === h.id);
        },
      );
    }

    // Elemento por colocar: se ve dónde quedará antes de confirmar.
    const pend = props.pendiente;
    if (pend) {
      poner(
        "pendiente",
        pend.lngLat,
        () => elementoMarcadorMarker(elementoMarcador("", "plano-simbolo plano-pendiente")),
        (m) => {
          m.setLngLat(pend.lngLat);
          const el = m.getElement();
          const def = SIMBOLOS[pend.tipo];
          el.style.background = def?.color ?? "#667085";
          if (el.dataset.tipo !== pend.tipo) {
            el.dataset.tipo = pend.tipo;
            const svg = iconoSvg(pend.tipo, 16);
            if (svg) el.innerHTML = svg;
            else el.textContent = def?.glifo ?? "?";
          }
        },
      );
    }

    // Etiqueta de cada lado del predio con su colindancia.
    if (sel && sel.perimetro.length >= 3 && herramienta !== "editar") {
      const ls = lados(sel.perimetro.map((v) => [v.lng, v.lat]));
      // Cada lado muestra la cara del predio a la que pertenece (N, S, O, P) y el tipo de colindancia de esa cara.
      const caraDe = new Map<number, ReturnType<typeof carasColindancias>[number]>();
      for (const c of carasColindancias(ls, sel.colindancias, sel.colindanciasCara)) for (const i of c.indices) caraDe.set(i, c);
      for (const l of ls) {
        const g = caraDe.get(l.indice);
        const col = g?.colindancia ?? {};
        poner(
          `lado:${l.indice}`,
          l.medio,
          () => {
            const el = elementoMarcador("", "plano-lado");
            el.addEventListener("click", (ev) => {
              ev.stopPropagation();
              cb.current.onElegirLado(Number(el.dataset.i));
            });
            return new maplibregl.Marker({ element: el });
          },
          (m) => {
            const el = m.getElement();
            // Hacia afuera del predio, para no tapar lo que está sobre el lado.
            const r = (l.rumboExterior * Math.PI) / 180;
            m.setOffset([Math.sin(r) * 26, -Math.cos(r) * 26]);
            el.dataset.i = String(l.indice);
            el.textContent = `${g ? CARA_CORTA[g.cara] : ORIENTACION_CORTA[l.orientacion]}${col.tipo ? ` · ${TIPO_COLINDANCIA_ETIQUETA[col.tipo]}` : ""} · ${Math.round(l.largo * 10) / 10} m`;
            el.classList.toggle("plano-lado-sel", ladoSel !== null && (g?.indices.includes(ladoSel) ?? ladoSel === l.indice));
          },
        );
      }
    }

    for (const [clave, m] of marcadores.current) {
      if (!vivos.has(clave)) {
        m.remove();
        marcadores.current.delete(clave);
      }
    }
  }, [inmuebles, sel, selCompleto, elementoSel, ladoSel, herramienta, listo, verticeSel, props.hallazgoSel, props.pendiente]);

  // ── Navegación tipo Prezi (F-15) ──
  useImperativeHandle(
    ref,
    () => ({
      volarCartera() {
        const map = mapa.current;
        if (!map) return;
        viaje.current++;
        const pts = cb.current.inmuebles.map(puntoInmueble).filter((p): p is LngLat => !!p);
        if (!pts.length) {
          map.flyTo({ center: MORELOS, zoom: 8.6, duration: 2200, essential: true });
          return;
        }
        const b = pts.reduce((acc, p) => acc.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
        map.fitBounds(b, { padding: 70, maxZoom: 11, duration: 2400, linear: false, essential: true });
      },
      volarMunicipio(inm) {
        const map = mapa.current;
        const p = puntoInmueble(inm);
        if (!map || !p) return;
        viaje.current++;
        map.flyTo({ center: p, zoom: 13, duration: 2200, curve: 1.5, essential: true });
      },
      volarInmueble(inm, viaMunicipio = false) {
        const map = mapa.current;
        const p = puntoInmueble(inm);
        if (!map || !p) return;
        const mio = ++viaje.current;
        const final = () => {
          if (mio !== viaje.current) return;
          if (inm.perimetro.length >= 3) {
            const b = inm.perimetro.reduce((acc, v) => acc.extend([v.lng, v.lat]), new maplibregl.LngLatBounds([inm.perimetro[0].lng, inm.perimetro[0].lat], [inm.perimetro[0].lng, inm.perimetro[0].lat]));
            map.fitBounds(b, { padding: 90, maxZoom: 20, duration: 2200, linear: false, essential: true });
          } else {
            map.flyTo({ center: p, zoom: 18, duration: 2200, essential: true });
          }
        };
        if (viaMunicipio && map.getZoom() < 11.5) {
          map.flyTo({ center: p, zoom: 13, duration: 2000, curve: 1.6, essential: true });
          map.once("moveend", () => setTimeout(final, 250));
        } else {
          final();
        }
      },
      volarA(p, zoom = 20.5) {
        viaje.current++;
        mapa.current?.flyTo({ center: p, zoom, duration: 1800, essential: true });
      },
      mostrarPunto(p, tapadoAbajo) {
        const m = mapa.current;
        if (!m || m.isMoving()) return;
        const caja = m.getContainer().getBoundingClientRect();
        const abajo = Math.min(caja.height, window.innerHeight - tapadoAbajo - caja.top);
        const arriba = 64; // botones de arriba del mapa
        const y = m.project(p).y;
        if (abajo - arriba < 80 || (y >= arriba && y <= abajo - 24)) return;
        m.panBy([0, y - (arriba + abajo) / 2], { duration: 350 });
      },
      centro() {
        const c = mapa.current?.getCenter();
        return c ? [c.lng, c.lat] : MORELOS;
      },
    }),
    [],
  );

  return (
    <div className="mapa-inmuebles relative h-full w-full">
      {cajaExtra && props.controlExtra ? createPortal(props.controlExtra, cajaExtra) : null}
      <div ref={caja} className="h-full w-full" />
      {derechos !== "" || fondo === "google_sat" || fondo === "google_mapa" ? (
        <div className="pointer-events-none absolute bottom-7 right-2 rounded bg-white/90 px-1.5 py-0.5 text-[10.5px] text-[#3C4043]" aria-label="Google Maps">
          <b>Google Maps</b>
          {derechos && ` · ${derechos}`}
        </div>
      ) : null}
      {error && (
        <div role="alert" className="absolute left-1/2 top-3 -translate-x-1/2 rounded-md bg-pn-alerta px-3 py-2 text-[13px] text-white shadow">
          {error}
        </div>
      )}
    </div>
  );
});
