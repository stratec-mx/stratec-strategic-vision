import { describe, expect, it } from "vitest";
import { ALTO_CERRADO, altoCajon, alternarCajon, nivelAlSoltar, nivelConTecla, nivelVisible } from "./cajon";

const H = 800;
describe("cajón del panel en teléfono", () => {
  it("tres alturas: cerrado (solo el asa), media y completa", () => {
    expect(altoCajon("cerrado", H)).toBe(ALTO_CERRADO);
    expect(altoCajon("medio", H)).toBe(360);
    expect(altoCajon("completo", H)).toBe(704);
  });
  it("al soltar va a la altura más cercana", () => {
    expect(nivelAlSoltar(100, 0, H)).toBe("cerrado");
    expect(nivelAlSoltar(400, 0, H)).toBe("medio");
    expect(nivelAlSoltar(650, 0, H)).toBe("completo");
  });
  it("si se lanza rápido, sigue al siguiente nivel en esa dirección", () => {
    expect(nivelAlSoltar(380, 1.2, H)).toBe("completo");
    expect(nivelAlSoltar(340, -1.2, H)).toBe("cerrado");
    expect(nivelAlSoltar(700, 2, H)).toBe("completo");
  });
  it("el botón abre a la mitad o cierra; las flechas suben o bajan un nivel", () => {
    expect(alternarCajon("cerrado")).toBe("medio");
    expect(alternarCajon("completo")).toBe("cerrado");
    expect(nivelConTecla("cerrado", "ArrowUp")).toBe("medio");
    expect(nivelConTecla("completo", "ArrowUp")).toBe("completo");
    expect(nivelConTecla("medio", "ArrowDown")).toBe("cerrado");
    expect(nivelConTecla("medio", "a")).toBeNull();
  });
  it("mientras se coloca una cámara se ve cerrado; al terminar, vuelve al que tenía", () => {
    expect(nivelVisible("completo", true)).toBe("cerrado");
    expect(nivelVisible("completo", false)).toBe("completo");
  });
});
