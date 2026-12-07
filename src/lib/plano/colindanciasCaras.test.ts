import { describe, expect, it } from "vitest";
import { lados, type LngLat } from "./geo";
import { caraDeRumbo, carasColindancias, etiquetaLadosLista, type Colindancia } from "./inmuebles";

// Metros locales (x al oriente, y al norte) a lng/lat cerca de Cuernavaca, girados `giro` grados (horario).
const aLngLat = (pts: [number, number][], giro = 0): LngLat[] => {
  const a = (giro * Math.PI) / 180;
  const lat0 = 18.92;
  return pts.map(([x, y]) => {
    const xr = x * Math.cos(a) + y * Math.sin(a);
    const yr = -x * Math.sin(a) + y * Math.cos(a);
    return [-99.23 + xr / (111320 * Math.cos((lat0 * Math.PI) / 180)), lat0 + yr / 110574];
  });
};

// Rectángulo de 40 × 20 m con cortes: un escalón al norte, una ochava en la esquina sureste y un quiebre al poniente.
const conCortes: [number, number][] = [
  [0, 0], [36, 0], [40, 4], [40, 20], [25, 20], [25, 18], [0, 18], [0, 10], [0.6, 5],
];

describe("colindancias por cara del predio", () => {
  it("los cuadrantes de la rosa de los vientos", () => {
    expect([0, 44.9, 45, 134, 135, 224, 225, 314, 315, 359].map(caraDeRumbo)).toEqual([
      "norte", "norte", "oriente", "oriente", "sur", "sur", "poniente", "poniente", "norte", "norte",
    ]);
  });

  it("un rectángulo con cortes da solo 4 caras, en orden Norte, Sur, Oriente, Poniente", () => {
    const ls = lados(aLngLat(conCortes));
    expect(ls.length).toBe(9);
    const caras = carasColindancias(ls, []);
    expect(caras.map((c) => c.cara)).toEqual(["norte", "sur", "oriente", "poniente"]);
    // Todos los lados quedan en alguna cara, una sola vez.
    expect(caras.flatMap((c) => c.indices).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const norte = caras.find((c) => c.cara === "norte")!;
    expect(norte.largo).toBeGreaterThan(39);
    expect(norte.largo).toBeLessThan(43);
  });

  it("un predio girado unos 30° asigna cada lado a su cara", () => {
    const rect: [number, number][] = [[0, 0], [30, 0], [30, 20], [0, 20]];
    const ls = lados(aLngLat(rect, 30));
    const caras = carasColindancias(ls, []);
    const de = (i: number) => caras.find((c) => c.indices.includes(i))!.cara;
    // Girado 30° en sentido horario: el lado de abajo mira a 150° (sur), el derecho a 120° (oriente)…
    expect([de(0), de(1), de(2), de(3)]).toEqual(["sur", "oriente", "norte", "poniente"]);
  });

  it("junta lo capturado por lado sin repetir y respeta lo capturado por cara", () => {
    const ls = lados(aLngLat(conCortes));
    const caraDe = (i: number) => carasColindancias(ls, []).find((c) => c.indices.includes(i))!.cara;
    const idx = (cara: string) => ls.filter((l) => caraDe(l.indice) === cara).map((l) => l.indice);
    const norteIdx = idx("norte");
    const ponienteIdx = idx("poniente");
    expect(norteIdx.length).toBe(2);
    expect(ponienteIdx.length).toBe(4); // el escalón del norte mira al poniente
    const cols: Colindancia[] = ls.map(() => ({}));
    cols[norteIdx[0]] = { tipo: "calle", descripcion: "Calle Morelos" };
    cols[norteIdx[1]] = { tipo: "casa_habitacion", descripcion: "Predio de la familia Ruiz." };
    cols[ponienteIdx[0]] = { tipo: "baldio" };
    cols[ponienteIdx[1]] = { descripcion: "baldío" };
    cols[ponienteIdx[2]] = { tipo: "baldio" };
    const antes = carasColindancias(ls, cols);
    expect(antes.find((c) => c.cara === "norte")!.colindancia.descripcion).toBe("Calle Morelos y Predio de la familia Ruiz");
    expect(antes.find((c) => c.cara === "poniente")!.colindancia).toEqual({ tipo: "baldio", descripcion: "Baldío" });
    const sur = carasColindancias(ls, cols).find((c) => c.cara === "sur")!;
    expect(sur.colindancia).toEqual({});
    const despues = carasColindancias(ls, cols, { norte: { tipo: "calle", descripcion: "Av. Morelos" } }).find((c) => c.cara === "norte")!;
    expect(despues.colindancia).toEqual({ tipo: "calle", descripcion: "Av. Morelos" });
  });

  it("un lado unido a otro va con la orientación corregida de su grupo", () => {
    const ls = lados(aLngLat([[0, 0], [30, 0], [30, 20], [0, 20]]));
    // Lado 0 da al sur; se corrige a mano a oriente y el lado 1 va unido a él.
    const caras = carasColindancias(ls, [{ orientacion: "oriente", tipo: "calle" }, { unidaAnterior: true }, {}, {}]);
    expect(caras.find((c) => c.cara === "oriente")!.indices).toEqual([0, 1]);
    expect(caras.find((c) => c.cara === "oriente")!.colindancia).toEqual({ tipo: "calle" });
    expect(caras.map((c) => c.cara)).toEqual(["norte", "oriente", "poniente"]);
  });

  it("nombra los lados de una cara aunque no vayan seguidos", () => {
    expect(etiquetaLadosLista([4, 0, 1, 2])).toBe("L1–L3, L5");
    expect(etiquetaLadosLista([3])).toBe("L4");
  });
});
