import { describe, expect, it } from "vitest";
import { aperturaHorizontal, aplicarFichaCamara, bandasCamara, opticaCamara, resumenOptica } from "./camaraOptica";
import { PERFILES_CAMARA } from "./camaraCatalogo";
import { sectorAnular } from "./geo";
import { sectorLocal } from "./croquis";
import { CAMARA_INICIAL, type Ficha } from "./simbolos";

describe("óptica de cámaras", () => {
  it("calcula la apertura con lente y sensor", () => {
    expect(Math.round(aperturaHorizontal(2.8, 5.6))).toBe(90);
    expect(Math.round(aperturaHorizontal(12, 5.6))).toBe(26);
  });

  it("4 MP con 2.8 mm: identificación cerca de 5 m y detección cerca de 50 m", () => {
    const o = opticaCamara({ megapixeles: "4 MP", lente_mm: 2.8, sensor: '1/2.8"' });
    expect(o.angulo).toBe(90);
    expect(o.distancias!.identificacion).toBeCloseTo(5.1, 1);
    expect(o.distancias!.reconocimiento).toBeCloseTo(10.2, 1);
    expect(o.distancias!.deteccion).toBeCloseTo(51.2, 1);
  });

  it("más lente, más alcance y menos apertura", () => {
    const a = opticaCamara({ megapixeles: "4 MP", lente_mm: 2.8 });
    const b = opticaCamara({ megapixeles: "4 MP", lente_mm: 12 });
    expect(b.angulo!).toBeLessThan(a.angulo!);
    expect(b.distancias!.identificacion).toBeGreaterThan(a.distancias!.identificacion * 3);
  });

  it("los datos del fabricante mandan sobre el cálculo", () => {
    const o = opticaCamara({ megapixeles: "4 MP", lente_mm: 2.8, apertura_h: 103, alcance_identificacion_m: 4 });
    expect(o.angulo).toBe(103);
    expect(o.origenAngulo).toBe("fabricante");
    expect(o.distancias!.identificacion).toBe(4);
  });

  it("ojo de pez: 360° y alcances cortos", () => {
    const o = opticaCamara({ tipo_camara: "Ojo de pez (360°)", megapixeles: "12 MP" });
    expect(o.angulo).toBe(360);
    expect(o.distancias!.identificacion).toBe(6);
  });

  it("sin resolución o sin lente no hay bandas", () => {
    expect(opticaCamara({ megapixeles: "4 MP" }).distancias).toBeUndefined();
    expect(bandasCamara(CAMARA_INICIAL, opticaCamara({}))).toEqual([]);
  });

  it("las bandas se recortan al alcance y, de noche, al infrarrojo", () => {
    const o = opticaCamara({ megapixeles: "4 MP", lente_mm: 2.8, alcance_ir_m: 8 });
    const dia = bandasCamara({ direccion: 0, angulo: 90, alcance: 20 }, o, "dia");
    expect(dia.map((b) => b.nivel)).toEqual(["identificacion", "reconocimiento", "observacion"]);
    expect(dia[2].hasta).toBe(20);
    const noche = bandasCamara({ direccion: 0, angulo: 90, alcance: 20 }, o, "noche");
    expect(noche.map((b) => b.nivel)).toEqual(["identificacion", "reconocimiento"]);
    expect(noche[1].hasta).toBe(8);
    const sinIr = opticaCamara({ megapixeles: "4 MP", lente_mm: 2.8, vision_nocturna: false });
    expect(bandasCamara({ direccion: 0, angulo: 90, alcance: 20 }, sinIr, "noche")).toEqual([]);
  });

  it("elegir un perfil llena la ficha y ajusta el cono", () => {
    const perfil = PERFILES_CAMARA.find((p) => p.nombre.startsWith("Bullet 4 MP · 6"))!;
    const cam = { id: "c1", camara: { ...CAMARA_INICIAL }, ficha: {} as Ficha };
    const r = aplicarFichaCamara(cam, { ficha: { perfil: perfil.nombre } });
    expect(r.ficha!.megapixeles).toBe("4 MP");
    expect(r.ficha!.lente_mm).toBe(6);
    expect(r.camara!.angulo).toBeLessThan(60);
    expect(r.camara!.alcance).toBe(60);
    // Cambiar algo que no es óptica no mueve el cono.
    const r2 = aplicarFichaCamara({ ...r, camara: { ...r.camara!, alcance: 25 } }, { ficha: { ...r.ficha, ia: true } });
    expect(r2.camara!.alcance).toBe(25);
    expect(resumenOptica(opticaCamara(r.ficha))).toMatch(/^Apertura \d+° · Identificación/);
  });

  it("todos los perfiles dan bandas", () => {
    for (const p of PERFILES_CAMARA) expect(opticaCamara(p.ficha).distancias, p.nombre).toBeDefined();
  });

  it("dibuja bandas cerradas en el mapa y en el croquis", () => {
    const anillos = sectorAnular([-99.2, 18.85], 0, 90, 5, 10);
    expect(anillos).toHaveLength(1);
    expect(anillos[0][0]).toEqual(anillos[0][anillos[0].length - 1]);
    expect(sectorAnular([-99.2, 18.85], 0, 360, 5, 10)).toHaveLength(2);
    expect(sectorLocal({ x: 0, y: 0 }, 0, 360, 2, 4).match(/Z/g)).toHaveLength(2);
  });
});
