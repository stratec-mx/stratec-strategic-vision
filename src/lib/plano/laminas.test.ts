import { describe, expect, it } from "vitest";
import { svgCroquis } from "./laminas";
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
