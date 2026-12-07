// Las ayudas de los campos son cortas, en español sencillo y sin promesas.
import { describe, expect, it } from "vitest";
import { AYUDAS } from "./ayudas";

const hojas = (o: unknown, ruta = "AYUDAS"): [string, string][] =>
  typeof o === "string" ? [[ruta, o]] : Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => hojas(v, `${ruta}.${k}`));

describe("Ayudas de los campos", () => {
  const todas = hojas(AYUDAS);

  it("hay ayudas para los campos del perfil del inmueble, incluido Turnos", () => {
    expect(Object.keys(AYUDAS.perfil).sort()).toEqual(["accesos", "aforo", "areas_criticas", "entorno", "horarios", "poblacion", "turnos"]);
    expect(AYUDAS.perfil.turnos).toMatch(/vigilancia/);
    expect(AYUDAS.perfil.turnos).toMatch(/Ej\.:/);
  });

  it.each(todas)("%s es corta y sin rayas, dictámenes ni certificaciones", (_ruta, texto) => {
    expect(texto.trim().length).toBeGreaterThan(20);
    expect(texto.length).toBeLessThanOrEqual(220);
    expect(texto).not.toMatch(/[—–]/);
    expect(texto).not.toMatch(/dictam|certific/i);
  });
});
