// Fondo satelital de Esri, SOLO en pantalla (Documento 04 §11).
// - Con llave de ArcGIS Location Platform (VITE_ARCGIS_API_KEY, permiso premium:user:basemaps) usa el
//   estilo oficial de mapas base.
// - Sin llave (decisión del titular, 4-dic-2026) usa el servicio de teselas público World Imagery,
//   con calles y nombres de lugares de Esri encima, para que siempre haya satélite.
// - La lámina en PDF nunca usa esta imagen: va con OpenStreetMap.
// - La atribución es obligatoria y no se puede ocultar.

import { aLocal, deLocal, type LngLat } from "./geo";
import type { Map as MapaLibre, LayerSpecification, SourceSpecification } from "maplibre-gl";

export const ATRIBUCION_ESRI = "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community";
const ESTILO_IMAGERY = "https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery";
const PREFIJO = "esri-sat-";

/** Llave pública de Esri configurada en el despliegue (o cadena vacía si no hay). */
export const llaveEsri = (): string => (import.meta.env.VITE_ARCGIS_API_KEY as string | undefined)?.trim() ?? "";

interface EstiloEsri {
  sources?: Record<string, SourceSpecification>;
  layers?: LayerSpecification[];
}

/**
 * Toma del estilo de Esri solo las capas de imagen (raster) y las fuentes que usan,
 * con nombres propios y la atribución obligatoria. Función pura, para poder probarla.
 */
export function capasDeImagen(estilo: EstiloEsri): { fuentes: Record<string, SourceSpecification>; capas: LayerSpecification[] } {
  const fuentes: Record<string, SourceSpecification> = {};
  const capas: LayerSpecification[] = [];
  for (const capa of estilo.layers ?? []) {
    if (capa.type !== "raster") continue;
    const origen = (capa as { source?: string }).source;
    const fuente = origen ? estilo.sources?.[origen] : undefined;
    if (!origen || !fuente || fuente.type !== "raster") continue;
    const id = `${PREFIJO}${origen}`;
    fuentes[id] = { ...fuente, attribution: ATRIBUCION_ESRI };
    capas.push({ ...capa, id: `${PREFIJO}${capa.id}`, source: id, layout: { ...(capa.layout ?? {}), visibility: "visible" } } as LayerSpecification);
  }
  return { fuentes, capas };
}

const TESELAS = "https://server.arcgisonline.com/ArcGIS/rest/services";
/** Imagen satelital y, encima, calles y nombres de lugares (servicio público de teselas de Esri). */
export const CAPAS_SIN_LLAVE: { id: string; servicio: string }[] = [
  { id: "imagen", servicio: "World_Imagery" },
  { id: "calles", servicio: "Reference/World_Transportation" },
  { id: "lugares", servicio: "Reference/World_Boundaries_and_Places" },
];

/** Satélite sin llave: teselas raster hasta el nivel 19 (más cerca, se amplía la última imagen). */
export function capasSinLlave(): { fuentes: Record<string, SourceSpecification>; capas: LayerSpecification[] } {
  const fuentes: Record<string, SourceSpecification> = {};
  const capas: LayerSpecification[] = [];
  for (const c of CAPAS_SIN_LLAVE) {
    const id = `${PREFIJO}${c.id}`;
    fuentes[id] = {
      type: "raster",
      tiles: [`${TESELAS}/${c.servicio}/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
      maxzoom: 19,
      ...(c.id === "imagen" ? { attribution: ATRIBUCION_ESRI } : {}),
    };
    capas.push({ id, type: "raster", source: id, layout: { visibility: "visible" } } as LayerSpecification);
  }
  return { fuentes, capas };
}

/** Agrega la imagen satelital debajo de las capas propias (`antesDe`). Lanza un error si no se pudo. */
export async function agregarSatelite(map: MapaLibre, llave: string, antesDe?: string): Promise<void> {
  if (map.getLayer(`${PREFIJO}listo`)) return;
  if (!llave) {
    const { fuentes, capas } = capasSinLlave();
    for (const [id, f] of Object.entries(fuentes)) if (!map.getSource(id)) map.addSource(id, f);
    for (const c of capas) if (!map.getLayer(c.id)) map.addLayer(c, antesDe && map.getLayer(antesDe) ? antesDe : undefined);
    map.addLayer({ id: `${PREFIJO}listo`, type: "background", paint: { "background-opacity": 0 } }, capas[0].id);
    return;
  }
  const r = await fetch(`${ESTILO_IMAGERY}?token=${encodeURIComponent(llave)}`);
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "La llave de Esri no es válida o no tiene permiso de mapas base." : "Esri no respondió.");
  const { fuentes, capas } = capasDeImagen((await r.json()) as EstiloEsri);
  if (!capas.length) throw new Error("El estilo de Esri no trajo imagen satelital.");
  for (const [id, f] of Object.entries(fuentes)) if (!map.getSource(id)) map.addSource(id, f);
  for (const c of capas) if (!map.getLayer(c.id)) map.addLayer(c, antesDe && map.getLayer(antesDe) ? antesDe : undefined);
  // Marca para no volver a cargar (capa vacía, invisible).
  map.addLayer({ id: `${PREFIJO}listo`, type: "background", paint: { "background-opacity": 0 } }, capas[0].id);
}

/** Muestra u oculta la imagen satelital ya cargada. */
export function mostrarSatelite(map: MapaLibre, visible: boolean) {
  for (const capa of map.getStyle()?.layers ?? []) {
    if (capa.id.startsWith(PREFIJO) && capa.id !== `${PREFIJO}listo`) map.setLayoutProperty(capa.id, "visibility", visible ? "visible" : "none");
  }
}

// ───────────────────────── Satélite debajo del croquis ─────────────────────────

/** Una tesela de World Imagery ya colocada en metros del marco del predio (x al oriente, y al sur). */
export interface TeselaLocal {
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const teselaX = (lng: number, z: number) => ((lng + 180) / 360) * 2 ** z;
const teselaY = (lat: number, z: number) => {
  const f = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(f) + 1 / Math.cos(f)) / Math.PI) / 2) * 2 ** z;
};
const lngDeTesela = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const latDeTesela = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

/**
 * Teselas satelitales que cubren una caja (en metros, marco local con origen `origen`), con un margen.
 * Usa el nivel 19 y baja de nivel si harían falta más de `maximo` teselas. Función pura.
 */
export function teselasLocales(
  origen: LngLat,
  caja: { minX: number; minY: number; maxX: number; maxY: number },
  margen = 30,
  maximo = 64,
): TeselaLocal[] {
  const no = deLocal(origen, { x: caja.minX - margen, y: caja.minY - margen });
  const se = deLocal(origen, { x: caja.maxX + margen, y: caja.maxY + margen });
  for (let z = 19; z >= 14; z--) {
    const x0 = Math.floor(teselaX(no[0], z));
    const x1 = Math.floor(teselaX(se[0], z));
    const y0 = Math.floor(teselaY(no[1], z));
    const y1 = Math.floor(teselaY(se[1], z));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > maximo && z > 14) continue;
    const r: TeselaLocal[] = [];
    for (let tx = x0; tx <= x1; tx++) {
      for (let ty = y0; ty <= y1; ty++) {
        const a = aLocal(origen, [lngDeTesela(tx, z), latDeTesela(ty, z)]);
        const b = aLocal(origen, [lngDeTesela(tx + 1, z), latDeTesela(ty + 1, z)]);
        r.push({ url: `${TESELAS}/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`, x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y });
      }
    }
    return r;
  }
  return [];
}
