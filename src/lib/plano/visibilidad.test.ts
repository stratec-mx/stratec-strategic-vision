import { describe, expect, it } from "vitest";
import { bandaVisible, rayosVisibles, type Segmento } from "./visibilidad";

// Cámara en el origen mirando hacia abajo (180°, eje y positivo), muro horizontal a 3 m.
const muro: Segmento = [{ x: -1, y: 3 }, { x: 1, y: 3 }];

describe("vista de la cámara como una luz", () => {
  it("el muro corta la vista detrás de él y fuera de él llega al alcance", () => {
    const r = rayosVisibles({ x: 0, y: 0 }, 180, 90, 10, [muro]);
    const centro = r.reduce((a, b) => (Math.abs(b.angulo - 180) < Math.abs(a.angulo - 180) ? b : a));
    expect(centro.d).toBeCloseTo(3, 5);
    const orilla = r.find((x) => Math.abs(x.angulo - 140) < 0.5)!;
    expect(orilla.d).toBe(10);
  });

  it("sin muros es el cono de siempre", () => {
    const r = rayosVisibles({ x: 0, y: 0 }, 0, 60, 8, []);
    expect(r.every((x) => x.d === 8)).toBe(true);
  });

  it("un muro pegado a la cámara (montada en él) no tapa", () => {
    const pared: Segmento = [{ x: -5, y: 0.05 }, { x: 5, y: 0.05 }];
    const r = rayosVisibles({ x: 0, y: 0 }, 0, 60, 8, [pared]);
    expect(r.every((x) => x.d === 8)).toBe(true);
  });

  it("una franja que empieza detrás del muro desaparece en ese tramo", () => {
    const r = rayosVisibles({ x: 0, y: 0 }, 180, 20, 10, [[{ x: -5, y: 3 }, { x: 5, y: 3 }]]);
    const [anillo] = bandaVisible({ x: 0, y: 0 }, r, 5, 10, false);
    // Todos los puntos quedan en el muro (y = 3): la franja no tiene superficie.
    expect(anillo.every((p) => Math.abs(p.y - 3) < 1e-6 || Math.hypot(p.x, p.y) <= 3.1)).toBe(true);
  });
});
