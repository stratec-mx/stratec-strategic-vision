import { afterEach, describe, expect, it } from "vitest";
import {
  cargarCatalogoCamaras, catalogoCamarasCargado, OPCIONES_PERFIL, PERFILES_CAMARA, perfilCamara, quitarCatalogoCamaras, validarCatalogo,
} from "./camaraCatalogo";
import { opticaCamara } from "./camaraOptica";
import { FICHAS } from "./simbolos";

const ejemplo = {
  catalogo: "Marca de prueba 2026",
  perfiles: [
    { nombre: "Marca X1 · Turret 4 MP · 2.8 mm", ficha: { tipo_camara: "Turret", megapixeles: "4 MP", lente_mm: 2.8, apertura_h: 103, alcance_ir_m: 30 } },
    { nombre: "Sin resolución", ficha: { lente_mm: 4 } },
    { nombre: "Con datos raros", ficha: { megapixeles: "2 MP (1080p)", lente_mm: 4, "<script>": "x", precio: { usd: 10 } } },
    { nombre: "Marca X1 · Turret 4 MP · 2.8 mm", ficha: { megapixeles: "4 MP" } },
  ],
};

describe("catálogo de cámaras cargado desde archivo", () => {
  afterEach(() => quitarCatalogoCamaras());

  it("valida: descarta modelos sin resolución, duplicados y datos que no son simples", () => {
    const cat = validarCatalogo(ejemplo);
    expect(typeof cat).not.toBe("string");
    if (typeof cat === "string") return;
    expect(cat.perfiles.map((p) => p.nombre)).toEqual(["Marca X1 · Turret 4 MP · 2.8 mm", "Con datos raros"]);
    expect(cat.perfiles[1].ficha).toEqual({ megapixeles: "2 MP (1080p)", lente_mm: 4 });
    expect(validarCatalogo({ perfiles: [] })).toMatch(/no trae modelos/);
    expect(validarCatalogo("hola")).toMatch(/no es un catálogo/);
  });

  it("al cargar, los modelos aparecen en la ficha y el perfil calcula el cono", () => {
    const base = PERFILES_CAMARA.length;
    const r = cargarCatalogoCamaras(ejemplo);
    expect(r).toEqual({ ok: true, catalogo: "Marca de prueba 2026", modelos: 2 });
    expect(PERFILES_CAMARA).toHaveLength(base + 2);
    const campo = FICHAS.camara!.find((c) => c.clave === "perfil");
    expect(campo?.tipo === "opcion" && campo.opciones).toContain("Marca X1 · Turret 4 MP · 2.8 mm");
    expect(OPCIONES_PERFIL).toHaveLength(base + 2);
    expect(opticaCamara(perfilCamara("Marca X1 · Turret 4 MP · 2.8 mm")!.ficha).angulo).toBe(103);
    expect(catalogoCamarasCargado()).toEqual({ catalogo: "Marca de prueba 2026", modelos: 2 });
    expect(JSON.parse(localStorage.getItem("stratec.plano.catalogoCamaras.v1")!).catalogo).toBe("Marca de prueba 2026");
  });

  it("al quitarlo vuelven solo los perfiles genéricos", () => {
    const base = PERFILES_CAMARA.length;
    cargarCatalogoCamaras(ejemplo);
    quitarCatalogoCamaras();
    expect(PERFILES_CAMARA).toHaveLength(base);
    expect(catalogoCamarasCargado()).toBeNull();
    expect(localStorage.getItem("stratec.plano.catalogoCamaras.v1")).toBeNull();
  });
});
