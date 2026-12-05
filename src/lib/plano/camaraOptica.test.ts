import { describe, expect, it } from "vitest";
import { ajustarZoom, aperturaHorizontal, aplicarFichaCamara, bandasCamara, faltantes, necesidadCamara, nivelRequerido, opticaCamara, requisitoCamara, resumenOptica, sugerirModelos, usarModelo } from "./camaraOptica";
import { PERFILES_CAMARA, PERFILES_GENERICOS } from "./camaraCatalogo";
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

  it("dice qué le falta al modelo para cubrir lo dibujado", () => {
    const o = opticaCamara({ megapixeles: "4 MP", lente_mm: 2.8 }); // 90°, reconocimiento ≈ 10.2 m
    expect(faltantes(o, { angulo: 90, alcance: 10, nivel: "reconocimiento" })).toEqual([]);
    const f = faltantes(o, { angulo: 110, alcance: 20, nivel: "reconocimiento" });
    expect(f).toHaveLength(2);
    expect(f[0]).toMatch(/abre 90° y se necesitan 110°/);
    expect(f[1]).toMatch(/reconocimiento hasta 10.2 m y se necesitan 20 m/);
    expect(nivelRequerido({})).toBe("reconocimiento");
    expect(nivelRequerido({ nivel_requerido: "identificacion" })).toBe("identificacion");
  });

  it("sugiere modelos que cumplen, del más justo al más sobrado", () => {
    const s = sugerirModelos({ angulo: 40, alcance: 18, nivel: "reconocimiento" }, PERFILES_CAMARA);
    expect(s.length).toBeGreaterThan(0);
    for (const x of s) expect(faltantes(x.optica, { angulo: 40, alcance: 18, nivel: "reconocimiento" })).toEqual([]);
    expect(s[0].optica.px!).toBeLessThanOrEqual(s[s.length - 1].optica.px!);
    // El ojo de pez no se sugiere para un cono normal, sí para 360°.
    expect(s.some((x) => x.optica.angulo === 360)).toBe(false);
    expect(sugerirModelos({ angulo: 360, alcance: 3, nivel: "observacion" }, PERFILES_CAMARA)[0].optica.angulo).toBe(360);
    // Imposible: nada cumple.
    expect(sugerirModelos({ angulo: 120, alcance: 60, nivel: "identificacion" }, PERFILES_CAMARA)).toEqual([]);
  });

  it("al usar un modelo sugerido se conserva el alcance dibujado", () => {
    const cam = { id: "c1", camara: { direccion: 0, angulo: 40, alcance: 18 }, ficha: { nivel_requerido: "reconocimiento" } as Ficha };
    const r = aplicarFichaCamara(cam, { ficha: { ...cam.ficha, perfil: "Bullet 4 MP · 6 mm" } }, { conservarAlcance: true });
    expect(r.camara!.alcance).toBe(18);
    expect(r.camara!.angulo).toBe(opticaCamara(r.ficha).angulo);
    expect(r.ficha!.nivel_requerido).toBe("reconocimiento");
  });

  it("en varifocales calcula el zoom que hace falta", () => {
    const vari = { megapixeles: "4 MP", lente: "Varifocal", lente_mm: 2.8, lente_mm_max: 12, apertura_h: 100 } as Ficha;
    const req = { angulo: 30, alcance: 25, nivel: "reconocimiento" as const };
    const z = ajustarZoom(vari, req)!;
    expect(Number(z.lente_mm)).toBeGreaterThan(2.8);
    expect(z.apertura_h).toBeUndefined(); // el dato del fabricante es del gran angular
    expect(opticaCamara(z).distancias!.reconocimiento).toBeGreaterThanOrEqual(25);
    expect(faltantes(opticaCamara(z), req)).toEqual([]);
    expect(ajustarZoom(vari, { ...req, alcance: 200 })).toBeUndefined(); // no le alcanza el zoom
    expect(ajustarZoom({ megapixeles: "4 MP", lente_mm: 2.8 }, req)).toBeUndefined(); // lente fijo
    const s = sugerirModelos({ angulo: 30, alcance: 40, nivel: "reconocimiento" }, PERFILES_CAMARA);
    expect(s.some((x) => x.lenteMm !== undefined)).toBe(true);
    const cam = { id: "c", camara: { direccion: 0, angulo: 30, alcance: 40 }, ficha: {} as Ficha };
    const sug = s.find((x) => x.lenteMm !== undefined)!;
    const r = usarModelo(cam, sug.nombre, sug.lenteMm);
    expect(r.ficha!.lente_mm).toBe(sug.lenteMm);
    expect(r.camara!.alcance).toBe(40);
    expect(faltantes(opticaCamara(r.ficha), { angulo: 30, alcance: 40, nivel: "reconocimiento" })).toEqual([]);
  });

  it("cambiar de perfil no arrastra datos del modelo anterior", () => {
    const cam = { id: "c", camara: { direccion: 0, angulo: 90, alcance: 20 }, ficha: { sensor: '1/1.8"', ia: true, lente_mm_max: 40, nivel_requerido: "identificacion" } as Ficha };
    const r = aplicarFichaCamara(cam, { ficha: { ...cam.ficha, perfil: "Domo 4 MP · 2.8 mm" } });
    expect(r.ficha!.sensor).toBe('1/2.8"');
    expect(r.ficha!.ia).toBeUndefined();
    expect(r.ficha!.lente_mm_max).toBeUndefined();
    expect(r.ficha!.nivel_requerido).toBe("identificacion");
  });
});

