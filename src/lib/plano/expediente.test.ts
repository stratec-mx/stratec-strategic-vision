import { describe, expect, it } from "vitest";
import { avisoExpediente, diagnosticoParaEvidencia } from "./expediente";

describe("evidencia al expediente", () => {
  it("avisa cuando el inmueble no está ligado a un diagnóstico", () => {
    expect(avisoExpediente({ estado: "sin_proyecto" })?.alerta).toBe(true);
    expect(avisoExpediente({ estado: "sin_diagnostico" })?.texto).toContain("aún no tiene diagnóstico");
    expect(avisoExpediente({ estado: "error" })?.alerta).toBe(true);
    expect(avisoExpediente({ estado: "buscando" })).toBeNull();
    expect(avisoExpediente(null)).toBeNull();
  });
  it("dice a qué diagnóstico se anexa", () => {
    const a = avisoExpediente({ estado: "listo", codigo: "DX-2026-001", subir: async () => "e1" });
    expect(a).toEqual({ texto: "Se anexa también al expediente del diagnóstico DX-2026-001.", alerta: false });
  });
  it("elige el diagnóstico abierto más reciente", () => {
    const lista = [
      { id: "a", status: "cerrado", created_at: "2026-12-01" },
      { id: "b", status: "borrador", created_at: "2026-11-01" },
      { id: "c", status: "en_revision", created_at: "2026-11-20" },
    ];
    expect(diagnosticoParaEvidencia(lista)?.id).toBe("c");
    expect(diagnosticoParaEvidencia([{ id: "x", status: "cerrado", created_at: "2026-01-01" }])?.id).toBe("x");
    expect(diagnosticoParaEvidencia([])).toBeNull();
  });
});
