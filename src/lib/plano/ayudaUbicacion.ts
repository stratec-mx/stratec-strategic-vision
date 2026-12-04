// Cómo activar la ubicación según el equipo y el navegador.
// Una página web no puede cambiar el permiso por sí sola: abre la configuración donde el sistema lo permite
// (Windows, Mac y Android) y, en todos los casos, explica los pasos.

export type Sistema = "ios" | "android" | "windows" | "mac" | "otro";
export type Navegador = "safari" | "chrome" | "edge" | "firefox" | "samsung" | "otro";

export function detectarEquipo(ua: string, toques = 0): { sistema: Sistema; navegador: Navegador } {
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && toques > 1);
  const sistema: Sistema = ios ? "ios" : /Android/i.test(ua) ? "android" : /Windows/i.test(ua) ? "windows" : /Macintosh|Mac OS X/i.test(ua) ? "mac" : "otro";
  const navegador: Navegador = /SamsungBrowser/i.test(ua)
    ? "samsung"
    : /Edg(A|iOS)?\//i.test(ua)
      ? "edge"
      : /Firefox|FxiOS/i.test(ua)
        ? "firefox"
        : /Chrome|CriOS/i.test(ua)
          ? "chrome"
          : /Safari/i.test(ua)
            ? "safari"
            : "otro";
  return { sistema, navegador };
}

export interface AyudaUbicacion {
  /** Enlace que abre la configuración de ubicación del sistema (no existe en iPhone ni iPad). */
  enlace?: { url: string; texto: string };
  /** Pasos para el sistema. */
  sistema: string[];
  /** Pasos para dar permiso a este sitio en el navegador. */
  navegador: string[];
}

export function ayudaUbicacion(sistema: Sistema, navegador: Navegador): AyudaUbicacion {
  const pasosNavegador: Record<Navegador, string[]> = {
    chrome:
      sistema === "android" || sistema === "ios"
        ? ["Toca el icono a la izquierda de la dirección (o ⋮ → Configuración → Configuración de sitios).", "Entra a Ubicación y elige Permitir para este sitio."]
        : ["Haz clic en el icono a la izquierda de la dirección (candado o ajustes).", "En Ubicación elige Permitir y recarga la página."],
    edge: ["Haz clic en el candado a la izquierda de la dirección → Permisos para este sitio.", "En Ubicación elige Permitir y recarga la página."],
    firefox: ["Haz clic en el icono de permisos a la izquierda de la dirección.", "Quita el bloqueo de Ubicación y recarga la página; al volver a intentarlo elige Permitir."],
    samsung: ["Menú ≡ → Configuración → Sitios y descargas → Permisos de sitios → Ubicación.", "Permite este sitio y vuelve a intentarlo."],
    safari:
      sistema === "ios"
        ? ["En Safari toca aA (a la izquierda de la dirección) → Configuración del sitio web.", "En Ubicación elige Permitir."]
        : ["Menú Safari → Configuración → Sitios web → Ubicación.", "Busca este sitio y elige Permitir."],
    otro: ["Abre los permisos del sitio desde el icono junto a la dirección.", "Permite la ubicación y recarga la página."],
  };
  const app = navegador === "safari" ? "Safari" : navegador === "chrome" ? "Chrome" : navegador === "edge" ? "Edge" : navegador === "firefox" ? "Firefox" : "tu navegador";
  switch (sistema) {
    case "windows":
      return {
        enlace: { url: "ms-settings:privacy-location", texto: "Abrir la configuración de ubicación de Windows" },
        sistema: ["Activa “Servicios de ubicación”.", `Activa también “Permitir que las aplicaciones de escritorio accedan a tu ubicación” (incluye ${app}).`],
        navegador: pasosNavegador[navegador],
      };
    case "mac":
      return {
        enlace: { url: "x-apple.systempreferences:com.apple.preference.security?Privacy_LocationServices", texto: "Abrir Localización en la configuración del Mac" },
        sistema: ["Activa “Localización”.", `Activa ${app} en la lista de apps.`],
        navegador: pasosNavegador[navegador],
      };
    case "android":
      return {
        enlace: { url: "intent:#Intent;action=android.settings.LOCATION_SOURCE_SETTINGS;end", texto: "Abrir la configuración de ubicación" },
        sistema: ["Activa “Usar ubicación” (o desliza desde arriba y toca Ubicación).", `En Ajustes → Apps → ${app} → Permisos → Ubicación, elige “Permitir solo con la app en uso”.`],
        navegador: pasosNavegador[navegador],
      };
    case "ios":
      return {
        sistema: [
          "Apple no deja que una página abra los Ajustes: abre la app Ajustes tú mismo.",
          "Ajustes → Privacidad y seguridad → Localización: actívala.",
          `En la misma pantalla entra a ${navegador === "safari" ? "Sitios web de Safari" : app} y elige “Al usar la app”.`,
        ],
        navegador: pasosNavegador[navegador],
      };
    default:
      return { sistema: ["Activa la ubicación en la configuración del equipo."], navegador: pasosNavegador[navegador] };
  }
}
