// Toques sobre elementos del mapa y del croquis: tocar lo ya elegido lo deselecciona,
// y el clic que el navegador manda al soltar un arrastre no cuenta como toque.

/** Tiempo tras soltar un arrastre en el que un clic se ignora. */
export const GRACIA_ARRASTRE_MS = 350;

/** A qué queda la selección al tocar `id`: si ya estaba elegido, a nada. */
export function alternarSeleccion<T extends string>(actual: T | null, id: T): T | null {
  return actual === id ? null : id;
}

/** Recuerda cuándo terminó el último arrastre de cada marcador. */
export function crearVigiaArrastre(ahora: () => number = () => performance.now()) {
  const fin = new Map<string, number>();
  return {
    termino(clave: string) {
      fin.set(clave, ahora());
    },
    /** ¿Este clic viene de soltar un arrastre? (y lo olvida) */
    esDeArrastre(clave: string) {
      const t = fin.get(clave);
      if (t === undefined) return false;
      fin.delete(clave);
      return ahora() - t < GRACIA_ARRASTRE_MS;
    },
  };
}
