import { describe, expect, it } from "vitest";
import { ayudaUbicacion, detectarEquipo } from "./ayudaUbicacion";

describe("ayuda para activar la ubicación", () => {
  it("reconoce el equipo y el navegador", () => {
    expect(detectarEquipo("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")).toEqual({ sistema: "windows", navegador: "chrome" });
    expect(detectarEquipo("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0")).toEqual({ sistema: "windows", navegador: "edge" });
    expect(detectarEquipo("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toEqual({ sistema: "ios", navegador: "safari" });
    expect(detectarEquipo("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 5).sistema).toBe("ios"); // iPad
    expect(detectarEquipo("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")).toEqual({ sistema: "android", navegador: "chrome" });
  });

  it("da un enlace a la configuración salvo en iPhone, donde Apple no lo permite", () => {
    expect(ayudaUbicacion("windows", "chrome").enlace?.url).toBe("ms-settings:privacy-location");
    expect(ayudaUbicacion("android", "chrome").enlace?.url).toMatch(/^intent:.*LOCATION_SOURCE_SETTINGS/);
    expect(ayudaUbicacion("mac", "safari").enlace?.url).toMatch(/^x-apple\.systempreferences:/);
    const ios = ayudaUbicacion("ios", "safari");
    expect(ios.enlace).toBeUndefined();
    expect(ios.sistema.join(" ")).toMatch(/Ajustes/);
  });
});
