import { describe, expect, it } from "vitest";
import { HistorialCambios } from "./historial";

describe("historial de cambios del mapa", () => {
  it("deshace y rehace en orden", () => {
    const h = new HistorialCambios<number>(800);
    let estado = 1;
    h.registrar("a", estado, 0); estado = 2;
    h.registrar("a", estado, 5000); estado = 3;
    let v = h.deshacer(() => estado)!; estado = v.valor;
    expect(estado).toBe(2);
    v = h.deshacer(() => estado)!; estado = v.valor;
    expect(estado).toBe(1);
    expect(h.deshacer(() => estado)).toBeUndefined();
    v = h.rehacer(() => estado)!; estado = v.valor;
    expect(estado).toBe(2);
    v = h.rehacer(() => estado)!; estado = v.valor;
    expect(estado).toBe(3);
  });

  it("junta los cambios rápidos en uno solo (escribir o arrastrar)", () => {
    const h = new HistorialCambios<string>(800);
    h.registrar("a", "", 0);
    h.registrar("a", "C", 100);
    h.registrar("a", "Ca", 200);
    expect(h.deshacer(() => "Cal")!.valor).toBe("");
    expect(h.puedeDeshacer).toBe(false);
  });

  it("un cambio nuevo borra lo que se podía rehacer", () => {
    const h = new HistorialCambios<number>(0);
    h.registrar("a", 1, 0);
    h.deshacer(() => 2);
    expect(h.puedeRehacer).toBe(true);
    h.registrar("a", 1, 10);
    expect(h.puedeRehacer).toBe(false);
  });
});
