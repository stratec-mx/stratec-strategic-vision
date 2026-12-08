// Lista de lo que hay en el mapa exterior, agrupada por tipo, con búsqueda (para encontrar un elemento rápido).
import type { Inmueble } from "./inmuebles";
import { defSimbolo, type TipoSimbolo } from "./simbolos";

export interface FilaLista {
  id: string;
  clase: "elemento" | "hallazgo";
  texto: string;
  detalle?: string;
  lng: number;
  lat: number;
}
export interface GrupoLista {
  clave: string;
  /** Tipo del elemento (para su icono); los hallazgos usan "riesgo_puntual". */
  tipo: TipoSimbolo;
  etiqueta: string;
  filas: FilaLista[];
}

/** Minúsculas y sin acentos, para buscar "camara" y encontrar "Cámara". */
export const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

export function agruparElementos(inm: Inmueble, busqueda = ""): GrupoLista[] {
  const q = normalizar(busqueda);
  const grupos = new Map<string, GrupoLista>();
  const cuenta = new Map<string, number>();
  for (const e of inm.elementos) {
    const def = defSimbolo(e.tipo);
    const n = (cuenta.get(e.tipo) ?? 0) + 1;
    cuenta.set(e.tipo, n);
    const nota = e.nota?.trim();
    const fila: FilaLista = { id: e.id, clase: "elemento", texto: `${def.etiqueta} ${n}`, detalle: nota || undefined, lng: e.lng, lat: e.lat };
    if (q && !normalizar(`${def.etiqueta} ${n} ${nota ?? ""}`).includes(q)) continue;
    if (!grupos.has(e.tipo)) grupos.set(e.tipo, { clave: e.tipo, tipo: e.tipo, etiqueta: def.etiqueta, filas: [] });
    grupos.get(e.tipo)!.filas.push(fila);
  }
  const lista = [...grupos.values()].sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));
  const hallazgos = (inm.hallazgos ?? [])
    .filter((h) => h.lng !== undefined && h.lat !== undefined)
    .map((h, k) => ({ id: h.id, clase: "hallazgo" as const, texto: h.titulo.trim() || `Hallazgo ${k + 1}`, detalle: h.descripcion?.trim() || undefined, lng: h.lng!, lat: h.lat! }))
    .filter((f) => !q || normalizar(`hallazgo ${f.texto} ${f.detalle ?? ""}`).includes(q));
  if (hallazgos.length) lista.push({ clave: "hallazgos", tipo: "riesgo_puntual", etiqueta: "Hallazgos", filas: hallazgos });
  return lista;
}
