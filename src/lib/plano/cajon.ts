// Cajón inferior del panel en teléfono: se arrastra entre tres alturas para no perder de vista el mapa.

export const NIVELES_CAJON = ["cerrado", "medio", "completo"] as const;
export type NivelCajon = (typeof NIVELES_CAJON)[number];

/** Alto del cajón cerrado: solo el asa con el resumen. */
export const ALTO_CERRADO = 64;

/** Alto en píxeles de cada nivel, según el alto de la ventana. */
export function altoCajon(nivel: NivelCajon, altoVentana: number): number {
  if (nivel === "cerrado") return ALTO_CERRADO;
  if (nivel === "medio") return Math.max(ALTO_CERRADO + 120, Math.round(altoVentana * 0.45));
  return Math.max(ALTO_CERRADO + 200, Math.round(altoVentana * 0.88));
}

/**
 * Nivel al soltar el asa: el más cercano a donde quedó; si se lanzó rápido (más de 0.5 px/ms),
 * el siguiente en esa dirección. `velocidad` positiva = hacia arriba (abrir).
 */
export function nivelAlSoltar(alto: number, velocidad: number, altoVentana: number): NivelCajon {
  const altos = NIVELES_CAJON.map((n) => altoCajon(n, altoVentana));
  let i = 0;
  altos.forEach((a, k) => {
    if (Math.abs(a - alto) < Math.abs(altos[i] - alto)) i = k;
  });
  if (Math.abs(velocidad) > 0.5) {
    // Lanzado: el siguiente nivel en la dirección del movimiento desde donde quedó.
    const dir = velocidad > 0 ? 1 : -1;
    const siguiente = dir > 0 ? altos.findIndex((a) => a > alto + 1) : altos.map((a, k) => (a < alto - 1 ? k : -1)).filter((k) => k >= 0).pop() ?? -1;
    if (siguiente >= 0) i = siguiente;
  }
  return NIVELES_CAJON[i];
}

/** Con el teclado: flecha arriba abre un nivel, flecha abajo baja uno. */
export function nivelConTecla(nivel: NivelCajon, tecla: string): NivelCajon | null {
  const i = NIVELES_CAJON.indexOf(nivel);
  if (tecla === "ArrowUp") return NIVELES_CAJON[Math.min(2, i + 1)];
  if (tecla === "ArrowDown") return NIVELES_CAJON[Math.max(0, i - 1)];
  if (tecla === "Home") return "completo";
  if (tecla === "End") return "cerrado";
  return null;
}

/** El botón del asa: si está cerrado lo abre a la mitad; si está abierto, lo cierra. */
export const alternarCajon = (nivel: NivelCajon): NivelCajon => (nivel === "cerrado" ? "medio" : "cerrado");

/** Nivel que se ve: mientras se coloca o se mueve un elemento, cerrado; al terminar, el que el usuario dejó. */
export const nivelVisible = (nivel: NivelCajon, plegado: boolean): NivelCajon => (plegado ? "cerrado" : nivel);
