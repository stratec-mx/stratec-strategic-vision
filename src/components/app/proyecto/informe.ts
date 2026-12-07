// Documentos del proyecto (paso 6) y folio del informe nuevo.

export type DocumentoProyecto = {
  id: string; folio: string; title: string; template: string; status: string; updated_at: string;
  client_id: string | null; assessment: string | null;
};

/** Siguiente folio con el prefijo de la plantilla (DINT-2026-004). */
export function folioSiguiente(prefijo: string, folios: string[], anio = new Date().getFullYear()): string {
  const base = `${prefijo}-${anio}-`;
  const max = folios.filter((f) => f.startsWith(base)).map((f) => parseInt(f.slice(base.length), 10))
    .filter((n) => !Number.isNaN(n)).reduce((a, b) => Math.max(a, b), 0);
  return `${base}${String(max + 1).padStart(3, "0")}`;
}
