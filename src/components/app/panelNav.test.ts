import { describe, expect, it } from "vitest";
import { MODULOS, esProduccion, migas } from "./panelNav";

describe("menú del panel", () => {
  it("tiene los módulos del diseño en su orden", () => {
    expect(MODULOS.map((m) => m.label)).toEqual([
      "Panel general", "Clientes", "Prospectos", "Proyectos", "Inmuebles y sedes",
      "Cotizaciones", "Documentos", "Agenda", "Analítica", "Conversaciones", "Configuración",
    ]);
  });
  it("diagnóstico, riesgos y tratamiento ya no son entradas del menú: están dentro de cada proyecto, por pasos", () => {
    expect(MODULOS.filter((m) => "enPreparacion" in m)).toEqual([]);
    const rutas = MODULOS.map((m) => m.to);
    for (const r of ["/app/inspecciones", "/app/riesgos", "/app/tratamiento"]) expect(rutas).not.toContain(r);
    expect(rutas).toEqual(expect.arrayContaining(["/app/proyectos", "/app/inmuebles", "/app/documents"]));
  });
  it("Conversaciones solo aparece para el Administrador", () => {
    expect(MODULOS.filter((m) => m.soloAdmin).map((m) => m.to)).toEqual(["/app/conversaciones"]);
  });
  it("arma la ruta de navegación", () => {
    expect(migas("/app")).toEqual([{ label: "Inicio", to: "/app" }, { label: "Panel general" }]);
    expect(migas("/app/leads").map((m) => m.label)).toEqual(["Inicio", "Prospectos"]);
    expect(migas("/app/documents/abc").map((m) => m.label)).toEqual(["Inicio", "Documentos", "Detalle"]);
    expect(migas("/app/proyectos/abc").map((m) => m.label)).toEqual(["Inicio", "Proyectos", "Detalle"]);
    expect(migas("/app/proyectos/abc/riesgos").map((m) => m.label)).toEqual(["Inicio", "Proyectos", "Detalle"]);
    // Las vistas generales siguen con nombre aunque no estén en el menú.
    expect(migas("/app/riesgos").map((m) => m.label)).toEqual(["Inicio", "Riesgos de todos los proyectos"]);
  });
  it("distingue producción del proyecto de prueba", () => {
    expect(esProduccion("https://xtfsqdwkbsghkzszpisz.supabase.co")).toBe(true);
    expect(esProduccion("https://otroproyecto.supabase.co")).toBe(false);
    expect(esProduccion("https://xtfsqdwkbsghkzszpisz.evil.example.com")).toBe(false);
    expect(esProduccion(undefined)).toBe(false);
  });
});
