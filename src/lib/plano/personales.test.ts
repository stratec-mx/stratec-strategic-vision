import { afterEach, describe, expect, it } from "vitest";
import { defSimbolo, registrarPersonalizados, type SimboloPersonal } from "./simbolos";
import { ICONOS } from "./iconos";
import { GALERIA_ICONOS, iconoDeGaleria } from "./iconosGaleria";

const base: SimboloPersonal = { id: "p1", etiqueta: "Intercomunicador", glifo: "IN", color: "#1D4ED8", sensible: false };

afterEach(() => registrarPersonalizados([]));

describe("elementos propios", () => {
  it("sin apartado quedan en Mis elementos y con letras", () => {
    registrarPersonalizados([base]);
    expect(defSimbolo("personal:p1").categoria).toBe("personalizado");
    expect(ICONOS["personal:p1"]).toBeUndefined();
  });
  it("se pueden mover a otro apartado y llevar un icono de la galería", () => {
    registrarPersonalizados([{ ...base, categoria: "acceso", icono: "intercomunicador" }]);
    expect(defSimbolo("personal:p1").categoria).toBe("acceso");
    expect(ICONOS["personal:p1"]).toBe(iconoDeGaleria("intercomunicador")!.d);
  });
  it("al quitar el icono o el elemento ya no queda dibujo viejo", () => {
    registrarPersonalizados([{ ...base, icono: "radio" }]);
    registrarPersonalizados([base]);
    expect(ICONOS["personal:p1"]).toBeUndefined();
    registrarPersonalizados([]);
    expect(defSimbolo("personal:p1").etiqueta).toBe("Elemento");
  });
  it("un apartado que no existe vuelve a Mis elementos", () => {
    registrarPersonalizados([{ ...base, categoria: "otro" as never }]);
    expect(defSimbolo("personal:p1").categoria).toBe("personalizado");
  });
  it("la galería tiene claves únicas y trazos", () => {
    const claves = GALERIA_ICONOS.map((i) => i.clave);
    expect(new Set(claves).size).toBe(claves.length);
    expect(GALERIA_ICONOS.length).toBeGreaterThanOrEqual(30);
    for (const i of GALERIA_ICONOS) expect(i.d).toMatch(/^M/);
  });
});
