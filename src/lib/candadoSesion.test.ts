import { describe, expect, it, vi } from "vitest";
import { candadoSesion } from "./candadoSesion";

describe("candadoSesion", () => {
  it("ordena las operaciones con el mismo nombre", async () => {
    const orden: string[] = [];
    const a = candadoSesion("s", 1000, async () => { await new Promise((r) => setTimeout(r, 20)); orden.push("a"); return 1; });
    const b = candadoSesion("s", 1000, async () => { orden.push("b"); return 2; });
    expect(await Promise.all([a, b])).toEqual([1, 2]);
    expect(orden).toEqual(["a", "b"]);
  });

  it("si la operación anterior se cuelga, sigue adelante al vencer la espera", async () => {
    vi.useFakeTimers();
    void candadoSesion("t", 500, () => new Promise(() => {}));
    const siguiente = candadoSesion("t", 500, async () => "ok");
    await vi.advanceTimersByTimeAsync(500);
    await expect(siguiente).resolves.toBe("ok");
    vi.useRealTimers();
  });

  it("un error no traba a las siguientes", async () => {
    await expect(candadoSesion("u", 100, async () => { throw new Error("x"); })).rejects.toThrow("x");
    await expect(candadoSesion("u", 100, async () => "bien")).resolves.toBe("bien");
  });
});
