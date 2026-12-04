import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { leerPreferencia, usePreferencia } from "./usePreferencia";

describe("usePreferencia", () => {
  afterEach(() => localStorage.clear());

  it("recuerda el valor y lo comparte entre componentes", () => {
    const a = renderHook(() => usePreferencia("prueba", false));
    const b = renderHook(() => usePreferencia("prueba", false));
    expect(a.result.current[0]).toBe(false);
    act(() => a.result.current[1]((v) => !v));
    expect(a.result.current[0]).toBe(true);
    expect(b.result.current[0]).toBe(true);
    expect(leerPreferencia("prueba", false)).toBe(true);
    expect(localStorage.getItem("stratec.panel.prueba")).toBe("true");
  });

  it("si lo guardado está dañado, usa el valor inicial", () => {
    localStorage.setItem("stratec.panel.roto", "{no es json");
    expect(leerPreferencia("roto", 3)).toBe(3);
  });
});
