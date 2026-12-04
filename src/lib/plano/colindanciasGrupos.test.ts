import { describe, expect, it } from "vitest";
import { etiquetaLados, etiquetaLadosCorta, gruposColindancias, unirMismaOrientacion, type Colindancia } from "./inmuebles";
import type { Orientacion } from "./geo";

const L = (oris: Orientacion[]) => oris.map((orientacion, indice) => ({ indice, orientacion }));

describe("grupos de colindancias", () => {
  it("une los lados seguidos con la misma orientación y conserva lo capturado", () => {
    const ls = L(["norte", "norte", "norte", "poniente", "sur", "sur", "oriente"]);
    const cols: Colindancia[] = [{}, { descripcion: "Calle Fco. Leyva" }, {}, { tipo: "casa_habitacion" }, {}, {}, {}];
    const unidas = unirMismaOrientacion(ls, cols);
    const g = gruposColindancias(ls, unidas);
    expect(g.map((x) => x.indices)).toEqual([[0, 1, 2], [3], [4, 5], [6]]);
    expect(g[0].colindancia.descripcion).toBe("Calle Fco. Leyva"); // pasó al primer lado del grupo
    expect(g[0].orientacion).toBe("norte");
    expect(etiquetaLados(g[0].indices)).toBe("Lados 1 a 3");
    expect(etiquetaLados([4, 5])).toBe("Lados 5 y 6");
    expect(etiquetaLados(g[1].indices)).toBe("Lado 4");
    expect(etiquetaLadosCorta(g[2].indices)).toBe("L5–L6");
  });

  it("separar es quitar la marca: cada lado vuelve a ser suyo", () => {
    const ls = L(["norte", "norte"]);
    const cols: Colindancia[] = [{ descripcion: "Calle" }, { unidaAnterior: true, descripcion: "Otra" }];
    expect(gruposColindancias(ls, cols)).toHaveLength(1);
    expect(gruposColindancias(ls, [cols[0], { ...cols[1], unidaAnterior: undefined }])).toHaveLength(2);
  });

  it("el primer lado nunca queda unido a nada", () => {
    expect(gruposColindancias(L(["norte", "norte"]), [{ unidaAnterior: true }, {}]).map((g) => g.indices)).toEqual([[0], [1]]);
  });
});
