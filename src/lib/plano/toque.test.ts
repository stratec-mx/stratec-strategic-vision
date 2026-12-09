import { describe, expect, it } from "vitest";
import { alternarSeleccion, crearVigiaArrastre, GRACIA_ARRASTRE_MS } from "./toque";

describe("toque sobre elementos", () => {
  it("tocar el elemento ya elegido lo deselecciona; tocar otro lo elige", () => {
    expect(alternarSeleccion<string>(null, "a")).toBe("a");
    expect(alternarSeleccion<string>("a", "a")).toBeNull();
    expect(alternarSeleccion<string>("a", "b")).toBe("b");
  });

  it("el clic que llega al soltar un arrastre no cuenta como toque", () => {
    let t = 1000;
    const vigia = crearVigiaArrastre(() => t);
    expect(vigia.esDeArrastre("el:1")).toBe(false);
    vigia.termino("el:1");
    t += 20;
    expect(vigia.esDeArrastre("el:1")).toBe(true);
    // Se olvida: el siguiente toque ya cuenta.
    expect(vigia.esDeArrastre("el:1")).toBe(false);
    // Un toque mucho después de soltar sí cuenta.
    vigia.termino("el:1");
    t += GRACIA_ARRASTRE_MS + 1;
    expect(vigia.esDeArrastre("el:1")).toBe(false);
    // El arrastre de otro elemento no afecta a este.
    vigia.termino("el:2");
    expect(vigia.esDeArrastre("el:1")).toBe(false);
  });
});