describe("lo que pide el mapa a una cámara", () => {
  const cam = { x: 0, y: 0 };
  // Cono hacia el sur (180°), 90° de apertura, 20 m.
  const cono = { direccion: 180, angulo: 90, alcance: 20 };

  it("un acceso vehicular dentro del cono pide leer placas a su distancia y ver de noche hasta ahí", () => {
    const n = necesidadCamara(cam, cono, [{ tipo: "acceso_vehicular", etiqueta: "Acceso vehicular", x: 1, y: 12 }], true);
    expect(n).toMatchObject({ nivel: "identificacion", lpr: true, ir: 12 });
    expect(n.distancia).toBeCloseTo(12, 0);
    expect(n.motivo).toContain("placas");
  });

  it("un torniquete pide identificar el rostro; lo que queda fuera del cono no cuenta", () => {
    const n = necesidadCamara(cam, cono, [
      { tipo: "torniquete", etiqueta: "Torniquete", x: 0, y: 6 },
      { tipo: "acceso_vehicular", etiqueta: "Acceso vehicular", x: 0, y: -10 }, // detrás de la cámara
    ], true);
    expect(n).toMatchObject({ nivel: "identificacion", lpr: false, distancia: 6 });
  });

  it("sin accesos en el cono basta observar hasta el final; en interiores no se pide visión nocturna", () => {
    expect(necesidadCamara(cam, cono, [], false)).toMatchObject({ nivel: "observacion", distancia: 20, ir: 0 });
  });

  it("la propuesta descarta cámaras que no ven de noche lo necesario o no leen placas", () => {
    const req = { angulo: 30, alcance: 12, nivel: "identificacion" as const, ir: 12, lpr: true };
    const sug = sugerirModelos(req, [...PERFILES_GENERICOS], 50);
    expect(sug.length).toBeGreaterThan(0);
    expect(sug.every((s) => s.optica.lpr && (s.optica.ir ?? 0) >= 12)).toBe(true);
  });

  it("el nivel que fija el consultor manda sobre el automático", () => {
    const nec = necesidadCamara(cam, cono, [], true);
    expect(requisitoCamara({ nivel_requerido: "deteccion" }, cono, nec).nivel).toBe("deteccion");
    expect(requisitoCamara({}, cono, nec).nivel).toBe("observacion");
  });
});
