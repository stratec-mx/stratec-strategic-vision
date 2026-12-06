import { describe, expect, it } from "vitest";
import { MODULOS, esProduccion, migas } from "./panelNav";

describe("menú del panel", () => {
  it("tiene los módulos del diseño en su orden", () => {
    expect(MODULOS.map((m) => m.label)).toEqual([
      "Panel general", "Clientes", "Prospectos", "Proyectos", "Inmuebles y sedes", "Inspecciones y diagnósticos",
      "Análisis de riesgos", "Planes de tratamiento", "Cotizaciones", "Documentos", "Agenda", "Analítica", "Conversaciones", "Configuración",
    ]);
  });
  it("ningún módulo queda \"En preparación\": los tres de M-DESR ya abren su pantalla", () => {
    expect(MODULOS.filter((m) => "enPreparacion" in m)).toEqual([]);
    expect(MODULOS.map((m) => m.to)).toEqual(expect.arrayContaining(["/app/inspecciones", "/app/riesgos", "/app/tratamiento"]));
  });
  it("Conversaciones solo aparece para el Administrador", () => {
    expect(MODULOS.filter((m) => m.soloAdmin).map((m) => m.to)).toEqual(["/app/conversaciones"]);
  });
  it("arma la ruta de navegación", () => {
    expect(migas("/app")).toEqual([{ label: "Inicio", to: "/app" }, { label: "Panel general" }]);
    expect(migas("/app/leads").map((m) => m.label)).toEqual(["Inicio", "Prospectos"]);
    expect(migas("/app/documents/abc").map((m) => m.label)).toEqual(["Inicio", "Documentos", "Detalle"]);
    expect(migas("/app/proyectos/abc").map((m) => m.label)).toEqual(["Inicio", "Proyectos", "Detalle"]);
  });
  it("distingue producción del proyecto de prueba", () => {
    expect(esProduccion("https://xtfsqdwkbsghkzszpisz.supabase.co")).toBe(true);
    expect(esProduccion("https://otroproyecto.supabase.co")).toBe(false);
    expect(esProduccion("https://xtfsqdwkbsghkzszpisz.evil.example.com")).toBe(false);
    expect(esProduccion(undefined)).toBe(false);
  });
});
