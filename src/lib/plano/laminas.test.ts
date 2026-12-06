import { describe, expect, it } from "vitest";
import { separarMarcas, svgCroquis } from "./laminas";
import { ejemploTemixco } from "./ejemplos";
import { aplicarFichaCamara } from "./camaraOptica";
import { CAMARA_INICIAL } from "./simbolos";

describe("croquis del PDF", () => {
  const nivel = ejemploTemixco().croquis.niveles[0];
  const camara = aplicarFichaCamara(
    { id: "cam1", tipo: "camara" as const, x: nivel.vertices[0].x + 2, y: nivel.vertices[0].y + 2, camara: { ...CAMARA_INICIAL } },
    { ficha: { perfil: "Domo 4 MP · 2.8 mm" } },
  );
  const conCamara = { ...nivel, simbolos: [...nivel.simbolos, camara] };

  it("dibuja las bandas del cono y su leyenda en la versión con lo sensible", () => {
    const { svg } = svgCroquis(conCamara, true);
    for (const color of ["#DC2626", "#F97316", "#EAB308"]) expect(svg).toContain(`fill="${color}"`);
    expect(svg).toContain("Identificación");
    expect(svg).toContain('fill-rule="evenodd"');
  });

  it("el Programa Interno no lleva cámaras ni sus conos", () => {
    const { svg } = svgCroquis(conCamara, false);
    expect(svg).not.toContain("#DC2626");
    expect(svg).not.toContain("Identificación");
  });

  it("una cámara sin datos técnicos lleva el cono azul de siempre", () => {
    const sola = { ...nivel, simbolos: [{ id: "c2", tipo: "camara" as const, x: 1, y: 1, camara: { ...CAMARA_INICIAL } }] };
    const { svg } = svgCroquis(sola, true);
    expect(svg).toContain('fill="#1D4ED8"');
    expect(svg).not.toContain("Identificación");
  });
});

describe("marcadores de la lámina exterior", () => {
  it("aparta los marcadores que se enciman y deja en su lugar los que no chocan", () => {
    const m = separarMarcas([{ x: 100, y: 100 }, { x: 104, y: 100 }, { x: 100, y: 100 }, { x: 400, y: 400 }], 38, 800, 600);
    for (let i = 0; i < m.length; i++)
      for (let j = i + 1; j < m.length; j++) expect(Math.hypot(m[i].cx - m[j].cx, m[i].cy - m[j].cy)).toBeGreaterThanOrEqual(37);
    expect(m[3]).toMatchObject({ cx: 400, cy: 400 });
    // El punto real no se mueve: solo el círculo.
    expect(m[1]).toMatchObject({ x: 104, y: 100 });
  });

  it("no saca los marcadores del cuadro", () => {
    const m = separarMarcas([{ x: 5, y: 5 }, { x: 6, y: 5 }], 38, 800, 600, 20);
    for (const k of m) {
      expect(k.cx).toBeGreaterThanOrEqual(20);
      expect(k.cy).toBeGreaterThanOrEqual(20);
    }
  });
});
