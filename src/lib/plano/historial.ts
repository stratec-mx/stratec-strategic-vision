// Historial para deshacer y rehacer cambios de un inmueble (Ctrl+Z / Ctrl+Y en el mapa).
// Los cambios seguidos del mismo inmueble en menos de `juntarMs` cuentan como uno (p. ej. escribir un texto o arrastrar).

export interface Version<T> {
  id: string;
  valor: T;
}

export class HistorialCambios<T> {
  private atras: Version<T>[] = [];
  private adelante: Version<T>[] = [];
  private ultimoId = "";
  private ultimo = 0;

  constructor(
    private juntarMs = 800,
    private max = 60,
  ) {}

  /** Guarda cómo estaba el inmueble antes de un cambio. */
  registrar(id: string, previo: T, ahora = Date.now()) {
    const junto = id === this.ultimoId && ahora - this.ultimo < this.juntarMs;
    this.ultimo = ahora;
    if (junto) return;
    this.ultimoId = id;
    this.atras.push({ id, valor: previo });
    if (this.atras.length > this.max) this.atras.shift();
    this.adelante = [];
  }

  /** Devuelve la versión a restaurar; `actual` da el estado de ahora para poder rehacer. */
  deshacer(actual: (id: string) => T | undefined): Version<T> | undefined {
    const v = this.atras.pop();
    if (!v) return undefined;
    const hoy = actual(v.id);
    if (hoy !== undefined) this.adelante.push({ id: v.id, valor: hoy });
    this.ultimoId = "";
    return v;
  }

  rehacer(actual: (id: string) => T | undefined): Version<T> | undefined {
    const v = this.adelante.pop();
    if (!v) return undefined;
    const hoy = actual(v.id);
    if (hoy !== undefined) this.atras.push({ id: v.id, valor: hoy });
    this.ultimoId = "";
    return v;
  }

  get puedeDeshacer() {
    return this.atras.length > 0;
  }

  get puedeRehacer() {
    return this.adelante.length > 0;
  }
}
