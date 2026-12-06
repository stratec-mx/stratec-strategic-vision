// Códigos consecutivos de M-DESR (H-01, ESC-03, PRY-2026-001-D01…).

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Siguiente código con prefijo: ("H", ["H-01","H-07"]) → "H-08". */
export function siguienteCodigo(prefijo: string, existentes: string[], ancho = 2): string {
  const re = new RegExp(`^${escapar(prefijo)}-(\\d+)$`);
  const max = existentes.reduce((m, c) => {
    const r = re.exec((c ?? "").trim());
    return r ? Math.max(m, Number(r[1])) : m;
  }, 0);
  return `${prefijo}-${String(max + 1).padStart(ancho, "0")}`;
}

/**
 * Folio del diagnóstico: folio del proyecto + "-D" + consecutivo ("PRY-2026-001-D01").
 * El folio del proyecto es único, así que no choca aunque solo se vean los propios.
 */
export const codigoDiagnostico = (codigoProyecto: string, existentes: string[]): string => {
  const base = `${codigoProyecto.trim()}-D`;
  const re = new RegExp(`^${escapar(base)}(\\d+)$`);
  const max = existentes.reduce((m, c) => {
    const r = re.exec((c ?? "").trim());
    return r ? Math.max(m, Number(r[1])) : m;
  }, 0);
  return `${base}${String(max + 1).padStart(2, "0")}`;
};

export const PREFIJOS = { hallazgo: "H", vulnerabilidad: "V", control: "C", escenario: "ESC", recomendacion: "REC", indicador: "IND" } as const;
