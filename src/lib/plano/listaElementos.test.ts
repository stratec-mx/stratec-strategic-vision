import { describe, expect, it } from "vitest";
import { agruparElementos, normalizar } from "./listaElementos";
import { datosIniciales, type Inmueble } from "./inmuebles";

const bodega = (): Inmueble => datosIniciales().inmuebles.find((i) => i.nombre.startsWith("Bodega"))!;

describe("lista de elementos del mapa", () => {
  it("agrupa por tipo y numera cada elemento", () => {
    const inm = bodega();
    const grupos = agruparElementos(inm);
    const total = grupos.reduce((n, g) => n + g.filas.length, 0);
    expect(total).toBe(inm.elementos.length + (inm.hallazgos ?? []).filter((h) => h.lng !== undefined).length);
    const camaras = grupos.find((g) => g.tipo === "camara")!;
    expect(camaras.filas.map((f) => f.texto)).toEqual(camaras.filas.map((_, k) => `Cámara ${k + 1}`));
    // En orden alfabético por tipo.
    const tipos = grupos.filter((g) => g.clave !== "hallazgos").map((g) => g.etiqueta);
    expect(tipos).toEqual([...tipos].sort((a, b) => a.localeCompare(b, "es")));
  });
  it("busca sin importar acentos ni mayúsculas, también en la nota", () => {
    const inm = bodega();
    inm.elementos[0] = { ...inm.elementos[0], nota: "Junto al Portón" };
    const camaras = agruparElementos(inm, "CAMARA").find((g) => g.tipo === "camara");
    expect(camaras?.filas.length).toBe(inm.elementos.filter((e) => e.tipo === "camara").length);
    expect(agruparElementos(inm, "extintor").some((g) => g.tipo === "camara")).toBe(false);
    const porNota = agruparElementos(inm, "porton");
    expect(porNota.flatMap((g) => g.filas.map((f) => f.id))).toContain(inm.elementos[0].id);
    expect(agruparElementos(inm, "zzz")).toEqual([]);
  });
  it("pone los hallazgos ubicados al final", () => {
    const inm = { ...bodega(), hallazgos: [{ id: "h1", titulo: "Extintor vencido", fecha: "", fotos: [], estado: "propuesta" as const, lng: -99.19, lat: 18.89 }, { id: "h2", titulo: "Sin lugar", fecha: "", fotos: [], estado: "propuesta" as const }] };
    const grupos = agruparElementos(inm);
    const ultimo = grupos[grupos.length - 1];
    expect(ultimo.clave).toBe("hallazgos");
    expect(ultimo.filas.map((f) => f.id)).toEqual(["h1"]);
  });
  it("normaliza el texto", () => {
    expect(normalizar("  Cámara ÑANDÚ ")).toBe("camara nandu");
  });
});
