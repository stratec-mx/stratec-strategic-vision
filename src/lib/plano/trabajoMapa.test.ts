import { describe, expect, it } from "vitest";
import { accionActiva, ajustarAEsquina, colocarConConfirmacion, estaColocando, verticesVisibles } from "./trabajoMapa";
import { distancia, type LngLat } from "./geo";

// Esquinas de un predio pequeño en Monterrey (unos 30 m por lado).
const esquinas: LngLat[] = [
  [-100.31, 25.67],
  [-100.3097, 25.67],
  [-100.3097, 25.6703],
  [-100.31, 25.6703],
];
// Desplaza un punto unos metros hacia el oriente.
const alOriente = (p: LngLat, m: number): LngLat => [p[0] + m / (111320 * Math.cos((p[1] * Math.PI) / 180)), p[1]];

describe("ajustarAEsquina", () => {
  it("pega la cámara a la esquina si cae a menos de 2 m", () => {
    const toque = alOriente(esquinas[0], 1.5);
    expect(ajustarAEsquina(toque, esquinas)).toEqual(esquinas[0]);
  });
  it("deja el punto donde se tocó si está lejos de las esquinas", () => {
    const toque = alOriente(esquinas[0], 6);
    expect(ajustarAEsquina(toque, esquinas)).toEqual(toque);
  });
  it("elige la esquina más cercana cuando hay dos dentro del radio", () => {
    const cerca: LngLat[] = [esquinas[0], alOriente(esquinas[0], 3)];
    const toque = alOriente(esquinas[0], 2);
    expect(ajustarAEsquina(toque, cerca, 5)).toEqual(cerca[1]);
    expect(distancia(toque, cerca[1])).toBeLessThan(distancia(toque, cerca[0]));
  });
  it("sin predio no cambia nada", () => {
    expect(ajustarAEsquina(esquinas[0], [])).toEqual(esquinas[0]);
  });
});

describe("modos del mapa", () => {
  it("los vértices solo se ven al editar el contorno", () => {
    expect(verticesVisibles("editar")).toBe(true);
    for (const h of ["navegar", "simbolo:camara", "hallazgo", "vertices"] as const) expect(verticesVisibles(h)).toBe(false);
  });
  it("en teléfono se confirma la ubicación; en computadora basta un clic", () => {
    expect(colocarConConfirmacion(false)).toBe(true);
    expect(colocarConConfirmacion(true)).toBe(false);
  });
  it("sabe cuándo se está colocando algo", () => {
    expect(estaColocando("simbolo:extintor")).toBe(true);
    expect(estaColocando("hallazgo")).toBe(true);
    expect(estaColocando("navegar")).toBe(false);
    expect(estaColocando("editar")).toBe(false);
  });
  it("marca el botón activo de la barra según la herramienta", () => {
    expect(accionActiva("navegar")).toBe("navegar");
    expect(accionActiva("simbolo:camara")).toBe("camara");
    expect(accionActiva("simbolo:extintor")).toBe("elemento");
    expect(accionActiva("hallazgo")).toBe("hallazgo");
    expect(accionActiva("editar")).toBe("contorno");
    expect(accionActiva("vertices")).toBe("contorno");
    expect(accionActiva("medidas")).toBeNull();
  });
});
