import { describe, expect, it } from "vitest";
import { ATRIBUCION_ESRI, capasDeImagen, capasSinLlave, teselasLocales } from "./satelite";

describe("satélite de Esri", () => {
  it("toma solo las capas de imagen y les pone la atribución obligatoria", () => {
    const { fuentes, capas } = capasDeImagen({
      sources: {
        imagery: { type: "raster", tiles: ["https://ejemplo/{z}/{y}/{x}"], tileSize: 256 },
        labels: { type: "vector", url: "https://ejemplo/labels" },
      },
      layers: [
        { id: "World Imagery", type: "raster", source: "imagery" },
        { id: "Etiquetas", type: "symbol", source: "labels", "source-layer": "x" },
      ],
    });
    expect(capas.map((c) => c.id)).toEqual(["esri-sat-World Imagery"]);
    expect(Object.keys(fuentes)).toEqual(["esri-sat-imagery"]);
    expect((fuentes["esri-sat-imagery"] as { attribution?: string }).attribution).toBe(ATRIBUCION_ESRI);
  });

  it("sin capas de imagen no devuelve nada", () => {
    expect(capasDeImagen({ layers: [] }).capas).toHaveLength(0);
  });

  it("sin llave: imagen, calles y lugares en ese orden, con atribución en la imagen", () => {
    const { fuentes, capas } = capasSinLlave();
    expect(capas.map((c) => c.id)).toEqual(["esri-sat-imagen", "esri-sat-calles", "esri-sat-lugares"]);
    const imagen = fuentes["esri-sat-imagen"] as { tiles: string[]; attribution?: string; maxzoom?: number };
    expect(imagen.tiles[0]).toContain("World_Imagery/MapServer/tile/{z}/{y}/{x}");
    expect(imagen.attribution).toBe(ATRIBUCION_ESRI);
    expect(imagen.maxzoom).toBe(19);
  });

  it("teselas bajo el croquis: cubren la caja con margen, sin huecos y en el nivel 19", () => {
    const origen: [number, number] = [-99.2342, 18.9186];
    const t = teselasLocales(origen, { minX: 0, minY: 0, maxX: 40, maxY: 25 });
    expect(t.length).toBeGreaterThan(0);
    expect(t.length).toBeLessThanOrEqual(64);
    expect(t.every((x) => x.url.includes("/World_Imagery/MapServer/tile/19/"))).toBe(true);
    expect(Math.min(...t.map((x) => x.x))).toBeLessThanOrEqual(-30);
    expect(Math.min(...t.map((x) => x.y))).toBeLessThanOrEqual(-30);
    expect(Math.max(...t.map((x) => x.x + x.w))).toBeGreaterThanOrEqual(70);
    expect(Math.max(...t.map((x) => x.y + x.h))).toBeGreaterThanOrEqual(55);
    expect(t.every((x) => x.w > 60 && x.w < 90 && x.h > 60 && x.h < 90)).toBe(true);
  });

  it("un predio enorme baja de nivel para no pedir demasiadas teselas", () => {
    const t = teselasLocales([-99.2342, 18.9186], { minX: 0, minY: 0, maxX: 2000, maxY: 2000 });
    expect(t.length).toBeLessThanOrEqual(64);
    expect(t[0].url).not.toContain("/tile/19/");
  });
});
