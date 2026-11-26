import { describe, expect, it } from "vitest";
import { AREAS_COMUNES, MUNICIPIOS_MORELOS, RIESGOS_CATALOGO, areasParaHallazgos, separarTratamiento, unirTratamiento } from "./documentCatalogos";
import { ejemploTemixco } from "./plano/ejemplos";

describe("listas de opciones de Documentos", () => {
  it("tiene los 36 municipios de Morelos sin repetir", () => {
    expect(MUNICIPIOS_MORELOS).toHaveLength(36);
    expect(new Set(MUNICIPIOS_MORELOS).size).toBe(36);
  });
  it("no repite riesgos entre grupos", () => {
    const todos = RIESGOS_CATALOGO.flatMap((g) => g.opciones);
    expect(new Set(todos).size).toBe(todos.length);
  });
  it("separa y une el tratamiento sin perder lo escrito antes", () => {
    expect(separarTratamiento("Reducir: botón de pánico")).toEqual({ estrategia: "Reducir", detalle: "botón de pánico" });
    expect(separarTratamiento("aceptar y monitorear")).toEqual({ estrategia: "Aceptar", detalle: "y monitorear" });
    expect(separarTratamiento("Instalar cámaras")).toEqual({ detalle: "Instalar cámaras" });
    expect(unirTratamiento("Transferir", "póliza de seguro")).toBe("Transferir: póliza de seguro");
    expect(unirTratamiento("Evitar", "")).toBe("Evitar");
    expect(unirTratamiento(undefined, "texto libre")).toBe("texto libre");
  });
  it("pone primero las áreas del croquis y no repite", () => {
    const a = areasParaHallazgos(ejemploTemixco());
    expect(a.length).toBeGreaterThan(AREAS_COMUNES.length);
    expect(new Set(a.map((x) => x.toLowerCase())).size).toBe(a.length);
    expect(areasParaHallazgos()).toEqual(AREAS_COMUNES);
  });
});
